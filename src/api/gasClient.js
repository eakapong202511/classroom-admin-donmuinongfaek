/**
 * gasClient.js — ตัวกลางเรียก API ไปยัง Netlify Function (/api/gas)
 * หากยังไม่ได้เชื่อมต่อ Backend จริง (เช่น รันทดสอบบนเครื่อง local) จะสลับเข้า Demo Mode อัตโนมัติ
 */

import { INITIAL_MOCK_DB } from './mockData';

const MOCK_STORAGE_KEY = 'dmnf_phase1_mock_db_v1';
const SESSION_KEY = 'dmnf_session_token';

function loadMockDb() {
  try {
    const raw = localStorage.getItem(MOCK_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  const cloned = JSON.parse(JSON.stringify(INITIAL_MOCK_DB));
  localStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify(cloned));
  return cloned;
}

function saveMockDb(db) {
  localStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify(db));
}

export function getSavedToken() {
  return localStorage.getItem(SESSION_KEY) || '';
}

export function saveToken(token) {
  if (token) localStorage.setItem(SESSION_KEY, token);
  else localStorage.removeItem(SESSION_KEY);
}

let forceDemoMode = false;

export function isDemoMode() {
  return forceDemoMode;
}

export async function callGasApi(action, payload = {}) {
  const token = getSavedToken();

  if (!forceDemoMode) {
    try {
      const res = await fetch('/api/gas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, payload, token }),
      });

      if (res.ok) {
        const json = await res.json();
        if (json && json.code !== 'GAS_NOT_CONFIGURED') {
          return json;
        }
      }
      // 404 (vite dev without netlify dev) หรือ GAS_NOT_CONFIGURED -> สลับเข้า Demo Mode
      forceDemoMode = true;
    } catch {
      forceDemoMode = true;
    }
  }

  // จำลองเวลาตอบสนองเล็กน้อยให้เหมือนระบบจริง
  await new Promise((r) => setTimeout(r, 150));
  return handleMockAction(action, payload, token);
}

function stripPins(teachers) {
  return teachers.map(({ pin, ...safe }) => safe);
}

