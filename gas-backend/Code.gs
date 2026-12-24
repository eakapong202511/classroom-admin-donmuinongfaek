/**
 * Code.gs — API Router หลักสำหรับระบบธุรการชั้นเรียน โรงเรียนบ้านดอนมุยหนองแฝก
 * Deploy เป็น Web App: Execute as "Me", Who has access "Anyone"
 * ความปลอดภัย: ตรวจสอบ GAS_API_SECRET จาก Netlify Function Proxy + Session Token ทุกคำขอ
 */

function doGet() {
  return jsonResponse({
    ok: true,
    service: 'Classroom Admin API — Ban Don Mui Nong Faek School',
    phase: 1,
    timestamp: new Date().toISOString(),
  });
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse({ ok: false, error: 'Empty request body' });
    }

    var body = JSON.parse(e.postData.contents);
    var props = PropertiesService.getScriptProperties();
    var expectedSecret = props.getProperty('GAS_API_SECRET');

    // 1. ตรวจสอบ API Secret จาก Netlify Proxy
    if (expectedSecret && body.apiSecret !== expectedSecret) {
      return jsonResponse({ ok: false, error: 'Unauthorized proxy secret', code: 'INVALID_SECRET' });
    }

    var action = body.action;
    var payload = body.payload || {};
    var token = body.token || '';

    // 2. Public Actions (ไม่ต้องมี Session Token)
    if (action === 'getBootstrap') {
      return jsonResponse({ ok: true, data: getPublicBootstrap() });
    }
    if (action === 'loginWithPin') {
      return jsonResponse(loginWithPin(payload.userId, payload.pin));
    }

    // 3. Protected Actions (ต้องตรวจสอบ Session Token)
    var sessionUser = verifySession(token);
    if (!sessionUser) {
      return jsonResponse({ ok: false, error: 'กรุณาเข้าสู่ระบบใหม่อีกครั้ง (Session หมดอายุ)', code: 'UNAUTHORIZED' });
    }

    // Route คำสั่งตาม action
    switch (action) {
      case 'getMe':
        return jsonResponse({ ok: true, data: sessionUser });

      case 'logout':
        return jsonResponse(logoutSession(token));

      case 'changeMyPin':
        return jsonResponse(changeMyPin(sessionUser, payload.oldPin, payload.newPin));

      case 'getAdminOverview':
        requireRole(sessionUser, ['ADMIN', 'EXECUTIVE']);
        return jsonResponse({ ok: true, data: getAdminOverviewData() });

      case 'updateSchoolInfo':
        requireRole(sessionUser, ['ADMIN', 'EXECUTIVE']);
        return jsonResponse(updateSchoolInfo(sessionUser, payload));

      case 'uploadSchoolLogo':
        requireRole(sessionUser, ['ADMIN', 'EXECUTIVE']);
        return jsonResponse(uploadSchoolLogo(sessionUser, payload));

      case 'saveClassroom':
        requireRole(sessionUser, ['ADMIN']);
        return jsonResponse(saveClassroom(sessionUser, payload));

      case 'deleteClassroom':
        requireRole(sessionUser, ['ADMIN']);
        return jsonResponse(deleteClassroom(sessionUser, payload.classId));

      case 'saveTeacher':
        requireRole(sessionUser, ['ADMIN']);
        return jsonResponse(saveTeacher(sessionUser, payload));

      case 'resetTeacherPin':
        requireRole(sessionUser, ['ADMIN']);
        return jsonResponse(resetTeacherPin(sessionUser, payload.userId, payload.newPin));

      case 'deleteTeacher':
        requireRole(sessionUser, ['ADMIN']);
        return jsonResponse(deleteTeacher(sessionUser, payload.userId));

      case 'setActiveAcademicYear':
        requireRole(sessionUser, ['ADMIN']);
        return jsonResponse(setActiveAcademicYear(sessionUser, payload.yearId, payload.activeTerm));

      case 'createAcademicYear':
        requireRole(sessionUser, ['ADMIN']);
        return jsonResponse(createAcademicYear(sessionUser, payload.yearId));

      // --- Phase 2: Students & Attendance ---
      case 'getStudents':
        return jsonResponse(getStudents(sessionUser, payload.yearId, payload.classId));

      case 'saveStudent':
        return jsonResponse(saveStudent(sessionUser, payload.yearId, payload.student));

      case 'importStudentsBatch':
        return jsonResponse(importStudentsBatch(sessionUser, payload.yearId, payload.students));

      case 'updateStudentStatus':
        return jsonResponse(
          updateStudentStatus(sessionUser, payload.yearId, payload.studentId, payload.status, payload.newClassId)
        );

      case 'getAttendanceByDate':
        return jsonResponse(getAttendanceByDate(sessionUser, payload.yearId, payload.date, payload.classId));

      case 'saveAttendanceBatch':
        return jsonResponse(saveAttendanceBatch(sessionUser, payload.yearId, payload));

      case 'getAttendanceMonthlySummary':
        return jsonResponse(
          getAttendanceMonthlySummary(
            sessionUser,
            payload.yearId,
            payload.term,
            payload.month,
            payload.classId,
            payload.scope
          )
        );

      case 'getDashboardSummary':
        return jsonResponse(
          getDashboardSummary(sessionUser, payload.yearId, payload.term, payload.date, payload.classId)
        );

      // --- Phase 3: Student Care (Home Visit, Screening, SDQ, Scholarships) ---
      case 'getCareOverview':
        return jsonResponse(getCareOverview(sessionUser, payload.yearId, payload.term, payload.classId));

      case 'saveHomeVisit':
        return jsonResponse(saveHomeVisit(sessionUser, payload.yearId, payload.visit));

      case 'approveHomeVisit':
        return jsonResponse(approveHomeVisit(sessionUser, payload.yearId, payload.visitId));

      case 'saveScreeningSdq':
        return jsonResponse(saveScreeningSdq(sessionUser, payload.yearId, payload.record));

      case 'saveScholarship':
        return jsonResponse(saveScholarship(sessionUser, payload.yearId, payload.item));

      case 'deleteScholarship':
        return jsonResponse(deleteScholarship(sessionUser, payload.yearId, payload.itemId));

      // --- Phase 4: Health, Nutrition, Behavior, Homeroom & Student 360 ---
      case 'getHealthOverview':
        return jsonResponse(getHealthOverview(sessionUser, payload.yearId, payload.term, payload.classId));

      case 'saveGrowthBatch':
        return jsonResponse(saveGrowthBatch(sessionUser, payload.yearId, payload));

      case 'saveLunchMilk':
        return jsonResponse(saveLunchMilk(sessionUser, payload.yearId, payload));

      case 'getBehaviorLogs':
        return jsonResponse(getBehaviorLogs(sessionUser, payload.yearId, payload.term, payload.classId));

      case 'saveBehaviorLog':
        return jsonResponse(saveBehaviorLog(sessionUser, payload.yearId, payload.entry));

      case 'deleteBehaviorLog':
        return jsonResponse(deleteBehaviorLog(sessionUser, payload.yearId, payload.entryId));

      case 'getStudent360Profile':
        return jsonResponse(getStudent360Profile(sessionUser, payload.yearId, payload.term, payload.studentId));

      // --- Phase 5: Academic Year Rollover ---
      case 'previewRollover':
        return jsonResponse(previewRollover(sessionUser, payload.fromYearId, payload.toYearId));

      case 'executeRollover':
        return jsonResponse(executeRollover(sessionUser, payload.fromYearId, payload.toYearId));

      default:
        return jsonResponse({ ok: false, error: 'Unknown action: ' + action, code: 'UNKNOWN_ACTION' });
    }
  } catch (err) {
    return jsonResponse({
      ok: false,
      error: err && err.message ? err.message : String(err),
      code: 'SERVER_ERROR',
    });
  }
}

function requireRole(user, allowedRoles) {
  if (!user || allowedRoles.indexOf(user.role) === -1) {
    throw new Error('คุณไม่มีสิทธิ์ดำเนินการในส่วนนี้');
  }
}

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function getMasterSpreadsheet() {
  var id = PropertiesService.getScriptProperties().getProperty('MASTER_SPREADSHEET_ID');
  if (!id) {
    throw new Error('ยังไม่ได้รัน setupInitialDatabase() เพื่อสร้างฐานข้อมูลเริ่มต้น');
  }
  return SpreadsheetApp.openById(id);
}

function appendAuditLog(userId, action, targetModule, detail) {
  try {
    var ss = getMasterSpreadsheet();
    var sheet = ss.getSheetByName('Audit_Logs');
    if (!sheet) return;
    sheet.appendRow([
      'LOG_' + Utilities.getUuid().slice(0, 8),
      new Date().toISOString(),
      userId || 'SYSTEM',
      action,
      targetModule,
      typeof detail === 'string' ? detail : JSON.stringify(detail),
    ]);
  } catch (e) {
    // ไม่ให้การบันทึก Log ทำให้คำสั่งหลักพัง
  }
}
