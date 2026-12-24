/**
 * HealthBehaviorService.gs — โมดูลสุขภาพ–โภชนาการ, พฤติกรรม–โฮมรูม และโปรไฟล์นักเรียน 360 องศา
 */

function getHealthOverview(user, yearId, term, classId) {
  assertClassAccess(user, classId);
  var yearObj = getYearSpreadsheet(yearId);
  var ss = yearObj.ss;

  var filterScope = function (rows, checkTerm) {
    return rows.filter(function (r) {
      if (user.role === 'TEACHER' && (user.assigned_class_ids || []).indexOf(String(r.class_id)) === -1) return false;
      if (classId && classId !== 'ALL' && String(r.class_id) !== String(classId)) return false;
      if (checkTerm && term && String(r.term) !== String(term)) return false;
      return true;
    });
  };

  return {
    ok: true,
    data: {
      growthRecords: filterScope(readTableSheet(ss.getSheetByName('Health_Growth')), true),
      lunchMilkLogs: filterScope(readTableSheet(ss.getSheetByName('Lunch_Milk')), true),
    },
  };
}

function saveGrowthBatch(user, yearId, payload) {
  var term = Number(payload.term || 1);
  var round = String(payload.round || 'ต้นเทอม');
  var classId = String(payload.class_id || '');
  var records = payload.records || [];
  assertClassAccess(user, classId);

  var yearObj = getYearSpreadsheet(yearId);
  var sheet = yearObj.ss.getSheetByName('Health_Growth');
  var allValues = sheet.getDataRange().getValues();
  var headers = allValues[0].map(function (h) { return String(h).trim(); });
  var idx = indexMap(headers);

  var kept = [allValues[0]];
  for (var i = 1; i < allValues.length; i++) {
    var same =
      String(allValues[i][idx.term]) === String(term) &&
      String(allValues[i][idx.round]) === round &&
      String(allValues[i][idx.class_id]) === classId;
    if (!same) kept.push(allValues[i]);
  }

  var today = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd');
  records.forEach(function (rec) {
    if (!rec.weight_kg && !rec.height_cm && !rec.dental_vision_note && !rec.illness_note) return;
    kept.push([
      'HLT_' + term + '_' + rec.student_id + '_' + Date.now().toString().slice(-4),
      term,
      round,
      String(rec.student_id),
      classId,
      String(rec.measure_date || today),
      rec.weight_kg !== '' ? Number(rec.weight_kg) : '',
      rec.height_cm !== '' ? Number(rec.height_cm) : '',
      rec.age_months !== '' ? Number(rec.age_months) : '',
      String(rec.bmi_status || ''),
      String(rec.dental_vision_note || ''),
      String(rec.illness_note || ''),
      user.user_id,
    ]);
  });

  sheet.clearContents();
  sheet.getRange(1, 1, kept.length, headers.length).setValues(kept);
  appendAuditLog(user.user_id, 'SAVE_HEALTH_GROWTH', 'HEALTH', classId + ' / ' + round);
  return { ok: true, data: { savedCount: records.length } };
}

function saveLunchMilk(user, yearId, payload) {
  assertClassAccess(user, payload.class_id);
  var yearObj = getYearSpreadsheet(yearId);
  var sheet = yearObj.ss.getSheetByName('Lunch_Milk');
  var rows = sheet.getDataRange().getValues();
  var headers = rows[0].map(function (h) { return String(h).trim(); });
  var idx = indexMap(headers);

  var dateStr = String(payload.date || '').slice(0, 10);
  var classId = String(payload.class_id || '');
  var logId = payload.log_id || 'LM_' + dateStr.replace(/-/g, '') + '_' + classId;

  var rowArr = [
    logId,
    dateStr,
    Number(payload.term || 1),
    classId,
    Number(payload.student_present_count || 0),
    Number(payload.lunch_count || 0),
    Number(payload.milk_count || 0),
    String(payload.note || ''),
    user.user_id,
  ];

  var updated = false;
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][idx.date]).slice(0, 10) === dateStr && String(rows[i][idx.class_id]) === classId) {
      sheet.getRange(i + 1, 1, 1, rowArr.length).setValues([rowArr]);
      updated = true;
      break;
    }
  }
  if (!updated) sheet.appendRow(rowArr);

  appendAuditLog(user.user_id, 'SAVE_LUNCH_MILK', 'HEALTH', dateStr + ' / ' + classId);
  return { ok: true };
}

function getBehaviorLogs(user, yearId, term, classId) {
  assertClassAccess(user, classId);
  var yearObj = getYearSpreadsheet(yearId);
  var rows = readTableSheet(yearObj.ss.getSheetByName('Behavior_Homeroom')).filter(function (r) {
    if (user.role === 'TEACHER' && (user.assigned_class_ids || []).indexOf(String(r.class_id)) === -1) return false;
    if (classId && classId !== 'ALL' && String(r.class_id) !== String(classId)) return false;
    if (term && String(r.term) !== String(term)) return false;
    return true;
  });

  rows.forEach(function (r) {
    r.photo_drive_ids = safeJsonParse(r.photo_drive_ids, []);
  });
  rows.sort(function (a, b) {
    return String(b.date).localeCompare(String(a.date));
  });

  return { ok: true, data: rows };
}

