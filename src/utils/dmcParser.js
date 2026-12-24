/**
 * dmcParser.js — ตัวอ่านและแปลงไฟล์ Excel (.xlsx / .xls / .csv) จากระบบ DMC (สพฐ.)
 * - สแกนหาแถวหัวคอลัมน์จริงอัตโนมัติ (ข้ามแถว "วันและเวลาที่สร้างรายงาน ...")
 * - เก็บครบทุกหัวข้อทุกคอลัมน์ของไฟล์ DMC ลงใน dmc_raw (ไม่ตกหล่นแม้แต่คอลัมน์เดียว!)
 * - แยกคอลัมน์ เลขประจำตัวประชาชน (13 หลัก) กับ เลขประจำตัวนักเรียน อย่างแม่นยำ
 */

import * as XLSX from 'xlsx';

const GRADE_ALIASES = {
  'อ.1': ['อนุบาล 1', 'อ.1', 'อนุบาลปีที่ 1'],
  'อ.2': ['อนุบาล 2', 'อ.2', 'อนุบาลปีที่ 2'],
  'อ.3': ['อนุบาล 3', 'อ.3', 'อนุบาลปีที่ 3'],
  'ป.1': ['ประถมศึกษาปีที่ 1', 'ป.1', 'ประถม 1'],
  'ป.2': ['ประถมศึกษาปีที่ 2', 'ป.2', 'ประถม 2'],
  'ป.3': ['ประถมศึกษาปีที่ 3', 'ป.3', 'ประถม 3'],
  'ป.4': ['ประถมศึกษาปีที่ 4', 'ป.4', 'ประถม 4'],
  'ป.5': ['ประถมศึกษาปีที่ 5', 'ป.5', 'ประถม 5'],
  'ป.6': ['ประถมศึกษาปีที่ 6', 'ป.6', 'ประถม 6'],
  'ม.1': ['มัธยมศึกษาปีที่ 1', 'ม.1', 'มัธยม 1'],
  'ม.2': ['มัธยมศึกษาปีที่ 2', 'ม.2', 'มัธยม 2'],
  'ม.3': ['มัธยมศึกษาปีที่ 3', 'ม.3', 'มัธยม 3'],
};

function normalizeText(v) {
  return String(v ?? '')
    .trim()
    .replace(/\s+/g, ' ');
}

function normalizeHeader(h) {
  return normalizeText(h).replace(/\s+/g, '').toLowerCase();
}

function normalizeGradeKey(gradeStr) {
  const clean = normalizeText(gradeStr).replace(/\s+/g, '');
  for (const [shortKey, aliases] of Object.entries(GRADE_ALIASES)) {
    if (aliases.some((a) => a.replace(/\s+/g, '') === clean)) {
      return shortKey;
    }
  }
  return clean;
}

export function matchClassroomId(gradeRaw, roomRaw, classrooms = []) {
  const targetGrade = normalizeGradeKey(gradeRaw);
  const targetRoom = normalizeText(roomRaw || '1').replace(/^ห้อง\s*/, '') || '1';

  const exact = classrooms.find(
    (c) => normalizeGradeKey(c.grade_name) === targetGrade && normalizeText(c.room_name) === targetRoom
  );
  if (exact) return exact.class_id;

  const gradeOnly = classrooms.find((c) => normalizeGradeKey(c.grade_name) === targetGrade);
  if (gradeOnly) return gradeOnly.class_id;

  return '';
}

function formatExactNumberStr(val) {
  if (val === null || val === undefined || val === '') return '';
  if (typeof val === 'number') {
    return Number.isInteger(val) ? val.toFixed(0) : String(val);
  }
  return normalizeText(val);
}

function formatCitizenId(val) {
  if (val === null || val === undefined || val === '') return '';
  if (typeof val === 'number') return val.toFixed(0);
  return String(val).replace(/[^0-9]/g, '');
}

function parseDmcDate(val) {
  if (!val) return '';
  if (typeof val === 'number' && val > 20000) {
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed) {
      const y = parsed.y > 2400 ? parsed.y - 543 : parsed.y;
      const m = String(parsed.m).padStart(2, '0');
      const d = String(parsed.d).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
  }
  const str = normalizeText(val);
  const match = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (match) {
    const d = match[1].padStart(2, '0');
    const m = match[2].padStart(2, '0');
    let y = parseInt(match[3], 10);
    if (y > 2400) y -= 543;
    return `${y}-${m}-${d}`;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const y = parseInt(str.slice(0, 4), 10);
    return y > 2400 ? `${y - 543}${str.slice(4)}` : str;
  }
  return str;
}

