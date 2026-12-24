/**
 * AuthService.gs — ระบบยืนยันตัวตนแบบเลือกชื่อครู + รหัส PIN 4-6 หลัก
 * เข้ารหัสด้วย SHA-256 + Salt และล็อกชั่วคราว 5 นาทีเมื่อกรอกผิดเกิน 5 ครั้ง
 */

function hashPin(pin, salt) {
  var raw = String(salt) + '::' + String(pin);
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, raw, Utilities.Charset.UTF_8);
  return digest
    .map(function (b) {
      var v = (b < 0 ? b + 256 : b).toString(16);
      return v.length === 1 ? '0' + v : v;
    })
    .join('');
}

function getPublicBootstrap() {
  var ss = getMasterSpreadsheet();
  var schoolInfo = readKeyValueSheet(ss.getSheetByName('School_Info'));
  var academicYears = readTableSheet(ss.getSheetByName('Academic_Years'));
  var classrooms = readTableSheet(ss.getSheetByName('Classrooms'))
    .filter(function (c) {
      return c.is_active === true || c.is_active === 'TRUE' || c.is_active === 'true';
    })
    .sort(function (a, b) {
      return Number(a.level_order) - Number(b.level_order);
    });

  // ส่งเฉพาะรายชื่อที่ปลอดภัยสำหรับหน้า Login (ห้ามส่ง pin_hash / pin_salt)
  var teachers = readTableSheet(ss.getSheetByName('Users_Teachers'))
    .filter(function (u) {
      return u.is_active === true || u.is_active === 'TRUE' || u.is_active === 'true';
    })
    .map(function (u) {
      return {
        user_id: u.user_id,
        prefix: u.prefix,
        full_name: u.full_name,
        position: u.position,
        role: u.role,
        assigned_class_ids: safeJsonParse(u.assigned_class_ids, []),
      };
    });

  return {
    schoolInfo: schoolInfo,
    academicYears: academicYears,
    classrooms: classrooms,
    teachers: teachers,
  };
}

function loginWithPin(userId, pin) {
  if (!userId || !pin) {
    return { ok: false, error: 'กรุณาเลือกชื่อผู้ใช้และกรอกรหัส PIN' };
  }
  var pinStr = String(pin).trim();
  if (!/^\d{4,6}$/.test(pinStr)) {
    return { ok: false, error: 'รหัส PIN ต้องเป็นตัวเลข 4–6 หลัก' };
  }

  var ss = getMasterSpreadsheet();
  var sheet = ss.getSheetByName('Users_Teachers');
  var rows = sheet.getDataRange().getValues();
  var headers = rows[0];
  var idx = indexMap(headers);

  var foundRowIndex = -1;
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][idx.user_id]) === String(userId)) {
      foundRowIndex = i + 1;
      break;
    }
  }

  if (foundRowIndex === -1) {
    return { ok: false, error: 'ไม่พบบัญชีผู้ใช้งานนี้ในระบบ' };
  }

  var row = rows[foundRowIndex - 1];
  var isActive = row[idx.is_active] === true || row[idx.is_active] === 'TRUE';
  if (!isActive) {
    return { ok: false, error: 'บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ' };
  }

  // ตรวจสอบการล็อกชั่วคราว
  var lockedUntil = row[idx.locked_until];
  if (lockedUntil) {
    var lockTime = new Date(lockedUntil).getTime();
    if (!isNaN(lockTime) && lockTime > Date.now()) {
      var minsLeft = Math.ceil((lockTime - Date.now()) / 60000);
      return { ok: false, error: 'กรอก PIN ผิดเกินกำหนด กรุณารออีก ' + minsLeft + ' นาที' };
    }
  }

  var expectedHash = String(row[idx.pin_hash]);
  var salt = String(row[idx.pin_salt]);
  var inputHash = hashPin(pinStr, salt);

  if (inputHash !== expectedHash) {
    var attempts = Number(row[idx.failed_attempts] || 0) + 1;
    sheet.getRange(foundRowIndex, idx.failed_attempts + 1).setValue(attempts);
    if (attempts >= 5) {
      var lockUntilIso = new Date(Date.now() + 5 * 60 * 1000).toISOString();
      sheet.getRange(foundRowIndex, idx.locked_until + 1).setValue(lockUntilIso);
      return { ok: false, error: 'กรอก PIN ผิด 5 ครั้ง บัญชีถูกล็อกชั่วคราว 5 นาที' };
    }
    return { ok: false, error: 'รหัส PIN ไม่ถูกต้อง (เหลือโอกาสอีก ' + (5 - attempts) + ' ครั้ง)' };
  }

  // รีเซ็ตจำนวนครั้งที่ผิด
  sheet.getRange(foundRowIndex, idx.failed_attempts + 1).setValue(0);
  sheet.getRange(foundRowIndex, idx.locked_until + 1).setValue('');

  // ออก Session Token (อายุ 7 วัน)
  var token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 12);
  var now = new Date();
  var expires = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  var sessSheet = ss.getSheetByName('Sessions');
  sessSheet.appendRow([token, row[idx.user_id], row[idx.role], now.toISOString(), expires.toISOString()]);

  appendAuditLog(row[idx.user_id], 'LOGIN', 'AUTH', 'เข้าสู่ระบบสำเร็จ');

  return {
    ok: true,
    data: {
      token: token,
      expiresAt: expires.toISOString(),
      user: {
        user_id: row[idx.user_id],
        prefix: row[idx.prefix],
        full_name: row[idx.full_name],
        position: row[idx.position],
        role: row[idx.role],
        assigned_class_ids: safeJsonParse(row[idx.assigned_class_ids], []),
      },
    },
  };
}