function handleMockAction(action, payload, token) {
  const db = loadMockDb();

  if (action === 'getBootstrap') {
    return {
      ok: true,
      demo: true,
      data: {
        schoolInfo: db.schoolInfo,
        academicYears: db.academicYears,
        classrooms: db.classrooms.filter((c) => c.is_active).sort((a, b) => a.level_order - b.level_order),
        teachers: stripPins(db.teachers.filter((t) => t.is_active)),
      },
    };
  }

  if (action === 'loginWithPin') {
    const user = db.teachers.find((t) => t.user_id === payload.userId);
    if (!user) return { ok: false, error: 'ไม่พบบัญชีผู้ใช้งานนี้ในระบบ' };
    if (String(user.pin) !== String(payload.pin)) {
      return { ok: false, error: 'รหัส PIN ไม่ถูกต้อง (โหมดทดสอบใช้ 123456)' };
    }
    const mockToken = 'MOCK_TOKEN::' + user.user_id;
    const { pin, ...safeUser } = user;
    return {
      ok: true,
      demo: true,
      data: { token: mockToken, user: safeUser },
    };
  }

  if (action === 'getMe') {
    if (!token || !token.startsWith('MOCK_TOKEN::')) {
      return { ok: false, code: 'UNAUTHORIZED', error: 'ยังไม่ได้เข้าสู่ระบบ' };
    }
    const uid = token.replace('MOCK_TOKEN::', '');
    const user = db.teachers.find((t) => t.user_id === uid);
    if (!user) return { ok: false, code: 'UNAUTHORIZED', error: 'ไม่พบเซสชัน' };
    const { pin, ...safeUser } = user;
    return { ok: true, demo: true, data: safeUser };
  }

  if (action === 'logout') {
    return { ok: true, demo: true };
  }

  if (action === 'changeMyPin') {
    const uid = token.replace('MOCK_TOKEN::', '');
    const user = db.teachers.find((t) => t.user_id === uid);
    if (!user) return { ok: false, error: 'ไม่พบผู้ใช้' };
    if (String(user.pin) !== String(payload.oldPin)) {
      return { ok: false, error: 'รหัส PIN เดิมไม่ถูกต้อง' };
    }
    user.pin = String(payload.newPin);
    saveMockDb(db);
    return { ok: true, demo: true, message: 'เปลี่ยนรหัส PIN สำเร็จ' };
  }

  if (action === 'getAdminOverview') {
    return {
      ok: true,
      demo: true,
      data: {
        schoolInfo: db.schoolInfo,
        academicYears: db.academicYears,
        classrooms: [...db.classrooms].sort((a, b) => a.level_order - b.level_order),
        teachers: stripPins(db.teachers),
      },
    };
  }

  if (action === 'updateSchoolInfo') {
    db.schoolInfo = { ...db.schoolInfo, ...payload };
    saveMockDb(db);
    return { ok: true, demo: true, data: db.schoolInfo };
  }

  if (action === 'uploadSchoolLogo') {
    db.schoolInfo = {
      ...db.schoolInfo,
      logo_data_url: payload.base64 || '',
      logo_url: '',
      logo_drive_id: '',
    };
    saveMockDb(db);
    return { ok: true, demo: true, data: { thumbnailUrl: payload.base64 || '' } };
  }

  if (action === 'saveClassroom') {
    const idx = db.classrooms.findIndex((c) => c.class_id === payload.class_id);
    if (idx >= 0) {
      db.classrooms[idx] = { ...db.classrooms[idx], ...payload };
    } else {
      const newId = 'CLS_' + Math.random().toString(36).slice(2, 7).toUpperCase();
      db.classrooms.push({
        class_id: newId,
        level_order: Number(payload.level_order || db.classrooms.length + 1),
        grade_name: payload.grade_name,
        room_name: payload.room_name || '1',
        next_class_id: payload.next_class_id || 'GRADUATED',
        is_active: true,
      });
    }
    saveMockDb(db);
    return { ok: true, demo: true };
  }

  if (action === 'deleteClassroom') {
    db.classrooms = db.classrooms.filter((c) => c.class_id !== payload.classId);
    saveMockDb(db);
    return { ok: true, demo: true };
  }

  if (action === 'saveTeacher') {
    const idx = db.teachers.findIndex((t) => t.user_id === payload.user_id);
    if (idx >= 0) {
      db.teachers[idx] = { ...db.teachers[idx], ...payload };
    } else {
      const newId = 'USR_' + Math.random().toString(36).slice(2, 7).toUpperCase();
      db.teachers.push({
        user_id: newId,
        prefix: payload.prefix || 'นาย',
        full_name: payload.full_name,
        position: payload.position || 'ครู',
        role: payload.role || 'TEACHER',
        assigned_class_ids: payload.assigned_class_ids || [],
        is_active: payload.is_active !== false,
        pin: payload.pin || '1234',
      });
    }
    saveMockDb(db);
    return { ok: true, demo: true };
  }

  if (action === 'resetTeacherPin') {
    const t = db.teachers.find((u) => u.user_id === payload.userId);
    if (!t) return { ok: false, error: 'ไม่พบบัญชีครู' };
    t.pin = String(payload.newPin);
    saveMockDb(db);
    return { ok: true, demo: true };
  }

  if (action === 'deleteTeacher') {
    db.teachers = db.teachers.filter((u) => u.user_id !== payload.userId);
    saveMockDb(db);
    return { ok: true, demo: true };
  }

  if (action === 'setActiveAcademicYear') {
    db.academicYears = db.academicYears.map((y) => ({
      ...y,
      is_current: y.year_id === payload.yearId,
      active_term: y.year_id === payload.yearId ? Number(payload.activeTerm || y.active_term) : y.active_term,
    }));
    saveMockDb(db);
    return { ok: true, demo: true };
  }

  if (action === 'createAcademicYear') {
    if (db.academicYears.some((y) => y.year_id === payload.yearId)) {
      return { ok: false, error: `มีปีการศึกษา ${payload.yearId} อยู่ในระบบแล้ว` };
    }
    db.academicYears.unshift({
      year_id: String(payload.yearId),
      active_term: 1,
      is_current: false,
      spreadsheet_id: 'MOCK_SHEET_' + payload.yearId,
      drive_folder_id: 'MOCK_DRIVE_' + payload.yearId,
      status: 'ACTIVE',
    });
    saveMockDb(db);
    return { ok: true, demo: true };
  }

  // --- Phase 2 Mock Handlers: Students & Attendance ---
  if (!db.studentsByYear) db.studentsByYear = INITIAL_MOCK_DB.studentsByYear;
  if (!db.attendanceByYear) db.attendanceByYear = { '2569': [] };
  const yearId = String(payload.yearId || '2569');
  if (!db.studentsByYear[yearId]) db.studentsByYear[yearId] = [];
  if (!db.attendanceByYear[yearId]) db.attendanceByYear[yearId] = [];

  const uid = token.replace('MOCK_TOKEN::', '');
  const currentUser = db.teachers.find((u) => u.user_id === uid);

  if (action === 'getStudents') {
    let list = [...db.studentsByYear[yearId]];
    if (currentUser?.role === 'TEACHER') {
      list = list.filter((s) => (currentUser.assigned_class_ids || []).includes(s.class_id));
    }
    if (payload.classId && payload.classId !== 'ALL') {
      list = list.filter((s) => s.class_id === payload.classId);
    }
    list.sort((a, b) => (a.class_id || '').localeCompare(b.class_id || '') || Number(a.student_no) - Number(b.student_no));
    return { ok: true, demo: true, data: list };
  }

  if (action === 'saveStudent') {
    const s = payload.student || {};
    const list = db.studentsByYear[yearId];
    const sid = s.student_id || 'STD_' + Math.random().toString(36).slice(2, 8).toUpperCase();
    const record = { ...s, student_id: sid, photo_data_url: s.photo_base64 || s.photo_data_url || '' };
    delete record.photo_base64;
    const idx = list.findIndex((x) => x.student_id === sid);
    if (idx >= 0) list[idx] = { ...list[idx], ...record };
    else list.push(record);
    saveMockDb(db);
    return { ok: true, demo: true, data: record };
  }

  if (action === 'importStudentsBatch') {
    const incoming = payload.students || [];
    if (Array.isArray(payload.allHeaders) && payload.allHeaders.length > 0) {
      db.dmcHeaders = payload.allHeaders;
    }
    const replaceAll = payload.replaceAll === true;
    const list = replaceAll ? [] : db.studentsByYear[yearId];
    let inserted = 0;
    let updated = 0;
    incoming.forEach((item) => {
      if (currentUser?.role === 'TEACHER' && !(currentUser.assigned_class_ids || []).includes(item.class_id)) return;
      const fnKey = `${(item.first_name || '').trim()}|${(item.last_name || '').trim()}`;
      const idx = list.findIndex(
        (x) =>
          (item.citizen_id && x.citizen_id === item.citizen_id) ||
          (item.student_code && x.student_code === item.student_code) ||
          (fnKey !== '|' && `${(x.first_name || '').trim()}|${(x.last_name || '').trim()}` === fnKey)
      );
      if (idx >= 0) {
        list[idx] = { ...list[idx], ...item, student_id: list[idx].student_id };
        updated++;
      } else {
        list.push({ ...item, student_id: 'STD_' + Math.random().toString(36).slice(2, 8).toUpperCase() });
        inserted++;
      }
    });
    if (replaceAll) db.studentsByYear[yearId] = list;
    saveMockDb(db);
    return { ok: true, demo: true, data: { inserted, updated, total: inserted + updated } };
  }

  if (action === 'updateStudentStatus') {
    const list = db.studentsByYear[yearId];
    const target = list.find((x) => x.student_id === payload.studentId);
    if (!target) return { ok: false, error: 'ไม่พบนักเรียน' };
    if (payload.status) target.status = payload.status;
    if (payload.newClassId) target.class_id = payload.newClassId;
    saveMockDb(db);
    return { ok: true, demo: true };
  }

  if (action === 'getAttendanceByDate') {
    const att = db.attendanceByYear[yearId].filter(
      (r) => r.date === payload.date && (!payload.classId || payload.classId === 'ALL' || r.class_id === payload.classId)
    );
    return { ok: true, demo: true, data: att };
  }

  if (action === 'saveAttendanceBatch') {
    const { date, term, class_id, records = [] } = payload;
    db.attendanceByYear[yearId] = db.attendanceByYear[yearId].filter(
      (r) => !(r.date === date && r.class_id === class_id)
    );
    records.forEach((rec) => {
      db.attendanceByYear[yearId].push({
        record_id: `ATT_${date}_${rec.student_id}`,
        date,
        term,
        class_id,
        student_id: rec.student_id,
        status: rec.status,
        note: rec.note || '',
      });
    });
    saveMockDb(db);
    return { ok: true, demo: true, data: { savedCount: records.length } };
  }

  if (action === 'getAttendanceMonthlySummary') {
    const mode = payload.scope || 'month';
    let students = db.studentsByYear[yearId].filter((s) => s.status === 'STUDYING');
    if (currentUser?.role === 'TEACHER') {
      students = students.filter((s) => (currentUser.assigned_class_ids || []).includes(s.class_id));
    }
    if (payload.classId && payload.classId !== 'ALL') {
      students = students.filter((s) => s.class_id === payload.classId);
    }
    const att = db.attendanceByYear[yearId].filter((r) => {
      if (payload.classId && payload.classId !== 'ALL' && r.class_id !== payload.classId) return false;
      if (mode === 'month' && payload.month && !r.date.startsWith(payload.month)) return false;
      if (mode === 'term' && payload.term && String(r.term) !== String(payload.term)) return false;
      return true;
    });
    const dateSet = new Set(att.map((r) => r.date));
    const dates = Array.from(dateSet).sort();
    const byStudent = {};
    att.forEach((r) => {
      if (!byStudent[r.student_id]) byStudent[r.student_id] = { daily: {}, t1Present: 0, t1Total: 0, t2Present: 0, t2Total: 0 };
      byStudent[r.student_id].daily[r.date] = r.status;
      const isP = r.status === 'PRESENT' || r.status === 'LATE';
      if (String(r.term) === '2') {
        byStudent[r.student_id].t2Total++;
        if (isP) byStudent[r.student_id].t2Present++;
      } else {
        byStudent[r.student_id].t1Total++;
        if (isP) byStudent[r.student_id].t1Present++;
      }
    });
    const summary = students.map((s) => {
      const rec = byStudent[s.student_id] || { daily: {}, t1Present: 0, t1Total: 0, t2Present: 0, t2Total: 0 };
      const daily = rec.daily;
      let present = 0, absent = 0, sick = 0, leave = 0, late = 0;
      dates.forEach((d) => {
        if (daily[d] === 'PRESENT') present++;
        else if (daily[d] === 'ABSENT') absent++;
        else if (daily[d] === 'SICK') sick++;
        else if (daily[d] === 'LEAVE') leave++;
        else if (daily[d] === 'LATE') late++;
      });
      const total = present + absent + sick + leave + late;
      const percent = total > 0 ? Math.round(((present + late) / total) * 1000) / 10 : 100;
      return {
        student_id: s.student_id,
        student_no: s.student_no,
        student_code: s.student_code,
        full_name: `${s.prefix || ''}${s.first_name} ${s.last_name}`,
        class_id: s.class_id,
        daily,
        present,
        absent,
        sick,
        leave,
        late,
        total,
        percent,
        t1Present: rec.t1Present,
        t1Total: rec.t1Total,
        t2Present: rec.t2Present,
        t2Total: rec.t2Total,
      };
    });
    return { ok: true, demo: true, data: { dates, summary } };
  }

  if (action === 'getDashboardSummary') {
    const alertDays = Number(db.schoolInfo.absence_alert_days || 3);
    const students = db.studentsByYear[yearId].filter((s) => s.status === 'STUDYING');
    const allAtt = db.attendanceByYear[yearId];
    const todayAtt = allAtt.filter((r) => r.date === payload.date);

    const classStats = db.classrooms.map((c) => {
      const clsStudents = students.filter((s) => s.class_id === c.class_id);
      const clsToday = todayAtt.filter((r) => r.class_id === c.class_id);
      let present = 0, absent = 0, sick = 0, leave = 0, late = 0;
      clsToday.forEach((r) => {
        if (r.status === 'PRESENT') present++;
        else if (r.status === 'ABSENT') absent++;
        else if (r.status === 'SICK') sick++;
        else if (r.status === 'LEAVE') leave++;
        else if (r.status === 'LATE') late++;
      });
      return {
        class_id: c.class_id,
        label: `${c.grade_name}/${c.room_name}`,
        total_students: clsStudents.length,
        checked: clsToday.length > 0,
        present,
        absent,
        sick,
        leave,
        late,
      };
    });

    const consecutiveAlerts = [];
    const attByStudent = {};
    allAtt.forEach((r) => {
      if (!attByStudent[r.student_id]) attByStudent[r.student_id] = [];
      attByStudent[r.student_id].push(r);
    });
    students.forEach((s) => {
      if (currentUser?.role === 'TEACHER' && !(currentUser.assigned_class_ids || []).includes(s.class_id)) return;
      if (payload.classId && payload.classId !== 'ALL' && s.class_id !== payload.classId) return;
      const list = (attByStudent[s.student_id] || []).sort((a, b) => b.date.localeCompare(a.date));
      let streak = 0;
      for (const r of list) {
        if (r.status === 'ABSENT') streak++;
        else break;
      }
      if (streak >= alertDays) {
        consecutiveAlerts.push({
          student_id: s.student_id,
          full_name: `${s.prefix || ''}${s.first_name} ${s.last_name}`,
          class_id: s.class_id,
          streak_days: streak,
        });
      }
    });

    return { ok: true, demo: true, data: { date: payload.date, alertDays, classStats, consecutiveAlerts } };
  }

  // --- Phase 3 Mock Handlers: Student Care ---
  if (!db.careByYear) db.careByYear = {};
  if (!db.careByYear[yearId]) {
    db.careByYear[yearId] = { homeVisits: [], screenings: [], scholarships: [] };
  }
  const careDb = db.careByYear[yearId];

  const filterCareScope = (arr, checkTerm) =>
    arr.filter((r) => {
      if (currentUser?.role === 'TEACHER' && !(currentUser.assigned_class_ids || []).includes(r.class_id)) return false;
      if (payload.classId && payload.classId !== 'ALL' && r.class_id !== payload.classId) return false;
      if (checkTerm && payload.term && String(r.term) !== String(payload.term)) return false;
      return true;
    });

  if (action === 'getCareOverview') {
    return {
      ok: true,
      demo: true,
      data: {
        homeVisits: filterCareScope(careDb.homeVisits, true),
        screenings: filterCareScope(careDb.screenings, true),
        scholarships: filterCareScope(careDb.scholarships, false),
      },
    };
  }

  if (action === 'saveHomeVisit') {
    const v = payload.visit || {};
    const visitId = v.visit_id || 'VIS_' + Math.random().toString(36).slice(2, 8).toUpperCase();
    const existingPhotos = Array.isArray(v.photo_data_urls) ? [...v.photo_data_urls] : [];
    const newPhotos = Array.isArray(v.photo_base64_list) ? v.photo_base64_list : [];
    const record = {
      ...v,
      visit_id: visitId,
      photo_data_urls: [...existingPhotos, ...newPhotos],
      visited_by: currentUser?.user_id || '',
    };
    delete record.photo_base64_list;

    const idx = careDb.homeVisits.findIndex(
      (x) => x.visit_id === visitId || (x.student_id === record.student_id && String(x.term) === String(record.term))
    );
    if (idx >= 0) careDb.homeVisits[idx] = { ...careDb.homeVisits[idx], ...record };
    else careDb.homeVisits.push(record);
    saveMockDb(db);
    return { ok: true, demo: true, data: record };
  }

  if (action === 'approveHomeVisit') {
    const target = careDb.homeVisits.find((x) => x.visit_id === payload.visitId);
    if (!target) return { ok: false, error: 'ไม่พบข้อมูลเยี่ยมบ้าน' };
    target.approved_by = `${currentUser?.prefix || ''}${currentUser?.full_name || 'ผู้บริหาร'}`;
    saveMockDb(db);
    return { ok: true, demo: true };
  }

  if (action === 'saveScreeningSdq') {
    const r = payload.record || {};
    const screenId = r.screen_id || 'SCR_' + Math.random().toString(36).slice(2, 8).toUpperCase();
    const record = { ...r, screen_id: screenId, updated_at: new Date().toISOString() };
    const idx = careDb.screenings.findIndex(
      (x) => x.screen_id === screenId || (x.student_id === record.student_id && String(x.term) === String(record.term))
    );
    if (idx >= 0) careDb.screenings[idx] = { ...careDb.screenings[idx], ...record };
    else careDb.screenings.push(record);
    saveMockDb(db);
    return { ok: true, demo: true, data: record };
  }

  if (action === 'saveScholarship') {
    const it = payload.item || {};
    const itemId = it.item_id || 'SCH_' + Math.random().toString(36).slice(2, 8).toUpperCase();
    const record = { ...it, item_id: itemId };
    const idx = careDb.scholarships.findIndex((x) => x.item_id === itemId);
    if (idx >= 0) careDb.scholarships[idx] = { ...careDb.scholarships[idx], ...record };
    else careDb.scholarships.push(record);
    saveMockDb(db);
    return { ok: true, demo: true, data: record };
  }

  if (action === 'deleteScholarship') {
    careDb.scholarships = careDb.scholarships.filter((x) => x.item_id !== payload.itemId);
    saveMockDb(db);
    return { ok: true, demo: true };
  }

  // --- Phase 4 Mock Handlers: Health, Behavior & Student 360 ---
  if (!db.healthByYear) db.healthByYear = {};
  if (!db.healthByYear[yearId]) db.healthByYear[yearId] = { growthRecords: [], lunchMilkLogs: [] };
  if (!db.behaviorByYear) db.behaviorByYear = {};
  if (!db.behaviorByYear[yearId]) db.behaviorByYear[yearId] = [];

  const healthDb = db.healthByYear[yearId];
  const behDb = db.behaviorByYear[yearId];

  if (action === 'getHealthOverview') {
    return {
      ok: true,
      demo: true,
      data: {
        growthRecords: filterCareScope(healthDb.growthRecords, true),
        lunchMilkLogs: filterCareScope(healthDb.lunchMilkLogs, true),
      },
    };
  }

  if (action === 'saveGrowthBatch') {
    const { term, round, class_id, records = [] } = payload;
    healthDb.growthRecords = healthDb.growthRecords.filter(
      (r) => !(String(r.term) === String(term) && r.round === round && r.class_id === class_id)
    );
    records.forEach((rec) => {
      if (!rec.weight_kg && !rec.height_cm && !rec.dental_vision_note && !rec.illness_note) return;
      healthDb.growthRecords.push({
        health_id: `HLT_${term}_${rec.student_id}`,
        term,
        round,
        class_id,
        ...rec,
      });
    });
    saveMockDb(db);
    return { ok: true, demo: true };
  }

  if (action === 'saveLunchMilk') {
    const idx = healthDb.lunchMilkLogs.findIndex((x) => x.date === payload.date && x.class_id === payload.class_id);
    const rec = { log_id: `LM_${payload.date}_${payload.class_id}`, ...payload };
    if (idx >= 0) healthDb.lunchMilkLogs[idx] = rec;
    else healthDb.lunchMilkLogs.unshift(rec);
    saveMockDb(db);
    return { ok: true, demo: true };
  }

  if (action === 'getBehaviorLogs') {
    const list = filterCareScope(behDb, true).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    return { ok: true, demo: true, data: list };
  }

  if (action === 'saveBehaviorLog') {
    const ent = payload.entry || {};
    const entryId = ent.entry_id || 'BEH_' + Math.random().toString(36).slice(2, 8).toUpperCase();
    const record = {
      ...ent,
      entry_id: entryId,
      photo_data_urls: [...(ent.photo_data_urls || []), ...(ent.photo_base64_list || [])],
    };
    delete record.photo_base64_list;
    behDb.unshift(record);
    saveMockDb(db);
    return { ok: true, demo: true, data: record };
  }

  if (action === 'deleteBehaviorLog') {
    db.behaviorByYear[yearId] = behDb.filter((x) => x.entry_id !== payload.entryId);
    saveMockDb(db);
    return { ok: true, demo: true };
  }

  if (action === 'getStudent360Profile') {
    const stu = db.studentsByYear[yearId].find((s) => s.student_id === payload.studentId);
    if (!stu) return { ok: false, error: 'ไม่พบนักเรียน' };
    const attRows = db.attendanceByYear[yearId].filter((r) => r.student_id === payload.studentId);
    const att = { present: 0, absent: 0, sick: 0, leave: 0, late: 0, total: attRows.length };
    attRows.forEach((r) => {
      if (r.status === 'PRESENT') att.present++;
      else if (r.status === 'ABSENT') att.absent++;
      else if (r.status === 'SICK') att.sick++;
      else if (r.status === 'LEAVE') att.leave++;
      else if (r.status === 'LATE') att.late++;
    });
    att.percent = att.total > 0 ? Math.round(((att.present + att.late) / att.total) * 1000) / 10 : 100;
    return {
      ok: true,
      demo: true,
      data: {
        student: stu,
        attendance: att,
        homeVisit: careDb.homeVisits.find((v) => v.student_id === payload.studentId) || null,
        screening: careDb.screenings.find((s) => s.student_id === payload.studentId) || null,
        scholarships: careDb.scholarships.filter((s) => s.student_id === payload.studentId),
        healthHistory: healthDb.growthRecords.filter((h) => h.student_id === payload.studentId),
        behaviors: behDb.filter((b) => b.student_id === payload.studentId),
      },
    };
  }

  // --- Phase 5 Mock Handlers: Academic Year Rollover ---
  if (action === 'previewRollover') {
    const fromStus = (db.studentsByYear[String(payload.fromYearId)] || []).filter((s) => s.status === 'STUDYING');
    const summaryMap = {};
    let promotedCount = 0;
    let graduatedCount = 0;
    fromStus.forEach((s) => {
      const cur = db.classrooms.find((c) => c.class_id === s.class_id);
      const nextId = cur?.next_class_id || 'GRADUATED';
      const nextCls = db.classrooms.find((c) => c.class_id === nextId);
      const key = `${s.class_id}->${nextId}`;
      if (!summaryMap[key]) {
        summaryMap[key] = {
          from_label: cur ? `${cur.grade_name}/${cur.room_name}` : s.class_id,
          to_label: nextId === 'GRADUATED' ? 'จบการศึกษา' : nextCls ? `${nextCls.grade_name}/${nextCls.room_name}` : nextId,
          count: 0,
        };
      }
      summaryMap[key].count++;
      if (nextId === 'GRADUATED') graduatedCount++;
      else promotedCount++;
    });
    return {
      ok: true,
      demo: true,
      data: {
        fromYearId: payload.fromYearId,
        toYearId: payload.toYearId,
        totalStudying: fromStus.length,
        promotedCount,
        graduatedCount,
        groups: Object.values(summaryMap),
      },
    };
  }

  if (action === 'executeRollover') {
    const fromY = String(payload.fromYearId);
    const toY = String(payload.toYearId);
    if (!db.academicYears.some((y) => y.year_id === toY)) {
      db.academicYears.unshift({ year_id: toY, active_term: 1, is_current: false, spreadsheet_id: 'MOCK_SHEET_' + toY, drive_folder_id: 'MOCK_DRIVE_' + toY, status: 'ACTIVE' });
    }
    const fromStus = (db.studentsByYear[fromY] || []).filter((s) => s.status === 'STUDYING');
    if (!db.studentsByYear[toY]) db.studentsByYear[toY] = [];
    const counter = {};
    let promoted = 0, graduated = 0;
    fromStus.forEach((s) => {
      const cur = db.classrooms.find((c) => c.class_id === s.class_id);
      const nextId = cur?.next_class_id || 'GRADUATED';
      if (nextId === 'GRADUATED') { graduated++; return; }
      counter[nextId] = (counter[nextId] || 0) + 1;
      db.studentsByYear[toY].push({ ...s, class_id: nextId, student_no: counter[nextId], status: 'STUDYING' });
      promoted++;
    });
    saveMockDb(db);
    return { ok: true, demo: true, data: { promoted, graduated } };
  }

  return { ok: false, error: 'ไม่รองรับคำสั่ง: ' + action };
}