function findColIndex(headers, exactList, containsList = [], excludeIdx = -1) {
  const normHeaders = headers.map(normalizeHeader);
  for (const key of exactList) {
    const target = normalizeHeader(key);
    const idx = normHeaders.findIndex((h, i) => i !== excludeIdx && h === target);
    if (idx !== -1) return idx;
  }
  for (const key of containsList) {
    const target = normalizeHeader(key);
    const idx = normHeaders.findIndex((h, i) => i !== excludeIdx && h.includes(target));
    if (idx !== -1) return idx;
  }
  return -1;
}

function cleanDash(v) {
  const s = normalizeText(v);
  return s === '-' || s === '--' || s === 'ไม่มี' ? '' : s;
}

export async function parseDmcExcelFile(file, classrooms = []) {
  const arrayBuffer = await file.arrayBuffer();
  const workbook = XLSX.read(arrayBuffer, { type: 'array', raw: true });
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: true });

  if (!rows || rows.length === 0) {
    throw new Error('ไฟล์ว่างเปล่า ไม่พบข้อมูลนักเรียน');
  }

  let headerRowIdx = -1;
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const rowNorm = rows[i].map(normalizeHeader);
    const hasName = rowNorm.some((h) => h === 'ชื่อ' || h === 'ชื่อนักเรียน');
    const hasGradeOrId = rowNorm.some(
      (h) => h === 'ชั้น' || h.includes('เลขประจำตัว') || h === 'นามสกุล'
    );
    if (hasName && hasGradeOrId) {
      headerRowIdx = i;
      break;
    }
  }

  if (headerRowIdx === -1) {
    throw new Error('ไม่พบแถวหัวคอลัมน์มาตรฐาน DMC (ต้องมีคอลัมน์ ชื่อ, นามสกุล, ชั้น หรือ เลขประจำตัวนักเรียน)');
  }

  const rawHeaders = rows[headerRowIdx].map((h, i) => normalizeText(h) || `คอลัมน์_${i + 1}`);

  // ตรวจจับคอลัมน์ เลขประจำตัวประชาชน (13 หลัก) กับ เลขประจำตัวนักเรียน (รหัสโรงเรียน) จากทั้งชื่อหัวคอลัมน์และรูปแบบข้อมูลจริง
  // เพราะไฟล์ DMC ของ สพฐ. มักตั้งชื่อหัวคอลัมน์ทั้ง Col C (13 หลัก) และ Col F (รหัส นร.) ว่า "เลขประจำตัวนักเรียน" เหมือนกัน!
  const sampleRows = rows.slice(headerRowIdx + 1, headerRowIdx + 15);
  const countDigits = (colIdx) => {
    let thirteen = 0;
    let shortCode = 0;
    sampleRows.forEach((r) => {
      const s = formatCitizenId(colIdx < r.length ? r[colIdx] : '');
      if (s.length === 13) thirteen++;
      else if (s.length >= 2 && s.length <= 10) shortCode++;
    });
    return { thirteen, shortCode };
  };

  let citizenIdx = findColIndex(rawHeaders, ['เลขประจำตัวประชาชน', 'เลขบัตรประชาชน', 'รหัสประจำตัวประชาชน'], ['ประชาชน', 'บัตรประชาชน']);
  const idCandidates = rawHeaders
    .map((h, i) => ({ i, norm: normalizeHeader(h) }))
    .filter((x) => x.norm.includes('เลขประจำตัว') || x.norm.includes('รหัสนักเรียน'));

  if (citizenIdx === -1) {
    const found13 = idCandidates.find((c) => countDigits(c.i).thirteen >= 1);
    if (found13) citizenIdx = found13.i;
  }

  let studentCodeIdx = -1;
  const nonCitizenCandidates = idCandidates.filter((c) => c.i !== citizenIdx);
  if (nonCitizenCandidates.length > 0) {
    const bestShort = nonCitizenCandidates.find((c) => countDigits(c.i).shortCode >= 1) || nonCitizenCandidates[0];
    studentCodeIdx = bestShort.i;
  } else {
    studentCodeIdx = findColIndex(
      rawHeaders,
      ['เลขประจำตัวนักเรียน', 'รหัสนักเรียน', 'เลขประจำตัว'],
      ['ประจำตัวนักเรียน', 'รหัสนักเรียน'],
      citizenIdx
    );
  }

  // เก็บชื่อหัวคอลัมน์ทุกคอลัมน์ (ตั้งชื่อคอลัมน์ 13 หลักให้ชัดเจนเป็น "เลขประจำตัวประชาชน" ไม่ซ้ำกับรหัสนักเรียน)
  const usedNames = {};
  const allHeaders = rawHeaders.map((h, i) => {
    const label = i === citizenIdx && normalizeHeader(h) === 'เลขประจำตัวนักเรียน' ? 'เลขประจำตัวประชาชน' : h;
    if (!usedNames[label]) {
      usedNames[label] = 1;
      return label;
    }
    usedNames[label]++;
    return `${label} (${usedNames[label]})`;
  });

  const col = {
    citizen_id: citizenIdx,
    student_code: studentCodeIdx,
    grade: findColIndex(rawHeaders, ['ชั้น', 'ระดับชั้น'], ['ระดับชั้น']),
    room: findColIndex(rawHeaders, ['ห้อง', 'ห้องเรียน']),
    gender: findColIndex(rawHeaders, ['เพศ']),
    prefix: findColIndex(rawHeaders, ['คำนำหน้าชื่อ', 'คำนำหน้า'], ['คำนำหน้า']),
    first_name: findColIndex(rawHeaders, ['ชื่อ', 'ชื่อนักเรียน']),
    last_name: findColIndex(rawHeaders, ['นามสกุล', 'ชื่อสกุล']),
    dob: findColIndex(rawHeaders, ['วันเกิด', 'วันเดือนปีเกิด'], ['วันเกิด']),
    age: findColIndex(rawHeaders, ['อายุ(ปี)', 'อายุ'], ['อายุ']),
    weight: findColIndex(rawHeaders, ['น้ำหนัก', 'น้ำหนัก(กก.)'], ['น้ำหนัก']),
    height: findColIndex(rawHeaders, ['ส่วนสูง', 'ส่วนสูง(ซม.)'], ['ส่วนสูง']),
    blood_type: findColIndex(rawHeaders, ['กลุ่มเลือด', 'หมู่เลือด'], ['เลือด']),
    religion: findColIndex(rawHeaders, ['ศาสนา']),
    ethnicity: findColIndex(rawHeaders, ['เชื้อชาติ']),
    nationality: findColIndex(rawHeaders, ['สัญชาติ']),
    house_no: findColIndex(rawHeaders, ['บ้านเลขที่']),
    moo: findColIndex(rawHeaders, ['หมู่', 'หมู่ที่']),
    road: findColIndex(rawHeaders, ['ถนน/ซอย', 'ถนน', 'ซอย']),
    subdistrict: findColIndex(rawHeaders, ['ตำบล', 'ตำบล/แขวง']),
    district: findColIndex(rawHeaders, ['อำเภอ', 'อำเภอ/เขต']),
    province: findColIndex(rawHeaders, ['จังหวัด']),
    parent_prefix: findColIndex(rawHeaders, ['คำนำหน้าชื่อผู้ปกครอง'], ['คำนำหน้าชื่อผู้ปกครอง']),
    parent_first: findColIndex(rawHeaders, ['ชื่อผู้ปกครอง', 'ชื่อบิดา', 'ชื่อมารดา'], ['ชื่อผู้ปกครอง', 'ผู้ปกครอง']),
    parent_last: findColIndex(rawHeaders, ['นามสกุลผู้ปกครอง', 'นามสกุลบิดา', 'นามสกุลมารดา'], ['นามสกุลผู้ปกครอง']),
    parent_phone: findColIndex(rawHeaders, ['เบอร์โทรผู้ปกครอง', 'เบอร์โทรศัพท์', 'โทรศัพท์'], ['เบอร์โทร', 'โทร']),
    family_income: findColIndex(rawHeaders, ['รายได้ครอบครัว', 'รายได้ผู้ปกครอง'], ['รายได้']),
    special_tags: findColIndex(rawHeaders, ['ความด้อยโอกาส', 'ความพิการ', 'สถานะพิเศษ'], ['ด้อยโอกาส', 'พิการ']),
  };

  const getVal = (row, idx) => (idx >= 0 && idx < row.length ? row[idx] : '');

  const students = [];
  const unmatchedGrades = new Set();
  const classCounter = {};

  for (let r = headerRowIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    const firstName = normalizeText(getVal(row, col.first_name));
    const lastName = normalizeText(getVal(row, col.last_name));
    if (!firstName && !lastName) continue;

    // เก็บข้อมูลดิบครบทุกคอลัมน์ตามไฟล์ DMC
    const dmc_raw = {};
    allHeaders.forEach((hName, cIdx) => {
      const val = cIdx < row.length ? row[cIdx] : '';
      if (cIdx === col.citizen_id) {
        dmc_raw[hName] = formatCitizenId(val);
      } else {
        dmc_raw[hName] = formatExactNumberStr(val);
      }
    });

    const gradeRaw = normalizeText(getVal(row, col.grade));
    const roomRaw = normalizeText(getVal(row, col.room)) || '1';
    const classId = matchClassroomId(gradeRaw, roomRaw, classrooms);
    if (!classId && gradeRaw) unmatchedGrades.add(`${gradeRaw}/${roomRaw}`);

    const clsKey = classId || `${gradeRaw}/${roomRaw}`;
    classCounter[clsKey] = (classCounter[clsKey] || 0) + 1;

    const addrParts = [];
    const houseNo = cleanDash(getVal(row, col.house_no));
    const moo = cleanDash(getVal(row, col.moo));
    const road = cleanDash(getVal(row, col.road));
    const subdist = cleanDash(getVal(row, col.subdistrict));
    const dist = cleanDash(getVal(row, col.district));
    const prov = cleanDash(getVal(row, col.province));
    if (houseNo) addrParts.push(`บ้านเลขที่ ${houseNo}`);
    if (moo) addrParts.push(`หมู่ ${moo}`);
    if (road) addrParts.push(road);
    if (subdist) addrParts.push(`ต.${subdist}`);
    if (dist) addrParts.push(`อ.${dist}`);
    if (prov) addrParts.push(`จ.${prov}`);

    const genderRaw = normalizeText(getVal(row, col.gender));
    const prefixRaw = normalizeText(getVal(row, col.prefix));
    const gender =
      genderRaw === 'ช' || genderRaw === 'ชาย' || prefixRaw.includes('ชาย') || prefixRaw === 'นาย'
        ? 'ช'
        : 'ญ';

    const parentName = [
      cleanDash(getVal(row, col.parent_prefix)),
      cleanDash(getVal(row, col.parent_first)),
      cleanDash(getVal(row, col.parent_last)),
    ]
      .filter(Boolean)
      .join(' ');

    students.push({
      student_code: formatExactNumberStr(getVal(row, col.student_code)),
      citizen_id: formatCitizenId(getVal(row, col.citizen_id)),
      class_id: classId,
      grade_label: `${gradeRaw}/${roomRaw}`,
      student_no: classCounter[clsKey],
      prefix: prefixRaw || (gender === 'ช' ? 'เด็กชาย' : 'เด็กหญิง'),
      first_name: firstName,
      last_name: lastName,
      nickname: '',
      gender,
      dob: parseDmcDate(getVal(row, col.dob)),
      age: formatExactNumberStr(getVal(row, col.age)),
      blood_type: cleanDash(getVal(row, col.blood_type)) || '-',
      religion: cleanDash(getVal(row, col.religion)) || 'พุทธ',
      ethnicity: cleanDash(getVal(row, col.ethnicity)) || 'ไทย',
      nationality: cleanDash(getVal(row, col.nationality)) || 'ไทย',
      weight_kg: Number(getVal(row, col.weight)) || '',
      height_cm: Number(getVal(row, col.height)) || '',
      parent_name: parentName,
      parent_phone: cleanDash(getVal(row, col.parent_phone)),
      address: addrParts.join(' '),
      family_income: cleanDash(getVal(row, col.family_income)),
      special_tags: cleanDash(getVal(row, col.special_tags)),
      status: 'STUDYING',
      dmc_raw,
    });
  }

  return {
    sheetName,
    headerRowNumber: headerRowIdx + 1,
    allHeaders,
    detectedColumns: allHeaders.map((header, colIndex) => ({ field: header, header, colIndex })),
    students,
    unmatchedGrades: Array.from(unmatchedGrades),
  };
}
