/**
 * AttendanceService.gs — เช็กชื่อมาเรียนรายวัน (Batch Save), สรุปรายเดือน, และ Dashboard + แจ้งเตือนอัจฉริยะ
 */

function getAttendanceByDate(user, yearId, dateStr, classId) {
  assertClassAccess(user, classId);
  var yearObj = getYearSpreadsheet(yearId);
  var rows = readTableSheet(yearObj.ss.getSheetByName('Attendance'));

  var filtered = rows.filter(function (r) {
    if (String(r.date).slice(0, 10) !== String(dateStr).slice(0, 10)) return false;
    if (classId && classId !== 'ALL' && String(r.class_id) !== String(classId)) return false;
    return true;
  });

  return { ok: true, data: filtered };
}

function saveAttendanceBatch(user, yearId, payload) {
  var dateStr = String(payload.date || '').slice(0, 10);
  var term = Number(payload.term || 1);
  var classId = String(payload.class_id || '');
  var records = payload.records || [];

  assertClassAccess(user, classId);
  if (!dateStr || !classId) {
    return { ok: false, error: 'กรุณาระบุวันที่และห้องเรียน' };
  }

  var yearObj = getYearSpreadsheet(yearId);
  var sheet = yearObj.ss.getSheetByName('Attendance');
  var allValues = sheet.getDataRange().getValues();
  var headers = allValues[0].map(function (h) {
    return String(h).trim();
  });
  var idx = indexMap(headers);

  // เก็บเฉพาะแถวที่ไม่ใช่ (dateStr + classId) แล้วเติมชุดใหม่เข้าไปแบบ Batch
  var kept = [allValues[0]];
  for (var i = 1; i < allValues.length; i++) {
    var rowDate = String(allValues[i][idx.date]).slice(0, 10);
    var rowClass = String(allValues[i][idx.class_id]);
    if (!(rowDate === dateStr && rowClass === classId)) {
      kept.push(allValues[i]);
    }
  }

  var nowIso = new Date().toISOString();
  records.forEach(function (rec) {
    kept.push([
      'ATT_' + dateStr.replace(/-/g, '') + '_' + rec.student_id,
      dateStr,
      term,
      classId,
      String(rec.student_id),
      String(rec.status || 'PRESENT'),
      String(rec.note || ''),
      user.user_id,
      nowIso,
    ]);
  });

  sheet.clearContents();
  sheet.getRange(1, 1, kept.length, headers.length).setValues(kept);
  appendAuditLog(user.user_id, 'SAVE_ATTENDANCE', 'ATTENDANCE', dateStr + ' / ' + classId + ' (' + records.length + ' คน)');

  return { ok: true, data: { savedCount: records.length, date: dateStr, class_id: classId } };
}

function getAttendanceMonthlySummary(user, yearId, term, monthStr, classId, scope) {
  assertClassAccess(user, classId);
  var mode = scope || 'month';
  var yearObj = getYearSpreadsheet(yearId);
  var students = readTableSheet(yearObj.ss.getSheetByName('Students')).filter(function (s) {
    if (String(s.status) !== 'STUDYING') return false;
    if (classId && classId !== 'ALL' && String(s.class_id) !== String(classId)) return false;
    if (user.role === 'TEACHER' && (user.assigned_class_ids || []).indexOf(String(s.class_id)) === -1) return false;
    return true;
  });

  var attRows = readTableSheet(yearObj.ss.getSheetByName('Attendance')).filter(function (r) {
    if (classId && classId !== 'ALL' && String(r.class_id) !== String(classId)) return false;
    if (mode === 'month' && monthStr && String(r.date).slice(0, 7) !== String(monthStr)) return false;
    if (mode === 'term' && term && String(r.term) !== String(term)) return false;
    return true;
  });

  var dateSet = {};
  var byStudent = {};
  attRows.forEach(function (r) {
    var d = String(r.date).slice(0, 10);
    dateSet[d] = true;
    if (!byStudent[r.student_id]) byStudent[r.student_id] = { daily: {}, t1Present: 0, t1Total: 0, t2Present: 0, t2Total: 0 };
    byStudent[r.student_id].daily[d] = r.status;
    var isPresent = r.status === 'PRESENT' || r.status === 'LATE';
    if (String(r.term) === '2') {
      byStudent[r.student_id].t2Total++;
      if (isPresent) byStudent[r.student_id].t2Present++;
    } else {
      byStudent[r.student_id].t1Total++;
      if (isPresent) byStudent[r.student_id].t1Present++;
    }
  });

  var dates = Object.keys(dateSet).sort();
  var summary = students.map(function (s) {
    var rec = byStudent[s.student_id] || { daily: {}, t1Present: 0, t1Total: 0, t2Present: 0, t2Total: 0 };
    var map = rec.daily;
    var present = 0, absent = 0, sick = 0, leave = 0, late = 0;
    dates.forEach(function (d) {
      var st = map[d];
      if (st === 'PRESENT') present++;
      else if (st === 'ABSENT') absent++;
      else if (st === 'SICK') sick++;
      else if (st === 'LEAVE') leave++;
      else if (st === 'LATE') late++;
    });
    var total = present + absent + sick + leave + late;
    var pct = total > 0 ? Math.round(((present + late) / total) * 1000) / 10 : 100;
    return {
      student_id: s.student_id,
      student_no: s.student_no,
      student_code: s.student_code,
      full_name: (s.prefix || '') + (s.first_name || '') + ' ' + (s.last_name || ''),
      class_id: s.class_id,
      daily: map,
      present: present,
      absent: absent,
      sick: sick,
      leave: leave,
      late: late,
      total: total,
      percent: pct,
      t1Present: rec.t1Present,
      t1Total: rec.t1Total,
      t2Present: rec.t2Present,
      t2Total: rec.t2Total,
    };
  });

  return { ok: true, data: { dates: dates, summary: summary } };
}

