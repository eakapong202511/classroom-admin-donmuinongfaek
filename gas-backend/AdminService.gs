/**
 * AdminService.gs — จัดการตั้งค่าโรงเรียน, ระดับชั้น/ห้องเรียน, บัญชีครู/PIN และปีการศึกษา
 */

function getAdminOverviewData() {
  var ss = getMasterSpreadsheet();
  var schoolInfo = readKeyValueSheet(ss.getSheetByName('School_Info'));
  var academicYears = readTableSheet(ss.getSheetByName('Academic_Years'));
  var classrooms = readTableSheet(ss.getSheetByName('Classrooms')).sort(function (a, b) {
    return Number(a.level_order) - Number(b.level_order);
  });
  var teachers = readTableSheet(ss.getSheetByName('Users_Teachers')).map(function (u) {
    return {
      user_id: u.user_id,
      prefix: u.prefix,
      full_name: u.full_name,
      position: u.position,
      role: u.role,
      assigned_class_ids: safeJsonParse(u.assigned_class_ids, []),
      is_active: u.is_active === true || u.is_active === 'TRUE',
    };
  });

  return {
    schoolInfo: schoolInfo,
    academicYears: academicYears,
    classrooms: classrooms,
    teachers: teachers,
  };
}

function updateSchoolInfo(user, payload) {
  var ss = getMasterSpreadsheet();
  var sheet = ss.getSheetByName('School_Info');
  var rows = sheet.getDataRange().getValues();
  var keyToRow = {};
  for (var i = 1; i < rows.length; i++) {
    keyToRow[String(rows[i][0])] = i + 1;
  }

  var allowedKeys = [
    'school_name',
    'school_affiliation',
    'director_name',
    'academic_head_name',
    'logo_drive_id',
    'logo_url',
    'absence_alert_days',
    'enable_conduct_score',
  ];

  allowedKeys.forEach(function (k) {
    if (payload[k] !== undefined) {
      if (keyToRow[k]) {
        sheet.getRange(keyToRow[k], 2).setValue(String(payload[k]));
      } else {
        sheet.appendRow([k, String(payload[k])]);
      }
    }
  });

  appendAuditLog(user.user_id, 'UPDATE_SCHOOL_INFO', 'ADMIN', payload);
  return { ok: true, data: readKeyValueSheet(sheet) };
}

function uploadSchoolLogo(user, payload) {
  var assetsFolderId = PropertiesService.getScriptProperties().getProperty('ASSETS_FOLDER_ID');
  var uploaded = uploadBase64Image(assetsFolderId, payload.filename || 'school_logo.png', payload.base64, payload.mimeType || 'image/png');
  updateSchoolInfo(user, { logo_drive_id: uploaded.fileId });
  return { ok: true, data: uploaded };
}

function saveClassroom(user, payload) {
  var ss = getMasterSpreadsheet();
  var sheet = ss.getSheetByName('Classrooms');
  var rows = sheet.getDataRange().getValues();
  var idx = indexMap(rows[0]);

  var classId = payload.class_id || 'CLS_' + Utilities.getUuid().slice(0, 6).toUpperCase();
  var rowData = [
    classId,
    Number(payload.level_order || rows.length),
    String(payload.grade_name || '').trim(),
    String(payload.room_name || '1').trim(),
    String(payload.next_class_id || 'GRADUATED'),
    payload.is_active !== false,
  ];

  var updated = false;
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][idx.class_id]) === String(classId)) {
      sheet.getRange(i + 1, 1, 1, rowData.length).setValues([rowData]);
      updated = true;
      break;
    }
  }
  if (!updated) {
    sheet.appendRow(rowData);
  }

  appendAuditLog(user.user_id, updated ? 'UPDATE_CLASSROOM' : 'CREATE_CLASSROOM', 'ADMIN', classId);
  return { ok: true, data: { class_id: classId } };
}

function deleteClassroom(user, classId) {
  var ss = getMasterSpreadsheet();
  var sheet = ss.getSheetByName('Classrooms');
  var rows = sheet.getDataRange().getValues();
  for (var i = rows.length - 1; i >= 1; i--) {
    if (String(rows[i][0]) === String(classId)) {
      sheet.deleteRow(i + 1);
      appendAuditLog(user.user_id, 'DELETE_CLASSROOM', 'ADMIN', classId);
      return { ok: true };
    }
  }
  return { ok: false, error: 'ไม่พบห้องเรียนที่ต้องการลบ' };
}

