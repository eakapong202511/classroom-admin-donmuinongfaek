import React, { useEffect, useState, useCallback } from 'react';
import { Printer, FileSpreadsheet, FileText, School } from 'lucide-react';
import { callGasApi } from '../api/gasClient';
import { useApp } from '../context/AppContext';
import { exportRowsToExcel } from '../utils/excelExport';
import { resolveSchoolLogoUrl } from '../utils/schoolLogo';
import { evaluateSdq } from '../utils/sdqScoring';

function parseSdqAnswers(raw) {
  if (!raw) return null;
  if (typeof raw === 'object') return Object.keys(raw).length ? raw : null;
  try {
    const obj = JSON.parse(raw);
    return obj && typeof obj === 'object' && Object.keys(obj).length ? obj : null;
  } catch {
    return null;
  }
}

const REPORT_TYPES = [
  { id: 'students', label: '1. แบบรายงานบัญชีรายชื่อนักเรียนประจำชั้น', short: 'บัญชีรายชื่อนักเรียนประจำชั้น' },
  { id: 'attendance', label: '2. แบบรายงานสรุปเวลาเรียนรายเดือน', short: 'รายงานสรุปเวลาเรียนรายเดือน' },
  { id: 'care', label: '3. แบบรายงานผลการเยี่ยมบ้าน คัดกรอง 5 ด้าน และ SDQ', short: 'รายงานเยี่ยมบ้าน คัดกรอง และ SDQ' },
  { id: 'health', label: '4. แบบรายงานการเจริญเติบโต (น้ำหนัก–ส่วนสูง) และโภชนาการ', short: 'รายงานน้ำหนัก–ส่วนสูง และโภชนาการ' },
  { id: 'behavior', label: '5. แบบรายงานกิจกรรมโฮมรูมและพฤติกรรมนักเรียน', short: 'รายงานโฮมรูมและพฤติกรรม' },
];

const THAI_MONTHS = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
];