function verifySession(token) {
  if (!token) return null;
  var ss = getMasterSpreadsheet();
  var sessSheet = ss.getSheetByName('Sessions');
  var rows = sessSheet.getDataRange().getValues();
  if (rows.length <= 1) return null;

  var idx = indexMap(rows[0]);
  var nowMs = Date.now();
  var matchedUserId = null;

  for (var i = rows.length - 1; i >= 1; i--) {
    if (String(rows[i][idx.token]) === String(token)) {
      var expMs = new Date(rows[i][idx.expires_at]).getTime();
      if (!isNaN(expMs) && expMs > nowMs) {
        matchedUserId = rows[i][idx.user_id];
      }
      break;
    }
  }

  if (!matchedUserId) return null;

  var users = readTableSheet(ss.getSheetByName('Users_Teachers'));
  for (var j = 0; j < users.length; j++) {
    if (String(users[j].user_id) === String(matchedUserId)) {
      var u = users[j];
      return {
        user_id: u.user_id,
        prefix: u.prefix,
        full_name: u.full_name,
        position: u.position,
        role: u.role,
        assigned_class_ids: safeJsonParse(u.assigned_class_ids, []),
      };
    }
  }
  return null;
}

function logoutSession(token) {
  var ss = getMasterSpreadsheet();
  var sessSheet = ss.getSheetByName('Sessions');
  var rows = sessSheet.getDataRange().getValues();
  for (var i = rows.length - 1; i >= 1; i--) {
    if (String(rows[i][0]) === String(token)) {
      sessSheet.deleteRow(i + 1);
      break;
    }
  }
  return { ok: true };
}

function changeMyPin(user, oldPin, newPin) {
  if (!/^\d{4,6}$/.test(String(newPin || ''))) {
    return { ok: false, error: 'รหัส PIN ใหม่ต้องเป็นตัวเลข 4–6 หลัก' };
  }
  var ss = getMasterSpreadsheet();
  var sheet = ss.getSheetByName('Users_Teachers');
  var rows = sheet.getDataRange().getValues();
  var idx = indexMap(rows[0]);

  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][idx.user_id]) === String(user.user_id)) {
      var currentHash = hashPin(String(oldPin || ''), String(rows[i][idx.pin_salt]));
      if (currentHash !== String(rows[i][idx.pin_hash])) {
        return { ok: false, error: 'รหัส PIN เดิมไม่ถูกต้อง' };
      }
      var newSalt = Utilities.getUuid().slice(0, 12);
      var newHash = hashPin(String(newPin), newSalt);
      sheet.getRange(i + 1, idx.pin_hash + 1).setValue(newHash);
      sheet.getRange(i + 1, idx.pin_salt + 1).setValue(newSalt);
      appendAuditLog(user.user_id, 'CHANGE_PIN', 'AUTH', 'เปลี่ยนรหัส PIN ด้วยตนเอง');
      return { ok: true, message: 'เปลี่ยนรหัส PIN สำเร็จ' };
    }
  }
  return { ok: false, error: 'ไม่พบบัญชีผู้ใช้' };
}

// --- Helper Functions ---
function indexMap(headers) {
  var map = {};
  for (var i = 0; i < headers.length; i++) {
    map[String(headers[i]).trim()] = i;
  }
  return map;
}

function readTableSheet(sheet) {
  if (!sheet || sheet.getLastRow() <= 1) return [];
  var values = sheet.getDataRange().getValues();
  var headers = values[0];
  var result = [];
  for (var i = 1; i < values.length; i++) {
    var obj = {};
    for (var j = 0; j < headers.length; j++) {
      obj[String(headers[j]).trim()] = values[i][j];
    }
    result.push(obj);
  }
  return result;
}

function readKeyValueSheet(sheet) {
  var rows = readTableSheet(sheet);
  var obj = {};
  for (var i = 0; i < rows.length; i++) {
    obj[rows[i].key] = rows[i].value;
  }
  return obj;
}

function safeJsonParse(str, fallback) {
  try {
    if (Array.isArray(str)) return str;
    return JSON.parse(str);
  } catch (e) {
    return fallback;
  }
}
