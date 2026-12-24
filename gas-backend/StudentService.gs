/**
 * StudentService.gs — จัดการทะเบียนนักเรียนรายบุคคล, นำเข้าไฟล์ DMC แบบ Batch (Upsert), อัปโหลดรูปลง Drive และย้ายเข้า-ออก
 */

function getYearSpreadsheet(yearId) {
  var masterSs = getMasterSpreadsheet();
  var years = readTableSheet(masterSs.getSheetByName('Academic_Years'));
  var found = null;
  for (var i = 0; i < years.length; i++) {
    if (String(years[i].year_id) === String(yearId)) {
      found = years[i];
      break;
    }
  }
  if (!found || !found.spreadsheet_id) {
    throw new Error('ไม่พบฐานข้อมูลของปีการศึกษา ' + yearId);
  }
  return {
    ss: SpreadsheetApp.openById(found.spreadsheet_id),
    driveFolderId: found.drive_folder_id,
    yearMeta: found,
  };
}

function assertClassAccess(user, classId) {
  if (user.role === 'ADMIN' || user.role === 'EXECUTIVE') return;
  if (!classId || classId === 'ALL') return;
  if ((user.assigned_class_ids || []).indexOf(String(classId)) === -1) {
    throw new Error('คุณไม่มีสิทธิ์เข้าถึงข้อมูลห้องเรียนนี้');
  }
}

function getStudents(user, yearId, classId) {
  assertClassAccess(user, classId);
  var yearObj = getYearSpreadsheet(yearId);
  var rows = readTableSheet(yearObj.ss.getSheetByName('Students'));

  var filtered = rows.filter(function (s) {
    if (user.role === 'TEACHER') {
      if ((user.assigned_class_ids || []).indexOf(String(s.class_id)) === -1) return false;
    }
    if (classId && classId !== 'ALL' && String(s.class_id) !== String(classId)) {
      return false;
    }
    return true;
  });

  filtered.sort(function (a, b) {
    if (String(a.class_id) !== String(b.class_id)) {
      return String(a.class_id).localeCompare(String(b.class_id));
    }
    return Number(a.student_no || 999) - Number(b.student_no || 999);
  });

  filtered.forEach(function (s) {
    if (s.dmc_raw_json) s.dmc_raw = safeJsonParse(s.dmc_raw_json, {});
  });

  return { ok: true, data: filtered };
}

function saveStudent(user, yearId, payload) {
  assertClassAccess(user, payload.class_id);
  var yearObj = getYearSpreadsheet(yearId);
  var sheet = yearObj.ss.getSheetByName('Students');
  var rows = sheet.getDataRange().getValues();
  var headers = rows[0];
  var idx = indexMap(headers);

  var photoDriveId = payload.photo_drive_id || '';
  if (payload.photo_base64) {
    var yearFolder = DriveApp.getFolderById(yearObj.driveFolderId);
    var photosRoot = ensureFolder(yearFolder, 'รูปถ่ายนักเรียน');
    var clsFolder = ensureFolder(photosRoot, String(payload.class_id || 'GENERAL'));
    var uploaded = uploadBase64Image(
      clsFolder.getId(),
      (payload.student_code || payload.first_name || 'student') + '.jpg',
      payload.photo_base64,
      'image/jpeg'
    );
    photoDriveId = uploaded.fileId;
  }

  var studentId = payload.student_id || 'STD_' + Utilities.getUuid().slice(0, 8).toUpperCase();
  var nowIso = new Date().toISOString();

  var record = {
    student_id: studentId,
    student_code: String(payload.student_code || ''),
    citizen_id: String(payload.citizen_id || ''),
    class_id: String(payload.class_id || ''),
    student_no: Number(payload.student_no || 0),
    prefix: String(payload.prefix || ''),
    first_name: String(payload.first_name || ''),
    last_name: String(payload.last_name || ''),
    nickname: String(payload.nickname || ''),
    gender: String(payload.gender || 'ช'),
    dob: String(payload.dob || ''),
    blood_type: String(payload.blood_type || '-'),
    photo_drive_id: photoDriveId,
    parent_name: String(payload.parent_name || ''),
    parent_phone: String(payload.parent_phone || ''),
    address: String(payload.address || ''),
    lat: payload.lat || '',
    lng: payload.lng || '',
    family_income: String(payload.family_income || ''),
    special_tags: String(payload.special_tags || ''),
    status: String(payload.status || 'STUDYING'),
    updated_at: nowIso,
  };

  var rowValues = headers.map(function (h) {
    var key = String(h).trim();
    return record[key] !== undefined ? record[key] : '';
  });

  var updated = false;
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][idx.student_id]) === String(studentId)) {
      sheet.getRange(i + 1, 1, 1, rowValues.length).setValues([rowValues]);
      updated = true;
      break;
    }
  }
  if (!updated) {
    sheet.appendRow(rowValues);
  }

  appendAuditLog(user.user_id, updated ? 'UPDATE_STUDENT' : 'CREATE_STUDENT', 'STUDENTS', studentId);
  return { ok: true, data: record };
}

/**
 * นำเข้าข้อมูลนักเรียนจากไฟล์ DMC แบบ Batch (Upsert ด้วย student_code หรือ citizen_id)
 */