function formatThaiMonthYear(ym) {
  const m = String(ym || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return ym || '';
  const yNum = Number(m[1]);
  const beYear = yNum > 2400 ? yNum : yNum + 543;
  const monthName = THAI_MONTHS[Number(m[2]) - 1] || m[2];
  return `${monthName} ${beYear}`;
}

function currentMonthIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export default function ReportsPage() {
  const { schoolInfo, classrooms, currentUser, selectedYearId, selectedTerm, selectedClassId, showToast } = useApp();
  const [reportType, setReportType] = useState('students');
  const [paperOrientation, setPaperOrientation] = useState('portrait'); // 'portrait' | 'landscape'
  const [attScope, setAttScope] = useState('month'); // 'month' | 'term' | 'year'
  const [monthStr, setMonthStr] = useState(currentMonthIso());
  const [loading, setLoading] = useState(true);

  const handleSelectReportType = (nextType) => {
    setReportType(nextType);
    setPaperOrientation(nextType === 'care' ? 'landscape' : 'portrait');
  };

  const [students, setStudents] = useState([]);
  const [attDates, setAttDates] = useState([]);
  const [attSummary, setAttSummary] = useState([]);
  const [careData, setCareData] = useState({ homeVisits: [], screenings: [], scholarships: [] });
  const [healthData, setHealthData] = useState({ growthRecords: [], lunchMilkLogs: [] });
  const [behaviorLogs, setBehaviorLogs] = useState([]);

  const getClassLabel = (cid) => {
    if (!cid || cid === 'ALL') return 'ทุกชั้นเรียน (ทั้งโรงเรียน)';
    const c = classrooms.find((x) => x.class_id === cid);
    return c ? `${c.grade_name}/${c.room_name}` : cid;
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    const [stuRes, attRes, careRes, healthRes, behRes] = await Promise.all([
      callGasApi('getStudents', { yearId: selectedYearId, classId: selectedClassId }),
      callGasApi('getAttendanceMonthlySummary', {
        yearId: selectedYearId,
        term: selectedTerm,
        month: monthStr,
        classId: selectedClassId,
        scope: attScope,
      }),
      callGasApi('getCareOverview', { yearId: selectedYearId, term: selectedTerm, classId: selectedClassId }),
      callGasApi('getHealthOverview', { yearId: selectedYearId, term: selectedTerm, classId: selectedClassId }),
      callGasApi('getBehaviorLogs', { yearId: selectedYearId, term: selectedTerm, classId: selectedClassId }),
    ]);

    setStudents((stuRes.ok ? stuRes.data : []).filter((s) => s.status === 'STUDYING'));
    setAttDates(attRes.ok ? attRes.data?.dates || [] : []);
    setAttSummary(attRes.ok ? attRes.data?.summary || [] : []);
    setCareData(careRes.ok ? careRes.data || { homeVisits: [], screenings: [], scholarships: [] } : { homeVisits: [], screenings: [], scholarships: [] });
    setHealthData(healthRes.ok ? healthRes.data || { growthRecords: [], lunchMilkLogs: [] } : { growthRecords: [], lunchMilkLogs: [] });
    setBehaviorLogs(behRes.ok ? behRes.data || [] : []);
    setLoading(false);
  }, [selectedYearId, selectedTerm, monthStr, selectedClassId, attScope]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleExportExcel = () => {
    let rows = [];
    let sheet = 'รายงาน';
    let file = `report_${reportType}_${selectedYearId}.xlsx`;

    if (reportType === 'students') {
      sheet = 'ทะเบียนนักเรียน';
      rows = students.map((s) => ({
        เลขที่: s.student_no,
        รหัสนักเรียน: s.student_code,
        เลขประจำตัวประชาชน: s.citizen_id,
        ชั้นเรียน: getClassLabel(s.class_id),
        คำนำหน้า: s.prefix,
        ชื่อ: s.first_name,
        นามสกุล: s.last_name,
        เพศ: s.gender,
        วันเกิด: s.dob,
        ผู้ปกครอง: s.parent_name,
        เบอร์โทร: s.parent_phone,
        ที่อยู่: s.address,
      }));
    } else if (reportType === 'attendance') {
      sheet = 'สรุปเวลาเรียน';
      file = `attendance_${selectedYearId}_${monthStr}.xlsx`;
      rows = attSummary.map((r) => ({
        เลขที่: r.student_no,
        รหัสนักเรียน: r.student_code,
        ชื่อสกุล: r.full_name,
        มา: r.present,
        ขาด: r.absent,
        ลาป่วย: r.sick,
        ลากิจ: r.leave,
        มาสาย: r.late,
        ร้อยละเวลาเรียน: `${r.percent}%`,
      }));
    } else if (reportType === 'care') {
      sheet = 'ดูแลช่วยเหลือและSDQ';
      rows = students.map((s) => {
        const v = careData.homeVisits.find((x) => x.student_id === s.student_id);
        const sc = careData.screenings.find((x) => x.student_id === s.student_id);
        const ans = parseSdqAnswers(sc?.sdq_answers || sc?.sdq_answers_json);
        const ev = ans ? evaluateSdq(ans) : null;
        return {
          เลขที่: s.student_no,
          ชื่อสกุล: `${s.prefix}${s.first_name} ${s.last_name}`,
          ชั้นเรียน: getClassLabel(s.class_id),
          เยี่ยมบ้าน: v ? `เยี่ยมแล้ว (${v.visit_date})` : 'ยังไม่เยี่ยม',
          คัดกรอง5ด้าน: sc?.overall_group || '-',
          ด้านอารมณ์: ev ? `${ev.scores.emotional} (${ev.domainResults.emotional})` : '-',
          ด้านความประพฤติ: ev ? `${ev.scores.conduct} (${ev.domainResults.conduct})` : '-',
          ด้านไม่อยู่นิ่ง: ev ? `${ev.scores.hyper} (${ev.domainResults.hyper})` : '-',
          ด้านเพื่อน: ev ? `${ev.scores.peer} (${ev.domainResults.peer})` : '-',
          รวมปัญหา4ด้าน: ev ? ev.totalDifficulties : (sc?.sdq_total_score ?? '-'),
          แปลผลรวมSDQ: ev ? ev.overallResult : (sc?.sdq_result || '-'),
          ด้านสัมพันธภาพทางสังคม: ev ? `${ev.scores.prosocial} (${ev.domainResults.prosocial})` : '-',
        };
      });
    } else if (reportType === 'health') {
      sheet = 'สุขภาพโภชนาการ';
      rows = students.map((s) => {
        const g = healthData.growthRecords.filter((x) => x.student_id === s.student_id).slice(-1)[0];
        return {
          เลขที่: s.student_no,
          ชื่อสกุล: `${s.prefix}${s.first_name} ${s.last_name}`,
          ชั้นเรียน: getClassLabel(s.class_id),
          น้ำหนักกก: g?.weight_kg || s.weight_kg || '-',
          ส่วนสูงซม: g?.height_cm || s.height_cm || '-',
          เกณฑ์กรมอนามัย: g?.bmi_status || '-',
          หมายเหตุสุขภาพ: g?.dental_vision_note || '-',
        };
      });
    } else {
      sheet = 'โฮมรูมและพฤติกรรม';
      rows = behaviorLogs.map((b) => ({
        วันที่: b.date,
        ประเภท: b.entry_type,
        ชั้นเรียน: getClassLabel(b.class_id),
        หัวข้อ: b.title,
        รายละเอียด: b.detail,
        คะแนน: b.score_delta || 0,
      }));
    }

    exportRowsToExcel(rows, sheet, file);
    showToast(`ดาวน์โหลดไฟล์ ${file} สำเร็จ`, 'success');
  };

  const reportMeta = REPORT_TYPES.find((r) => r.id === reportType) || REPORT_TYPES[0];
  const logoUrl = resolveSchoolLogoUrl(schoolInfo);
  const thaiMonthLabel = formatThaiMonthYear(monthStr);
  const attPeriodLabel =
    attScope === 'month'
      ? `ประจำเดือน ${thaiMonthLabel}`
      : attScope === 'term'
        ? `ประจำภาคเรียนที่ ${selectedTerm} ปีการศึกษา ${selectedYearId}`
        : `ตลอดปีการศึกษา ${selectedYearId} (ภาคเรียนที่ 1 และ 2)`;
  const attReportTitle =
    attScope === 'month'
      ? 'แบบรายงานสรุปผลวันมาเรียนและเช็กชื่อนักเรียนรายเดือน'
      : attScope === 'term'
        ? 'แบบรายงานสรุปผลวันมาเรียนและเวลาเรียนรายภาคเรียน'
        : 'แบบรายงานสรุปผลวันมาเรียนและเวลาเรียนตลอดปีการศึกษา';

  // Summary Metrics for Bottom-Left Official Summary Box
  const maleCount = students.filter((s) => s.gender === 'ช').length;
  const femaleCount = students.filter((s) => s.gender === 'ญ').length;
  const visitedCount = students.filter((s) => careData.homeVisits.some((v) => v.student_id === s.student_id)).length;
  const riskCount = careData.screenings.filter((x) => x.overall_group === 'เสี่ยง' || x.overall_group === 'มีปัญหา').length;
  const normalHealth = students.filter((s) => {
    const g = healthData.growthRecords.filter((x) => x.student_id === s.student_id).slice(-1)[0];
    return g?.bmi_status === 'สมส่วน';
  }).length;
  const avgAttPct =
    attSummary.length > 0
      ? (attSummary.reduce((acc, r) => acc + Number(r.percent || 0), 0) / attSummary.length).toFixed(1)
      : '100.0';

  // Detailed SDQ breakdown for Report #3
  const sdqRows = students.map((s, i) => {
    const v = careData.homeVisits.find((x) => x.student_id === s.student_id);
    const sc = careData.screenings.find((x) => x.student_id === s.student_id);
    const ans = parseSdqAnswers(sc?.sdq_answers || sc?.sdq_answers_json);
    const ev = ans ? evaluateSdq(ans) : null;
    const hasScore = ev ? ev.answeredCount === 25 : sc?.sdq_total_score !== undefined && sc?.sdq_total_score !== '';
    const total = ev ? ev.totalDifficulties : sc?.sdq_total_score ?? null;
    const result = ev ? ev.overallResult : sc?.sdq_result || '';
    return { s, idx: i, v, sc, ev, hasScore, total, result };
  });
  const sdqEvaluated = sdqRows.filter((r) => r.hasScore);
  const sdqNormalCnt = sdqEvaluated.filter((r) => r.result === 'ปกติ').length;
  const sdqRiskCnt = sdqEvaluated.filter((r) => r.result === 'เสี่ยง').length;
  const sdqProblemCnt = sdqEvaluated.filter((r) => r.result === 'มีปัญหา').length;
  const sdqStrengthCnt = sdqEvaluated.filter((r) => r.ev?.domainResults?.prosocial === 'มีจุดแข็ง').length;
  const sdqNeedBoostCnt = sdqEvaluated.filter((r) => r.ev?.domainResults?.prosocial === 'ควรส่งเสริม').length;
  const isLandscape = paperOrientation === 'landscape';

  return (
    <div className="space-y-5">
      {/* Dynamic @page orientation so landscape reports print true A4 Landscape */}
      <style>{`@media print { @page { size: A4 ${paperOrientation}; margin: 0; } }`}</style>

      {/* Control Toolbar (Hidden when printing A4) */}
      <div className="no-print space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-heading font-bold text-xl text-slate-900">ศูนย์รายงานเอกสารราชการ A4 และ Export Excel</h1>
            <p className="text-sm text-slate-500">จัดรูปแบบเอกสารราชการ ฟอนต์ TH SarabunPSK (หัวข้อ 18px / เนื้อหา 16px) รองรับทั้ง A4 แนวตั้งและแนวนอน</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleExportExcel}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full btn-glossy-green text-sm font-heading font-semibold cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              ดาวน์โหลด Excel (.xlsx)
            </button>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full btn-glossy-blue text-sm font-heading font-semibold cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              พิมพ์เอกสาร A4 / บันทึก PDF
            </button>
          </div>
        </div>

        <div className="card-portal p-4 flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-[260px]">
            <label className="block text-xs font-semibold text-slate-600 mb-1">เลือกแบบฟอร์มรายงานราชการ</label>
            <select
              value={reportType}
              onChange={(e) => handleSelectReportType(e.target.value)}
              className="w-full px-4 py-2 rounded-full border border-sky-200 bg-sky-50/50 text-sm font-semibold text-[#0d3b7d]"
            >
              {REPORT_TYPES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">แนวกระดาษ A4</label>
            <div className="inline-flex rounded-full bg-sky-50 border border-sky-200 p-0.5 text-xs font-semibold">
              {[
                { id: 'portrait', label: 'A4 แนวตั้ง' },
                { id: 'landscape', label: 'A4 แนวนอน' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPaperOrientation(opt.id)}
                  className={`px-3.5 py-1.5 rounded-full cursor-pointer transition-all ${
                    paperOrientation === opt.id ? 'btn-glossy-blue' : 'text-slate-600 hover:text-blue-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          {reportType === 'attendance' && (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">ช่วงเวลาสรุปผล</label>
                <div className="inline-flex rounded-full bg-sky-50 border border-sky-200 p-0.5 text-xs font-semibold">
                  {[
                    { id: 'month', label: 'รายเดือน' },
                    { id: 'term', label: 'รายภาคเรียน' },
                    { id: 'year', label: 'ทั้งปีการศึกษา' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAttScope(opt.id)}
                      className={`px-3.5 py-1.5 rounded-full cursor-pointer transition-all ${
                        attScope === opt.id ? 'btn-glossy-blue' : 'text-slate-600 hover:text-blue-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              {attScope === 'month' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">เลือกเดือน ({thaiMonthLabel})</label>
                  <input
                    type="month"
                    value={monthStr}
                    onChange={(e) => setMonthStr(e.target.value)}
                    className="px-3.5 py-1.5 rounded-full border border-sky-200 text-sm font-semibold"
                  />
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Glossy Blue Preview Wrapper (supports Portrait 220mm & Landscape 300mm) */}
      <div
        className={`${
          isLandscape ? 'max-w-[300mm]' : 'max-w-[220mm]'
        } mx-auto rounded-3xl overflow-hidden shadow-xl border border-sky-200 bg-white print:shadow-none print:border-none print:rounded-none transition-all`}
      >
        {/* Top Blue Frame Bar (screen only) */}
        <div className="no-print bg-gradient-to-r from-[#0e4a99] via-[#1972d6] to-[#238ae8] px-6 py-3 text-white flex items-center justify-between">
          <span className="font-heading font-semibold text-sm">
            {reportMeta.short} • พร้อมพิมพ์ {isLandscape ? 'A4 แนวนอน' : 'A4 แนวตั้ง'} (TH SarabunPSK 16px/18px)
          </span>
          <span className="text-xs bg-white/20 px-2.5 py-0.5 rounded-full">
            {isLandscape ? 'A4 Landscape' : 'A4 Portrait'}
          </span>
        </div>

        {/* Printable Official A4 Sheet */}
        <div className={`print-sheet report-official bg-white p-6 md:p-8 ${isLandscape ? 'report-sheet-landscape' : ''}`}>
          <table className="print-page-frame">
            <thead>
              <tr>
                <td><div className="print-page-spacer" /></td>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
          {/* Official Header: Logo Top-Left + Centered 18px Bold Title */}
          <div className="relative flex items-center justify-center min-h-[72px] mb-3">
            <div className="absolute left-0 top-0 w-16 h-16 flex items-center justify-center">
              {logoUrl ? (
                <img src={logoUrl} alt="ตราโรงเรียน" className="w-16 h-16 object-contain" />
              ) : (
                <School className="w-12 h-12 text-[#0d3b7d] print:text-black" />
              )}
            </div>
            <div className="text-center px-20">
              <div className="report-title">
                <strong>{reportType === 'attendance' ? attReportTitle : reportMeta.label.replace(/^\d+\.\s*/, '')}</strong>
              </div>
              <div className="report-title">
                <strong>
                  {getClassLabel(selectedClassId)} ปีการศึกษา {selectedYearId}
                  {!(reportType === 'attendance' && attScope === 'year') ? ` ภาคเรียนที่ ${selectedTerm}` : ''}
                </strong>
              </div>
            </div>
          </div>

          {/* 3-Column Official Metadata Row (16px) */}
          <div className="report-meta-row mb-3 pt-1">
            <div>
              <strong>โรงเรียน</strong> {schoolInfo.school_name || 'โรงเรียนบ้านดอนมุยหนองแฝก'}
            </div>
            <div className="text-center">
              <strong>สังกัด</strong> {schoolInfo.school_affiliation || 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษา'}
            </div>
            <div className="text-right">
              {reportType === 'attendance' ? (
                <>
                  <strong>ช่วงเวลา</strong> {attScope === 'month' ? `เดือน${thaiMonthLabel}` : attScope === 'term' ? `ภาคเรียนที่ ${selectedTerm}/${selectedYearId}` : `ปีการศึกษา ${selectedYearId}`}
                </>
              ) : (
                <>
                  <strong>จำนวนนักเรียน</strong> {students.length} คน
                </>
              )}
            </div>
          </div>

          {loading ? (
            <div className="py-12 text-center text-slate-400">
              <FileText className="w-8 h-8 mx-auto mb-2 opacity-40" />
              กำลังจัดเตรียมข้อมูลรายงาน...
            </div>
          ) : (
            <>
              {/* REPORT 1: STUDENTS */}
              {reportType === 'students' && (
                <table>
                  <thead>
                    <tr>
                      <th className="text-center w-10">เลขที่</th>
                      <th className="text-center w-16">รหัส นร.</th>
                      <th className="text-left whitespace-nowrap">ชื่อ–นามสกุล</th>
                      <th className="text-center whitespace-nowrap">ชั้น/ห้อง</th>
                      <th className="text-left whitespace-nowrap">ผู้ปกครอง / เบอร์โทร</th>
                      <th className="text-left">ที่อยู่ปัจจุบัน</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="row-section">
                      <td colSpan={6}>รายชื่อนักเรียนที่กำลังศึกษา ({students.length} คน)</td>
                    </tr>
                    {students.map((s, i) => (
                      <tr key={s.student_id}>
                        <td className="text-center">{s.student_no || i + 1}</td>
                        <td className="text-center">{s.student_code || '-'}</td>
                        <td className="whitespace-nowrap">{s.prefix}{s.first_name} {s.last_name}</td>
                        <td className="text-center whitespace-nowrap">{getClassLabel(s.class_id)}</td>
                        <td className="whitespace-nowrap">{s.parent_name || '-'} {s.parent_phone && `(${s.parent_phone})`}</td>
                        <td>{s.address || '-'}</td>
                      </tr>
                    ))}
                    <tr>
                      <td colSpan={4} className="text-right font-bold">รวมจำนวนนักเรียนทั้งหมด</td>
                      <td className="text-center font-bold">ชาย {maleCount} / หญิง {femaleCount}</td>
                      <td className="text-center row-highlight">{students.length} คน</td>
                    </tr>
                  </tbody>
                </table>
              )}

              {/* REPORT 2: DETAILED ATTENDANCE (Monthly / Semester / Full Academic Year) */}
              {reportType === 'attendance' && (() => {
                const statusCode = (st) => ({ PRESENT: '✓', ABSENT: 'ข', SICK: 'ป', LEAVE: 'ก', LATE: 'ส' }[st] || '-');
                const showDailyCols = attScope === 'month' && attDates.length > 0;
                const showTermBreakdown = attScope === 'year';
                const totP = attSummary.reduce((a, r) => a + r.present, 0);
                const totA = attSummary.reduce((a, r) => a + r.absent, 0);
                const totS = attSummary.reduce((a, r) => a + r.sick, 0);
                const totL = attSummary.reduce((a, r) => a + r.leave, 0);
                const totLt = attSummary.reduce((a, r) => a + r.late, 0);
                const extraCols = (showDailyCols ? attDates.length : 0) + (showTermBreakdown ? 2 : 0);
                return (
                  <div className="overflow-x-auto">
                    <table>
                      <thead>
                        <tr>
                          <th rowSpan={2} className="text-center w-10">ที่</th>
                          <th rowSpan={2} className="text-left">ชื่อ–นามสกุล</th>
                          {showDailyCols && (
                            <th colSpan={attDates.length} className="text-center">
                              บันทึกการมาเรียนรายวัน (วันที่)
                            </th>
                          )}
                          {showTermBreakdown && (
                            <th colSpan={2} className="text-center">แยกภาคเรียน (มา/รวม)</th>
                          )}
                          <th colSpan={5} className="text-center">สรุปเวลาเรียนรวม (วัน)</th>
                          <th rowSpan={2} className="text-center w-16">ร้อยละ</th>
                          <th rowSpan={2} className="text-center w-20">เกณฑ์</th>
                        </tr>
                        <tr>
                          {showDailyCols &&
                            attDates.map((d) => (
                              <th key={d} className="text-center px-1">{d.slice(8, 10)}</th>
                            ))}
                          {showTermBreakdown && (
                            <>
                              <th className="text-center w-16">เทอม 1</th>
                              <th className="text-center w-16">เทอม 2</th>
                            </>
                          )}
                          <th className="text-center w-10">มา</th>
                          <th className="text-center w-10">ขาด</th>
                          <th className="text-center w-10">ป่วย</th>
                          <th className="text-center w-10">กิจ</th>
                          <th className="text-center w-10">สาย</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="row-section">
                          <td colSpan={extraCols + 9}>
                            สรุปผลวันมาเรียนและเช็กชื่อนักเรียน {attPeriodLabel} (บันทึกแล้ว {attDates.length} วันเปิดเรียน)
                          </td>
                        </tr>
                        {attSummary.map((r, i) => {
                          const pass = r.total === 0 || r.percent >= 80;
                          return (
                            <tr key={r.student_id}>
                              <td className="text-center">{r.student_no || i + 1}</td>
                              <td className="whitespace-nowrap">{r.full_name}</td>
                              {showDailyCols &&
                                attDates.map((d) => (
                                  <td key={d} className="text-center px-1">
                                    {statusCode(r.daily?.[d])}
                                  </td>
                                ))}
                              {showTermBreakdown && (
                                <>
                                  <td className="text-center">{r.t1Present || 0}/{r.t1Total || 0}</td>
                                  <td className="text-center">{r.t2Present || 0}/{r.t2Total || 0}</td>
                                </>
                              )}
                              <td className="text-center">{r.present}</td>
                              <td className="text-center">{r.absent}</td>
                              <td className="text-center">{r.sick}</td>
                              <td className="text-center">{r.leave}</td>
                              <td className="text-center">{r.late}</td>
                              <td className="text-center font-bold">{r.percent}%</td>
                              <td className="text-center font-bold">{pass ? 'ผ่าน' : 'ติดตาม'}</td>
                            </tr>
                          );
                        })}
                        <tr>
                          <td colSpan={extraCols + 2} className="text-right font-bold">
                            รวมทั้งหมด / ร้อยละเฉลี่ยทั้งห้อง
                          </td>
                          <td className="text-center font-bold">{totP}</td>
                          <td className="text-center font-bold">{totA}</td>
                          <td className="text-center font-bold">{totS}</td>
                          <td className="text-center font-bold">{totL}</td>
                          <td className="text-center font-bold">{totLt}</td>
                          <td className="text-center row-highlight">{avgAttPct}%</td>
                          <td className="text-center font-bold">
                            {attSummary.filter((r) => r.total === 0 || r.percent >= 80).length}/{attSummary.length}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                );
              })()}

              {/* REPORT 3: COMPREHENSIVE CARE & SDQ (5 Domains + Total + Strengths) */}
              {reportType === 'care' && (
                <div className="overflow-x-auto">
                  <table>
                    <thead>
                      <tr>
                        <th rowSpan={2} className="text-center w-10">ที่</th>
                        <th rowSpan={2} className="text-left min-w-[155px]">ชื่อ–นามสกุล</th>
                        <th rowSpan={2} className="text-center w-24">เยี่ยมบ้าน</th>
                        <th rowSpan={2} className="text-center w-20">คัดกรอง<br />5 ด้าน</th>
                        <th colSpan={4} className="text-center">คะแนน SDQ รายด้านปัญหา (0–10)</th>
                        <th colSpan={2} className="text-center">รวมพฤติกรรมปัญหา (0–40)</th>
                        <th rowSpan={2} className="text-center w-24">สัมพันธภาพฯ<br />(จุดแข็ง 0–10)</th>
                      </tr>
                      <tr>
                        <th className="text-center w-16">อารมณ์</th>
                        <th className="text-center w-16">ประพฤติ</th>
                        <th className="text-center w-16">ไม่อยู่นิ่ง</th>
                        <th className="text-center w-16">เพื่อน</th>
                        <th className="text-center w-14">คะแนน</th>
                        <th className="text-center w-16">แปลผล</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="row-section">
                        <td colSpan={11}>
                          สรุปผลการเยี่ยมบ้าน คัดกรอง 5 ด้าน และแบบประเมินจุดแข็ง–จุดอ่อน (SDQ ฉบับครูประเมิน) — ประเมินแล้ว {sdqEvaluated.length}/{students.length} คน
                        </td>
                      </tr>
                      {sdqRows.map(({ s, idx, v, sc, ev, hasScore, total, result }) => (
                        <tr key={s.student_id}>
                          <td className="text-center">{s.student_no || idx + 1}</td>
                          <td className="whitespace-nowrap">{s.prefix}{s.first_name} {s.last_name}</td>
                          <td className="text-center whitespace-nowrap">{v ? `เยี่ยมแล้ว` : 'ยังไม่เยี่ยม'}</td>
                          <td className="text-center">{sc?.overall_group || '-'}</td>
                          <td className="text-center">
                            {ev && hasScore ? `${ev.scores.emotional} (${ev.domainResults.emotional})` : '-'}
                          </td>
                          <td className="text-center">
                            {ev && hasScore ? `${ev.scores.conduct} (${ev.domainResults.conduct})` : '-'}
                          </td>
                          <td className="text-center">
                            {ev && hasScore ? `${ev.scores.hyper} (${ev.domainResults.hyper})` : '-'}
                          </td>
                          <td className="text-center">
                            {ev && hasScore ? `${ev.scores.peer} (${ev.domainResults.peer})` : '-'}
                          </td>
                          <td className="text-center font-bold">{hasScore ? total : '-'}</td>
                          <td className="text-center font-bold">{hasScore ? result : 'รอประเมิน'}</td>
                          <td className="text-center whitespace-nowrap">
                            {ev && hasScore ? `${ev.scores.prosocial} (${ev.domainResults.prosocial})` : '-'}
                          </td>
                        </tr>
                      ))}
                      <tr>
                        <td colSpan={8} className="text-right font-bold">
                          สรุปภาพรวม: เยี่ยมบ้าน {visitedCount}/{students.length} คน • ประเมิน SDQ แล้ว {sdqEvaluated.length}/{students.length} คน
                        </td>
                        <td colSpan={2} className="text-center row-highlight">
                          ปกติ {sdqNormalCnt} / เสี่ยง {sdqRiskCnt} / ปัญหา {sdqProblemCnt}
                        </td>
                        <td className="text-center font-bold">จุดแข็ง {sdqStrengthCnt} คน</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}

              {/* REPORT 4: HEALTH & NUTRITION */}
              {reportType === 'health' && (
                <table>
                  <thead>
                    <tr>
                      <th className="text-center w-12">เลขที่</th>
                      <th className="text-left">ชื่อ–นามสกุล</th>
                      <th className="text-center w-24">น้ำหนัก (กก.)</th>
                      <th className="text-center w-24">ส่วนสูง (ซม.)</th>
                      <th className="text-center">เกณฑ์การเจริญเติบโต</th>
                      <th className="text-left">ตรวจสุขภาพ / หมายเหตุ</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="row-section">
                      <td colSpan={6}>สรุปภาวะโภชนาการตามเกณฑ์กรมอนามัย</td>
                    </tr>
                    {students.map((s, i) => {
                      const g = healthData.growthRecords.filter((x) => x.student_id === s.student_id).slice(-1)[0];
                      return (
                        <tr key={s.student_id}>
                          <td className="text-center">{s.student_no || i + 1}</td>
                          <td>{s.prefix}{s.first_name} {s.last_name}</td>
                          <td className="text-center">{g?.weight_kg || s.weight_kg || '-'}</td>
                          <td className="text-center">{g?.height_cm || s.height_cm || '-'}</td>
                          <td className="text-center font-bold">{g?.bmi_status || '-'}</td>
                          <td>{g?.dental_vision_note || '-'}</td>
                        </tr>
                      );
                    })}
                    <tr>
                      <td colSpan={4} className="text-right font-bold">จำนวนนักเรียนภาวะโภชนาการสมส่วน</td>
                      <td className="text-center row-highlight">{normalHealth} คน</td>
                      <td className="text-center font-bold">
                        ร้อยละ {students.length ? Math.round((normalHealth / students.length) * 100) : 0}%
                      </td>
                    </tr>
                  </tbody>
                </table>
              )}

              {/* REPORT 5: BEHAVIOR & HOMEROOM */}
              {reportType === 'behavior' && (
                <table>
                  <thead>
                    <tr>
                      <th className="text-center w-28">วันที่</th>
                      <th className="text-center w-28">ประเภท</th>
                      <th className="text-left">หัวข้อกิจกรรม / พฤติกรรม</th>
                      <th className="text-left">รายละเอียด / แนวทางแก้ไข</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="row-section">
                      <td colSpan={4}>บันทึกกิจกรรมโฮมรูม พฤติกรรม และการติดต่อผู้ปกครอง ({behaviorLogs.length} รายการ)</td>
                    </tr>
                    {behaviorLogs.map((b) => (
                      <tr key={b.entry_id}>
                        <td className="text-center">{b.date}</td>
                        <td className="text-center">{b.entry_type}</td>
                        <td className="font-bold">{b.title}</td>
                        <td>{b.detail || '-'}</td>
                      </tr>
                    ))}
                    {behaviorLogs.length === 0 && (
                      <tr>
                        <td colSpan={4} className="text-center py-4 text-slate-500">
                          ยังไม่มีรายการบันทึกในภาคเรียนนี้
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              )}

              {/* Bottom 2-Column Official Summary Table + Vertical Signature Block (Fixed 2-col for 1-page A4!) */}
              <div className="signature-block report-footer-grid mt-5">
                {/* Left Column: Summary Box Table & Footnotes */}
                <div className="space-y-1.5">
                  {reportType === 'attendance' ? (
                    <>
                      <table>
                        <thead>
                          <tr>
                            <th className="text-center">สรุปผลเวลาเรียน ({attScope === 'month' ? `เดือน${thaiMonthLabel}` : attScope === 'term' ? `ภาคเรียนที่ ${selectedTerm}` : `ปีการศึกษา ${selectedYearId}`})</th>
                            <th className="text-center w-28">จำนวน / ผล</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr>
                            <td>จำนวนวันเปิดเรียนที่เช็กชื่อ</td>
                            <td className="text-center font-bold">{attDates.length} วัน</td>
                          </tr>
                          <tr>
                            <td>จำนวนนักเรียนทั้งหมด</td>
                            <td className="text-center">{attSummary.length} คน</td>
                          </tr>
                          <tr>
                            <td>ผ่านเกณฑ์เวลาเรียน (≥ 80%)</td>
                            <td className="text-center font-bold">
                              {attSummary.filter((r) => r.total === 0 || r.percent >= 80).length} คน
                            </td>
                          </tr>
                          <tr>
                            <td>เวลาเรียนต่ำกว่าเกณฑ์ (&lt; 80%)</td>
                            <td className="text-center font-bold">
                              {attSummary.filter((r) => r.total > 0 && r.percent < 80).length} คน
                            </td>
                          </tr>
                          <tr>
                            <td>ร้อยละการมาเรียนเฉลี่ยทั้งห้อง</td>
                            <td className="text-center row-highlight">{avgAttPct}%</td>
                          </tr>
                        </tbody>
                      </table>
                      <div className="text-[14px] leading-snug text-slate-700 pt-1">
                        <p>สัญลักษณ์: ✓ = มาเรียน, ข = ขาดเรียน, ป = ลาป่วย, ก = ลากิจ, ส = มาสาย</p>
                        <p>เกณฑ์ผ่านเวลาเรียน: นักเรียนต้องมีเวลาเรียนไม่น้อยกว่าร้อยละ 80 ของเวลาเรียนทั้งหมด</p>
                      </div>
                    </>
                  ) : reportType === 'care' ? (
                    <>
                      <table>
                        <thead>
                          <tr>
                            <th className="text-center">สรุปผลการประเมิน SDQ และระบบดูแลช่วยเหลือ</th>
                            <th className="text-center w-32">จำนวน / ร้อยละ</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr>
                            <td>จำนวนนักเรียนทั้งหมด / ประเมิน SDQ แล้ว</td>
                            <td className="text-center font-bold">{sdqEvaluated.length} / {students.length} คน</td>
                          </tr>
                          <tr>
                            <td>SDQ รวม 4 ด้านปัญหา: กลุ่มปกติ (0–11 คะแนน)</td>
                            <td className="text-center font-bold">{sdqNormalCnt} คน ({sdqEvaluated.length ? Math.round((sdqNormalCnt / sdqEvaluated.length) * 100) : 0}%)</td>
                          </tr>
                          <tr>
                            <td>SDQ รวม 4 ด้านปัญหา: กลุ่มเสี่ยง (12–15 คะแนน)</td>
                            <td className="text-center font-bold">{sdqRiskCnt} คน ({sdqEvaluated.length ? Math.round((sdqRiskCnt / sdqEvaluated.length) * 100) : 0}%)</td>
                          </tr>
                          <tr>
                            <td>SDQ รวม 4 ด้านปัญหา: กลุ่มมีปัญหา (16–40 คะแนน)</td>
                            <td className="text-center row-highlight">{sdqProblemCnt} คน ({sdqEvaluated.length ? Math.round((sdqProblemCnt / sdqEvaluated.length) * 100) : 0}%)</td>
                          </tr>
                          <tr>
                            <td>ด้านสัมพันธภาพทางสังคม: มีจุดแข็ง (≥6) / ควรส่งเสริม (≤5)</td>
                            <td className="text-center">{sdqStrengthCnt} / {sdqNeedBoostCnt} คน</td>
                          </tr>
                          <tr>
                            <td>เยี่ยมบ้านนักเรียนแล้ว / กลุ่มเสี่ยงคัดกรอง 5 ด้าน</td>
                            <td className="text-center">{visitedCount} คน / {riskCount} คน</td>
                          </tr>
                        </tbody>
                      </table>
                      <div className="text-[13px] leading-snug text-slate-700 pt-1">
                        <p>เกณฑ์แปลผล SDQ (ฉบับครู กรมสุขภาพจิต): อารมณ์ 0–4 ปกติ/5 เสี่ยง/6–10 ปัญหา | ประพฤติ 0–2/3/4–10 | ไม่อยู่นิ่ง 0–5/6/7–10 | เพื่อน 0–3/4/5–10</p>
                        <p>คะแนนรวมปัญหา 4 ด้าน: 0–11 ปกติ, 12–15 เสี่ยง, 16–40 มีปัญหา | สัมพันธภาพทางสังคม: 6–10 มีจุดแข็ง, 0–5 ไม่มีจุดแข็ง/ควรส่งเสริม</p>
                      </div>
                    </>
                  ) : (
                    <>
                      <table>
                        <thead>
                          <tr>
                            <th className="text-center">สรุปข้อมูลสำคัญประจำรายงาน</th>
                            <th className="text-center w-28">จำนวน / ผล</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr>
                            <td>จำนวนนักเรียนชาย / หญิง</td>
                            <td className="text-center">{maleCount} / {femaleCount} คน</td>
                          </tr>
                          <tr>
                            <td>รวมจำนวนนักเรียนทั้งหมด</td>
                            <td className="text-center font-bold">{students.length} คน</td>
                          </tr>
                          <tr>
                            <td>เยี่ยมบ้านนักเรียนแล้ว</td>
                            <td className="text-center">{visitedCount}/{students.length} คน</td>
                          </tr>
                          <tr>
                            <td>นักเรียนกลุ่มเสี่ยง / มีปัญหา*</td>
                            <td className="text-center row-highlight">{riskCount} คน</td>
                          </tr>
                          <tr>
                            <td>ภาวะโภชนาการสมส่วน**</td>
                            <td className="text-center">{normalHealth} คน</td>
                          </tr>
                        </tbody>
                      </table>
                      <div className="text-[14px] leading-snug text-slate-700 pt-1">
                        <p>* กลุ่มคัดกรอง 5 ด้าน = ปกติ / เสี่ยง / มีปัญหา / ความสามารถพิเศษ</p>
                        <p>** เกณฑ์กรมอนามัย = ผอม / ค่อนข้างผอม / สมส่วน / ท้วม / เริ่มอ้วน / อ้วน</p>
                      </div>
                    </>
                  )}
                </div>

                {/* Right Column: Official Vertical Stacked Signatures */}
                <div className="report-signatures">
                  <div>
                    <p>ลงชื่อ................................................................</p>
                    <p>( {currentUser?.prefix}{currentUser?.full_name} )</p>
                    <p>ครูประจำชั้น / ผู้รายงาน</p>
                  </div>
                  <div>
                    <p>ลงชื่อ................................................................</p>
                    <p>( {schoolInfo.academic_head_name || 'หัวหน้างานวิชาการ'} )</p>
                    <p>หัวหน้างานวิชาการ</p>
                  </div>
                  <div>
                    <p>ลงชื่อ................................................................</p>
                    <p>( {schoolInfo.director_name || 'ผู้อำนวยการโรงเรียน'} )</p>
                    <p>ผู้อำนวยการ{schoolInfo.school_name || 'โรงเรียน'}</p>
                  </div>
                </div>
              </div>
            </>
          )}
                </td>
              </tr>
            </tbody>
            <tfoot>
              <tr>
                <td><div className="print-page-spacer" /></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}
