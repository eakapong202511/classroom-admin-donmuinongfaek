/**
 * RolloverService.gs — ระบบเลื่อนชั้นนักเรียนอัตโนมัติขึ้นปีการศึกษาใหม่ (Rollover Wizard)
 */

function previewRollover(user, fromYearId, toYearId) {
  requireRole(user, ['ADMIN']);
  var masterSs = getMasterSpreadsheet();
  var classrooms = readTableSheet(masterSs.getSheetByName('Classrooms'));
  var classMap = {};
  classrooms.forEach(function (c) {
    classMap[String(c.class_id)] = c;
  });

  var fromObj = getYearSpreadsheet(fromYearId);
  var students = readTableSheet(fromObj.ss.getSheetByName('Students')).filter(function (s) {
    return String(s.status) === 'STUDYING';
  });

  var summaryMap = {};
  var promotedCount = 0;
  var graduatedCount = 0;

  students.forEach(function (s) {
    var curCls = classMap[String(s.class_id)];
    var nextId = curCls ? String(curCls.next_class_id || 'GRADUATED') : 'GRADUATED';
    var nextCls = classMap[nextId];
    var key = String(s.class_id) + '->' + nextId;
    if (!summaryMap[key]) {
      summaryMap[key] = {
        from_class_id: String(s.class_id),
        from_label: curCls ? curCls.grade_name + '/' + curCls.room_name : String(s.class_id),
        to_class_id: nextId,
        to_label: nextId === 'GRADUATED' ? 'จบการศึกษา' : nextCls ? nextCls.grade_name + '/' + nextCls.room_name : nextId,
        count: 0,
      };
    }
    summaryMap[key].count++;
    if (nextId === 'GRADUATED') graduatedCount++;
    else promotedCount++;
  });

  return {
    ok: true,
    data: {
      fromYearId: String(fromYearId),
      toYearId: String(toYearId),
      totalStudying: students.length,
      promotedCount: promotedCount,
      graduatedCount: graduatedCount,
      groups: Object.keys(summaryMap).map(function (k) { return summaryMap[k]; }),
    },
  };
}

function executeRollover(user, fromYearId, toYearId) {
  requireRole(user, ['ADMIN']);
  var fromStr = String(fromYearId || '').trim();
  var toStr = String(toYearId || '').trim();
  if (!/^\d{4}$/.test(toStr) || fromStr === toStr) {
    return { ok: false, error: 'กรุณาระบุปีการศึกษาปลายทางเป็น พ.ศ. 4 หลักที่ต่างจากปีต้นทาง' };
  }

  var masterSs = getMasterSpreadsheet();
  var aySheet = masterSs.getSheetByName('Academic_Years');
  var years = readTableSheet(aySheet);
  var targetExists = years.some(function (y) { return String(y.year_id) === toStr; });
  if (!targetExists) {
    createAnnualDatabaseInternal(toStr, false);
  }

  var classrooms = readTableSheet(masterSs.getSheetByName('Classrooms'));
  var classMap = {};
  classrooms.forEach(function (c) { classMap[String(c.class_id)] = c; });

  var fromObj = getYearSpreadsheet(fromStr);
  var toObj = getYearSpreadsheet(toStr);

  var fromStudents = readTableSheet(fromObj.ss.getSheetByName('Students')).filter(function (s) {
    return String(s.status) === 'STUDYING';
  });

  var toSheet = toObj.ss.getSheetByName('Students');
  var toValues = toSheet.getDataRange().getValues();
  var headers = toValues[0].map(function (h) { return String(h).trim(); });
  var nowIso = new Date().toISOString();

  var classNoCounter = {};
  var promoted = 0;
  var graduated = 0;

  fromStudents.forEach(function (s) {
    var curCls = classMap[String(s.class_id)];
    var nextId = curCls ? String(curCls.next_class_id || 'GRADUATED') : 'GRADUATED';
    if (nextId === 'GRADUATED') {
      graduated++;
      return;
    }
    classNoCounter[nextId] = (classNoCounter[nextId] || 0) + 1;
    var promotedObj = {
      student_id: s.student_id,
      student_code: s.student_code,
      citizen_id: s.citizen_id,
      class_id: nextId,
      student_no: classNoCounter[nextId],
      prefix: s.prefix,
      first_name: s.first_name,
      last_name: s.last_name,
      nickname: s.nickname,
      gender: s.gender,
      dob: s.dob,
      blood_type: s.blood_type,
      photo_drive_id: s.photo_drive_id,
      parent_name: s.parent_name,
      parent_phone: s.parent_phone,
      address: s.address,
      lat: s.lat,
      lng: s.lng,
      family_income: s.family_income,
      special_tags: s.special_tags,
      status: 'STUDYING',
      updated_at: nowIso,
    };
    toValues.push(headers.map(function (h) { return promotedObj[h] !== undefined ? promotedObj[h] : ''; }));
    promoted++;
  });

  if (toValues.length > 1) {
    toSheet.getRange(1, 1, toValues.length, headers.length).setValues(toValues);
  }

  appendAuditLog(user.user_id, 'EXECUTE_ROLLOVER', 'ADMIN', {
    fromYearId: fromStr,
    toYearId: toStr,
    promoted: promoted,
    graduated: graduated,
  });

  return {
    ok: true,
    data: { fromYearId: fromStr, toYearId: toStr, promoted: promoted, graduated: graduated },
  };
}
