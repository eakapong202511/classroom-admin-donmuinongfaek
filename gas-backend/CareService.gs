/**
 * CareService.gs — ระบบดูแลช่วยเหลือนักเรียน (เยี่ยมบ้าน + คัดกรอง 5 ด้าน + SDQ + ทุนการศึกษา)
 */

function getCareOverview(user, yearId, term, classId) {
  assertClassAccess(user, classId);
  var yearObj = getYearSpreadsheet(yearId);
  var ss = yearObj.ss;

  var filterByScope = function (rows, checkTerm) {
    return rows.filter(function (r) {
      if (user.role === 'TEACHER' && (user.assigned_class_ids || []).indexOf(String(r.class_id)) === -1) return false;
      if (classId && classId !== 'ALL' && String(r.class_id) !== String(classId)) return false;
      if (checkTerm && term && String(r.term) !== String(term)) return false;
      return true;
    });
  };

  var homeVisits = filterByScope(readTableSheet(ss.getSheetByName('Home_Visits')), true).map(function (v) {
    v.photo_drive_ids = safeJsonParse(v.photo_drive_ids, []);
    return v;
  });

  var screenings = filterByScope(readTableSheet(ss.getSheetByName('Screening_SDQ')), true).map(function (s) {
    s.sdq_answers = safeJsonParse(s.sdq_answers_json, {});
    return s;
  });

  var scholarships = filterByScope(readTableSheet(ss.getSheetByName('Scholarships')), false);

  return {
    ok: true,
    data: {
      homeVisits: homeVisits,
      screenings: screenings,
      scholarships: scholarships,
    },
  };
}

function saveHomeVisit(user, yearId, payload) {
  assertClassAccess(user, payload.class_id);
  var yearObj = getYearSpreadsheet(yearId);
  var sheet = yearObj.ss.getSheetByName('Home_Visits');
  var rows = sheet.getDataRange().getValues();
  var headers = rows[0].map(function (h) { return String(h).trim(); });
  var idx = indexMap(headers);

  var existingDriveIds = Array.isArray(payload.photo_drive_ids) ? payload.photo_drive_ids.slice() : [];
  var newPhotos = Array.isArray(payload.photo_base64_list) ? payload.photo_base64_list : [];

  if (newPhotos.length > 0) {
    var yearFolder = DriveApp.getFolderById(yearObj.driveFolderId);
    var visitsRoot = ensureFolder(yearFolder, 'รูปภาพเยี่ยมบ้าน');
    var clsFolder = ensureFolder(visitsRoot, String(payload.class_id || 'GENERAL'));
    newPhotos.forEach(function (b64, i) {
      var up = uploadBase64Image(
        clsFolder.getId(),
        'visit_' + payload.student_id + '_' + Date.now() + '_' + (i + 1) + '.jpg',
        b64,
        'image/jpeg'
      );
      existingDriveIds.push(up.fileId);
    });
  }

  var visitId = payload.visit_id || 'VIS_' + Utilities.getUuid().slice(0, 8).toUpperCase();
  var record = {
    visit_id: visitId,
    term: Number(payload.term || 1),
    student_id: String(payload.student_id || ''),
    class_id: String(payload.class_id || ''),
    visit_date: String(payload.visit_date || ''),
    living_condition: String(payload.living_condition || ''),
    travel_mode: String(payload.travel_mode || ''),
    needs_help: String(payload.needs_help || ''),
    summary: String(payload.summary || ''),
    lat: payload.lat || '',
    lng: payload.lng || '',
    photo_drive_ids: JSON.stringify(existingDriveIds),
    visited_by: user.user_id,
    approved_by: String(payload.approved_by || ''),
  };

  var rowArr = headers.map(function (h) { return record[h] !== undefined ? record[h] : ''; });
  var updated = false;
  for (var i = 1; i < rows.length; i++) {
    if (
      String(rows[i][idx.visit_id]) === String(visitId) ||
      (String(rows[i][idx.student_id]) === record.student_id && String(rows[i][idx.term]) === String(record.term))
    ) {
      sheet.getRange(i + 1, 1, 1, rowArr.length).setValues([rowArr]);
      updated = true;
      break;
    }
  }
  if (!updated) sheet.appendRow(rowArr);

  appendAuditLog(user.user_id, 'SAVE_HOME_VISIT', 'CARE', record.student_id);
  record.photo_drive_ids = existingDriveIds;
  return { ok: true, data: record };
}