function saveTeacher(user, payload) {
  var ss = getMasterSpreadsheet();
  var sheet = ss.getSheetByName('Users_Teachers');
  var rows = sheet.getDataRange().getValues();
  var idx = indexMap(rows[0]);

  var userId = payload.user_id || 'USR_' + Utilities.getUuid().slice(0, 6).toUpperCase();
  var assignedJson = JSON.stringify(Array.isArray(payload.assigned_class_ids) ? payload.assigned_class_ids : []);

  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][idx.user_id]) === String(userId)) {
      sheet.getRange(i + 1, idx.prefix + 1).setValue(String(payload.prefix || ''));
      sheet.getRange(i + 1, idx.full_name + 1).setValue(String(payload.full_name || ''));
      sheet.getRange(i + 1, idx.position + 1).setValue(String(payload.position || 'ครู'));
      sheet.getRange(i + 1, idx.role + 1).setValue(String(payload.role || 'TEACHER'));
      sheet.getRange(i + 1, idx.assigned_class_ids + 1).setValue(assignedJson);
      sheet.getRange(i + 1, idx.is_active + 1).setValue(payload.is_active !== false);
      appendAuditLog(user.user_id, 'UPDATE_TEACHER', 'ADMIN', userId);
      return { ok: true, data: { user_id: userId } };
    }
  }

  // สร้างครูใหม่ (ต้องมี PIN เริ่มต้น)
  var pin = String(payload.pin || '1234');
  if (!/^\d{4,6}$/.test(pin)) {
    return { ok: false, error: 'รหัส PIN ต้องเป็นตัวเลข 4–6 หลัก' };
  }
  var salt = Utilities.getUuid().slice(0, 12);
  var pinHash = hashPin(pin, salt);

  sheet.appendRow([
    userId,
    String(payload.prefix || ''),
    String(payload.full_name || ''),
    String(payload.position || 'ครู'),
    String(payload.role || 'TEACHER'),
    pinHash,
    salt,
    assignedJson,
    payload.is_active !== false,
    0,
    '',
  ]);

  appendAuditLog(user.user_id, 'CREATE_TEACHER', 'ADMIN', userId);
  return { ok: true, data: { user_id: userId } };
}

function resetTeacherPin(user, targetUserId, newPin) {
  if (!/^\d{4,6}$/.test(String(newPin || ''))) {
    return { ok: false, error: 'รหัส PIN ใหม่ต้องเป็นตัวเลข 4–6 หลัก' };
  }
  var ss = getMasterSpreadsheet();
  var sheet = ss.getSheetByName('Users_Teachers');
  var rows = sheet.getDataRange().getValues();
  var idx = indexMap(rows[0]);

  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][idx.user_id]) === String(targetUserId)) {
      var salt = Utilities.getUuid().slice(0, 12);
      sheet.getRange(i + 1, idx.pin_hash + 1).setValue(hashPin(String(newPin), salt));
      sheet.getRange(i + 1, idx.pin_salt + 1).setValue(salt);
      sheet.getRange(i + 1, idx.failed_attempts + 1).setValue(0);
      sheet.getRange(i + 1, idx.locked_until + 1).setValue('');
      appendAuditLog(user.user_id, 'RESET_PIN', 'ADMIN', targetUserId);
      return { ok: true };
    }
  }
  return { ok: false, error: 'ไม่พบบัญชีครูที่ต้องการรีเซ็ต PIN' };
}

function deleteTeacher(user, targetUserId) {
  if (String(user.user_id) === String(targetUserId)) {
    return { ok: false, error: 'ไม่สามารถลบบัญชีที่กำลังใช้งานอยู่ได้' };
  }
  var ss = getMasterSpreadsheet();
  var sheet = ss.getSheetByName('Users_Teachers');
  var rows = sheet.getDataRange().getValues();
  for (var i = rows.length - 1; i >= 1; i--) {
    if (String(rows[i][0]) === String(targetUserId)) {
      sheet.deleteRow(i + 1);
      appendAuditLog(user.user_id, 'DELETE_TEACHER', 'ADMIN', targetUserId);
      return { ok: true };
    }
  }
  return { ok: false, error: 'ไม่พบบัญชีครู' };
}

function setActiveAcademicYear(user, yearId, activeTerm) {
  var ss = getMasterSpreadsheet();
  var sheet = ss.getSheetByName('Academic_Years');
  var rows = sheet.getDataRange().getValues();
  var idx = indexMap(rows[0]);

  for (var i = 1; i < rows.length; i++) {
    var isTarget = String(rows[i][idx.year_id]) === String(yearId);
    sheet.getRange(i + 1, idx.is_current + 1).setValue(isTarget);
    if (isTarget && activeTerm) {
      sheet.getRange(i + 1, idx.active_term + 1).setValue(Number(activeTerm));
    }
  }
  appendAuditLog(user.user_id, 'SET_ACTIVE_YEAR', 'ADMIN', yearId + '/' + activeTerm);
  return { ok: true };
}

function createAcademicYear(user, yearId) {
  var yStr = String(yearId || '').trim();
  if (!/^\d{4}$/.test(yStr)) {
    return { ok: false, error: 'กรุณาระบุปีการศึกษาเป็นตัวเลข พ.ศ. 4 หลัก (เช่น 2570)' };
  }
  var ss = getMasterSpreadsheet();
  var existing = readTableSheet(ss.getSheetByName('Academic_Years'));
  for (var i = 0; i < existing.length; i++) {
    if (String(existing[i].year_id) === yStr) {
      return { ok: false, error: 'มีปีการศึกษา ' + yStr + ' อยู่ในระบบแล้ว' };
    }
  }
  var created = createAnnualDatabaseInternal(yStr, false);
  appendAuditLog(user.user_id, 'CREATE_ACADEMIC_YEAR', 'ADMIN', yStr);
  return { ok: true, data: created };
}