function importStudentsBatch(user, yearId, studentsList) {
  if (!Array.isArray(studentsList) || studentsList.length === 0) {
    return { ok: false, error: 'ไม่มีข้อมูลนักเรียนสำหรับนำเข้า' };
  }

  var yearObj = getYearSpreadsheet(yearId);
  var sheet = yearObj.ss.getSheetByName('Students');
  var existingValues = sheet.getDataRange().getValues();
  var headers = existingValues[0].map(function (h) {
    return String(h).trim();
  });
  var idx = indexMap(headers);

  var byCode = {};
  var byCitizen = {};
  var byName = {};
  for (var i = 1; i < existingValues.length; i++) {
    var code = String(existingValues[i][idx.student_code] || '').trim();
    var cid = String(existingValues[i][idx.citizen_id] || '').trim();
    var nm = String(existingValues[i][idx.first_name] || '').trim() + '|' + String(existingValues[i][idx.last_name] || '').trim();
    if (code) byCode[code] = i;
    if (cid) byCitizen[cid] = i;
    if (nm !== '|') byName[nm] = i;
  }

  var inserted = 0;
  var updated = 0;
  var nowIso = new Date().toISOString();

  studentsList.forEach(function (item) {
    if (user.role === 'TEACHER' && (user.assigned_class_ids || []).indexOf(String(item.class_id)) === -1) {
      return; // ข้ามห้องที่ครูไม่มีสิทธิ์
    }

    var codeKey = String(item.student_code || '').trim();
    var cidKey = String(item.citizen_id || '').trim();
    var nameKey = String(item.first_name || '').trim() + '|' + String(item.last_name || '').trim();
    var matchRowIdx = -1;
    if (cidKey && byCitizen[cidKey] !== undefined) matchRowIdx = byCitizen[cidKey];
    else if (codeKey && byCode[codeKey] !== undefined) matchRowIdx = byCode[codeKey];
    else if (nameKey !== '|' && byName[nameKey] !== undefined) matchRowIdx = byName[nameKey];

    var existingRow = matchRowIdx !== -1 ? existingValues[matchRowIdx] : null;
    var studentId = existingRow
      ? existingRow[idx.student_id]
      : 'STD_' + Utilities.getUuid().slice(0, 8).toUpperCase();

    var rowObj = {
      student_id: studentId,
      student_code: codeKey,
      citizen_id: cidKey,
      class_id: String(item.class_id || (existingRow ? existingRow[idx.class_id] : '')),
      student_no: Number(item.student_no || (existingRow ? existingRow[idx.student_no] : 0)),
      prefix: String(item.prefix || ''),
      first_name: String(item.first_name || ''),
      last_name: String(item.last_name || ''),
      nickname: String(item.nickname || (existingRow ? existingRow[idx.nickname] : '')),
      gender: String(item.gender || 'ช'),
      dob: String(item.dob || ''),
      blood_type: String(item.blood_type || '-'),
      photo_drive_id: existingRow ? existingRow[idx.photo_drive_id] : '',
      parent_name: String(item.parent_name || (existingRow ? existingRow[idx.parent_name] : '')),
      parent_phone: String(item.parent_phone || (existingRow ? existingRow[idx.parent_phone] : '')),
      address: String(item.address || (existingRow ? existingRow[idx.address] : '')),
      lat: existingRow ? existingRow[idx.lat] : '',
      lng: existingRow ? existingRow[idx.lng] : '',
      family_income: String(item.family_income || (existingRow ? existingRow[idx.family_income] : '')),
      special_tags: String(item.special_tags || (existingRow ? existingRow[idx.special_tags] : '')),
      status: String(item.status || (existingRow ? existingRow[idx.status] : 'STUDYING')),
      updated_at: nowIso,
      dmc_raw_json: item.dmc_raw ? JSON.stringify(item.dmc_raw) : (existingRow && idx.dmc_raw_json !== undefined ? existingRow[idx.dmc_raw_json] : ''),
    };

    var rowArr = headers.map(function (h) {
      return rowObj[h] !== undefined ? rowObj[h] : '';
    });

    if (matchRowIdx !== -1) {
      existingValues[matchRowIdx] = rowArr;
      updated++;
    } else {
      existingValues.push(rowArr);
      var newIdx = existingValues.length - 1;
      if (codeKey) byCode[codeKey] = newIdx;
      if (cidKey) byCitizen[cidKey] = newIdx;
      inserted++;
    }
  });

  // เขียนกลับทีเดียวแบบ Batch เร็วมาก
  sheet.getRange(1, 1, existingValues.length, headers.length).setValues(existingValues);
  appendAuditLog(user.user_id, 'IMPORT_DMC_STUDENTS', 'STUDENTS', { inserted: inserted, updated: updated });

  return {
    ok: true,
    data: { inserted: inserted, updated: updated, total: inserted + updated },
  };
}

function updateStudentStatus(user, yearId, studentId, status, newClassId) {
  var yearObj = getYearSpreadsheet(yearId);
  var sheet = yearObj.ss.getSheetByName('Students');
  var rows = sheet.getDataRange().getValues();
  var idx = indexMap(rows[0]);

  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][idx.student_id]) === String(studentId)) {
      assertClassAccess(user, rows[i][idx.class_id]);
      if (status) sheet.getRange(i + 1, idx.status + 1).setValue(String(status));
      if (newClassId) sheet.getRange(i + 1, idx.class_id + 1).setValue(String(newClassId));
      sheet.getRange(i + 1, idx.updated_at + 1).setValue(new Date().toISOString());
      appendAuditLog(user.user_id, 'UPDATE_STUDENT_STATUS', 'STUDENTS', studentId + ' -> ' + status);
      return { ok: true };
    }
  }
  return { ok: false, error: 'ไม่พบข้อมูลนักเรียน' };
}