function saveBehaviorLog(user, yearId, payload) {
  assertClassAccess(user, payload.class_id);
  var yearObj = getYearSpreadsheet(yearId);
  var sheet = yearObj.ss.getSheetByName('Behavior_Homeroom');

  var photoDriveIds = Array.isArray(payload.photo_drive_ids) ? payload.photo_drive_ids.slice() : [];
  var newPhotos = Array.isArray(payload.photo_base64_list) ? payload.photo_base64_list : [];
  if (newPhotos.length > 0) {
    var yearFolder = DriveApp.getFolderById(yearObj.driveFolderId);
    var actFolder = ensureFolder(yearFolder, 'รูปภาพกิจกรรมโฮมรูม');
    newPhotos.forEach(function (b64, i) {
      var up = uploadBase64Image(actFolder.getId(), 'homeroom_' + Date.now() + '_' + (i + 1) + '.jpg', b64, 'image/jpeg');
      photoDriveIds.push(up.fileId);
    });
  }

  var entryId = payload.entry_id || 'BEH_' + Utilities.getUuid().slice(0, 8).toUpperCase();
  var rowArr = [
    entryId,
    String(payload.date || '').slice(0, 10),
    Number(payload.term || 1),
    String(payload.class_id || ''),
    String(payload.student_id || ''),
    String(payload.entry_type || 'HOMEROOM'),
    String(payload.title || ''),
    String(payload.detail || ''),
    Number(payload.score_delta || 0),
    JSON.stringify(photoDriveIds),
    user.user_id,
  ];

  sheet.appendRow(rowArr);
  appendAuditLog(user.user_id, 'SAVE_BEHAVIOR', 'BEHAVIOR', payload.entry_type + ' / ' + entryId);
  return { ok: true, data: { entry_id: entryId } };
}

function deleteBehaviorLog(user, yearId, entryId) {
  var yearObj = getYearSpreadsheet(yearId);
  var sheet = yearObj.ss.getSheetByName('Behavior_Homeroom');
  var rows = sheet.getDataRange().getValues();
  for (var i = rows.length - 1; i >= 1; i--) {
    if (String(rows[i][0]) === String(entryId)) {
      sheet.deleteRow(i + 1);
      appendAuditLog(user.user_id, 'DELETE_BEHAVIOR', 'BEHAVIOR', entryId);
      return { ok: true };
    }
  }
  return { ok: false, error: 'ไม่พบรายการที่ต้องการลบ' };
}

function getStudent360Profile(user, yearId, term, studentId) {
  var yearObj = getYearSpreadsheet(yearId);
  var ss = yearObj.ss;

  var students = readTableSheet(ss.getSheetByName('Students'));
  var student = null;
  for (var i = 0; i < students.length; i++) {
    if (String(students[i].student_id) === String(studentId)) {
      student = students[i];
      break;
    }
  }
  if (!student) return { ok: false, error: 'ไม่พบข้อมูลนักเรียน' };
  assertClassAccess(user, student.class_id);

  var attRows = readTableSheet(ss.getSheetByName('Attendance')).filter(function (r) {
    return String(r.student_id) === String(studentId) && (!term || String(r.term) === String(term));
  });
  var attSummary = { present: 0, absent: 0, sick: 0, leave: 0, late: 0, total: attRows.length };
  attRows.forEach(function (r) {
    if (r.status === 'PRESENT') attSummary.present++;
    else if (r.status === 'ABSENT') attSummary.absent++;
    else if (r.status === 'SICK') attSummary.sick++;
    else if (r.status === 'LEAVE') attSummary.leave++;
    else if (r.status === 'LATE') attSummary.late++;
  });
  attSummary.percent =
    attSummary.total > 0 ? Math.round(((attSummary.present + attSummary.late) / attSummary.total) * 1000) / 10 : 100;

  var visits = readTableSheet(ss.getSheetByName('Home_Visits')).filter(function (v) {
    return String(v.student_id) === String(studentId);
  });
  var screenings = readTableSheet(ss.getSheetByName('Screening_SDQ')).filter(function (s) {
    return String(s.student_id) === String(studentId);
  });
  var scholarships = readTableSheet(ss.getSheetByName('Scholarships')).filter(function (s) {
    return String(s.student_id) === String(studentId);
  });
  var health = readTableSheet(ss.getSheetByName('Health_Growth')).filter(function (h) {
    return String(h.student_id) === String(studentId);
  });
  var behaviors = readTableSheet(ss.getSheetByName('Behavior_Homeroom')).filter(function (b) {
    return String(b.student_id) === String(studentId);
  });

  return {
    ok: true,
    data: {
      student: student,
      attendance: attSummary,
      homeVisit: visits[visits.length - 1] || null,
      screening: screenings[screenings.length - 1] || null,
      scholarships: scholarships,
      healthHistory: health,
      behaviors: behaviors,
    },
  };
}