function getDashboardSummary(user, yearId, term, dateStr, classId) {
  var masterSs = getMasterSpreadsheet();
  var schoolInfo = readKeyValueSheet(masterSs.getSheetByName('School_Info'));
  var alertDays = Number(schoolInfo.absence_alert_days || 3);
  var classrooms = readTableSheet(masterSs.getSheetByName('Classrooms')).filter(function (c) {
    return c.is_active === true || c.is_active === 'TRUE';
  });

  var yearObj = getYearSpreadsheet(yearId);
  var students = readTableSheet(yearObj.ss.getSheetByName('Students')).filter(function (s) {
    return String(s.status) === 'STUDYING';
  });
  var allAtt = readTableSheet(yearObj.ss.getSheetByName('Attendance'));

  var todayAtt = allAtt.filter(function (r) {
    return String(r.date).slice(0, 10) === String(dateStr).slice(0, 10);
  });

  // สร้างสรุปรายห้องเรียน
  var classStats = classrooms.map(function (c) {
    var clsStudents = students.filter(function (s) { return String(s.class_id) === String(c.class_id); });
    var clsToday = todayAtt.filter(function (r) { return String(r.class_id) === String(c.class_id); });
    var present = 0, absent = 0, sick = 0, leave = 0, late = 0;
    clsToday.forEach(function (r) {
      if (r.status === 'PRESENT') present++;
      else if (r.status === 'ABSENT') absent++;
      else if (r.status === 'SICK') sick++;
      else if (r.status === 'LEAVE') leave++;
      else if (r.status === 'LATE') late++;
    });
    return {
      class_id: c.class_id,
      label: c.grade_name + '/' + c.room_name,
      total_students: clsStudents.length,
      checked: clsToday.length > 0,
      present: present,
      absent: absent,
      sick: sick,
      leave: leave,
      late: late,
    };
  });

  // คำนวณแจ้งเตือนขาดเรียนติดต่อกัน >= alertDays
  var consecutiveAlerts = [];
  var attByStudent = {};
  allAtt.forEach(function (r) {
    if (!attByStudent[r.student_id]) attByStudent[r.student_id] = [];
    attByStudent[r.student_id].push(r);
  });

  students.forEach(function (s) {
    if (user.role === 'TEACHER' && (user.assigned_class_ids || []).indexOf(String(s.class_id)) === -1) return;
    if (classId && classId !== 'ALL' && String(s.class_id) !== String(classId)) return;
    var list = (attByStudent[s.student_id] || []).sort(function (a, b) {
      return String(b.date).localeCompare(String(a.date));
    });
    var streak = 0;
    for (var i = 0; i < list.length; i++) {
      if (list[i].status === 'ABSENT') streak++;
      else break;
    }
    if (streak >= alertDays) {
      consecutiveAlerts.push({
        student_id: s.student_id,
        full_name: (s.prefix || '') + s.first_name + ' ' + s.last_name,
        class_id: s.class_id,
        streak_days: streak,
      });
    }
  });

  return {
    ok: true,
    data: {
      date: dateStr,
      alertDays: alertDays,
      classStats: classStats,
      consecutiveAlerts: consecutiveAlerts,
    },
  };
}