function approveHomeVisit(user, yearId, visitId) {
  requireRole(user, ['ADMIN', 'EXECUTIVE']);
  var yearObj = getYearSpreadsheet(yearId);
  var sheet = yearObj.ss.getSheetByName('Home_Visits');
  var rows = sheet.getDataRange().getValues();
  var idx = indexMap(rows[0]);

  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][idx.visit_id]) === String(visitId)) {
      sheet.getRange(i + 1, idx.approved_by + 1).setValue(user.prefix + user.full_name);
      appendAuditLog(user.user_id, 'APPROVE_HOME_VISIT', 'CARE', visitId);
      return { ok: true };
    }
  }
  return { ok: false, error: 'ไม่พบข้อมูลเยี่ยมบ้าน' };
}

function saveScreeningSdq(user, yearId, payload) {
  assertClassAccess(user, payload.class_id);
  var yearObj = getYearSpreadsheet(yearId);
  var sheet = yearObj.ss.getSheetByName('Screening_SDQ');
  var rows = sheet.getDataRange().getValues();
  var headers = rows[0].map(function (h) { return String(h).trim(); });
  var idx = indexMap(headers);

  var screenId = payload.screen_id || 'SCR_' + Utilities.getUuid().slice(0, 8).toUpperCase();
  var record = {
    screen_id: screenId,
    term: Number(payload.term || 1),
    student_id: String(payload.student_id || ''),
    class_id: String(payload.class_id || ''),
    screen_learning: String(payload.screen_learning || 'ปกติ'),
    screen_health: String(payload.screen_health || 'ปกติ'),
    screen_econ: String(payload.screen_econ || 'ปกติ'),
    screen_family: String(payload.screen_family || 'ปกติ'),
    screen_behavior: String(payload.screen_behavior || 'ปกติ'),
    overall_group: String(payload.overall_group || 'ปกติ'),
    sdq_answers_json: JSON.stringify(payload.sdq_answers || {}),
    sdq_total_score: payload.sdq_total_score !== undefined ? Number(payload.sdq_total_score) : '',
    sdq_result: String(payload.sdq_result || ''),
    recorded_by: user.user_id,
    updated_at: new Date().toISOString(),
  };

  var rowArr = headers.map(function (h) { return record[h] !== undefined ? record[h] : ''; });
  var updated = false;
  for (var i = 1; i < rows.length; i++) {
    if (
      String(rows[i][idx.screen_id]) === String(screenId) ||
      (String(rows[i][idx.student_id]) === record.student_id && String(rows[i][idx.term]) === String(record.term))
    ) {
      sheet.getRange(i + 1, 1, 1, rowArr.length).setValues([rowArr]);
      updated = true;
      break;
    }
  }
  if (!updated) sheet.appendRow(rowArr);

  appendAuditLog(user.user_id, 'SAVE_SCREENING_SDQ', 'CARE', record.student_id);
  return { ok: true, data: record };
}

function saveScholarship(user, yearId, payload) {
  assertClassAccess(user, payload.class_id);
  var yearObj = getYearSpreadsheet(yearId);
  var sheet = yearObj.ss.getSheetByName('Scholarships');
  var rows = sheet.getDataRange().getValues();
  var headers = rows[0].map(function (h) { return String(h).trim(); });
  var idx = indexMap(headers);

  var itemId = payload.item_id || 'SCH_' + Utilities.getUuid().slice(0, 8).toUpperCase();
  var record = {
    item_id: itemId,
    student_id: String(payload.student_id || ''),
    class_id: String(payload.class_id || ''),
    scholarship_name: String(payload.scholarship_name || ''),
    amount: Number(payload.amount || 0),
    received_date: String(payload.received_date || ''),
    support_plan: String(payload.support_plan || ''),
    follow_up_note: String(payload.follow_up_note || ''),
    recorded_by: user.user_id,
  };

  var rowArr = headers.map(function (h) { return record[h] !== undefined ? record[h] : ''; });
  var updated = false;
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][idx.item_id]) === String(itemId)) {
      sheet.getRange(i + 1, 1, 1, rowArr.length).setValues([rowArr]);
      updated = true;
      break;
    }
  }
  if (!updated) sheet.appendRow(rowArr);

  appendAuditLog(user.user_id, 'SAVE_SCHOLARSHIP', 'CARE', itemId);
  return { ok: true, data: record };
}

function deleteScholarship(user, yearId, itemId) {
  var yearObj = getYearSpreadsheet(yearId);
  var sheet = yearObj.ss.getSheetByName('Scholarships');
  var rows = sheet.getDataRange().getValues();
  for (var i = rows.length - 1; i >= 1; i--) {
    if (String(rows[i][0]) === String(itemId)) {
      sheet.deleteRow(i + 1);
      appendAuditLog(user.user_id, 'DELETE_SCHOLARSHIP', 'CARE', itemId);
      return { ok: true };
    }
  }
  return { ok: false, error: 'ไม่พบรายการทุนการศึกษา' };
}
