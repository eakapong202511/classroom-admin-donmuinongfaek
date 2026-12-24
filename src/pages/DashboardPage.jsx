import React, { useEffect, useState, useCallback } from 'react';
import {
  Users,
  CheckCircle2,
  Bell,
  ClipboardCheck,
  AlertTriangle,
  HeartHandshake,
  HeartPulse,
  FileSpreadsheet,
  BarChart3,
  PieChart,
  Radar,
  Award,
} from 'lucide-react';
import { callGasApi } from '../api/gasClient';
import { useApp } from '../context/AppContext';

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function shortGrade(label = '') {
  return label
    .replace('อนุบาล ', 'อ.')
    .replace('ประถมศึกษาปีที่ ', 'ป.')
    .replace('มัธยมศึกษาปีที่ ', 'ม.')
    .replace('/1', '');
}

export default function DashboardPage() {
  const {
    classrooms,
    accessibleClassrooms,
    currentUser,
    selectedYearId,
    selectedTerm,
    selectedClassId,
    setActivePage,
  } = useApp();

  const [summary, setSummary] = useState(null);
  const [careSummary, setCareSummary] = useState({ homeVisits: [], screenings: [], scholarships: [] });
  const [healthSummary, setHealthSummary] = useState({ growthRecords: [] });
  const [behaviorLogs, setBehaviorLogs] = useState([]);
  const [students, setStudents] = useState([]);
  const today = todayIso();

  const loadSummary = useCallback(async () => {
    const [dashRes, careRes, healthRes, behRes, stuRes] = await Promise.all([
      callGasApi('getDashboardSummary', { yearId: selectedYearId, term: selectedTerm, date: today, classId: selectedClassId }),
      callGasApi('getCareOverview', { yearId: selectedYearId, term: selectedTerm, classId: selectedClassId }),
      callGasApi('getHealthOverview', { yearId: selectedYearId, term: selectedTerm, classId: selectedClassId }),
      callGasApi('getBehaviorLogs', { yearId: selectedYearId, term: selectedTerm, classId: selectedClassId }),
      callGasApi('getStudents', { yearId: selectedYearId, classId: selectedClassId }),
    ]);
    if (dashRes.ok && dashRes.data) setSummary(dashRes.data);
    if (careRes.ok && careRes.data) setCareSummary(careRes.data);
    if (healthRes.ok && healthRes.data) setHealthSummary(healthRes.data);
    if (behRes.ok && behRes.data) setBehaviorLogs(behRes.data || []);
    if (stuRes.ok && stuRes.data) setStudents(stuRes.data.filter((s) => s.status === 'STUDYING'));
  }, [selectedYearId, selectedTerm, today, selectedClassId]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const scopedStats = (summary?.classStats || []).filter((cs) => {
    if (selectedClassId !== 'ALL') return cs.class_id === selectedClassId;
    if (currentUser?.role === 'TEACHER') return accessibleClassrooms.some((c) => c.class_id === cs.class_id);
    return true;
  });

  const totals = scopedStats.reduce(
    (acc, c) => {
      acc.students += c.total_students;
      acc.present += c.present + c.late;
      acc.absent += c.absent;
      acc.leave += c.sick + c.leave;
      if (c.checked) acc.checkedRooms += 1;
      return acc;
    },
    { students: 0, present: 0, absent: 0, leave: 0, checkedRooms: 0 }
  );

  const maleCount = students.filter((s) => s.gender === 'ช').length;
  const femaleCount = students.filter((s) => s.gender === 'ญ').length;
  const presentPct = totals.students > 0 ? Math.round((totals.present / totals.students) * 1000) / 10 : 0;
  const uncheckedRooms = scopedStats.filter((c) => c.total_students > 0 && !c.checked);
  const riskCount = careSummary.screenings.filter((x) => x.overall_group === 'เสี่ยง' || x.overall_group === 'มีปัญหา').length;
  const normalGrowth = healthSummary.growthRecords.filter((g) => g.bmi_status === 'สมส่วน').length;

  // --- 1. Grouped Bar Chart Data (Boys vs Girls per classroom) ---
  const barClasses = (selectedClassId === 'ALL' ? accessibleClassrooms : classrooms.filter((c) => c.class_id === selectedClassId)).map((c) => {
    const clsStu = students.filter((s) => s.class_id === c.class_id);
    return {
      label: shortGrade(`${c.grade_name}/${c.room_name}`),
      boys: clsStu.filter((s) => s.gender === 'ช').length,
      girls: clsStu.filter((s) => s.gender === 'ญ').length,
    };
  });
  const maxBarVal = Math.max(4, ...barClasses.map((b) => Math.max(b.boys, b.girls)));

  // --- 2. Donut Chart Data (Student Care / Screening Distribution) ---
  const normalGroup = careSummary.screenings.filter((x) => x.overall_group === 'ปกติ').length;
  const specialGroup = careSummary.screenings.filter((x) => x.overall_group === 'ความสามารถพิเศษ').length;
  const riskGroup = careSummary.screenings.filter((x) => x.overall_group === 'เสี่ยง').length;
  const problemGroup = careSummary.screenings.filter((x) => x.overall_group === 'มีปัญหา').length;
  const unscreened = Math.max(0, totals.students - (normalGroup + specialGroup + riskGroup + problemGroup));

  const donutSegments = [
    { label: 'ปกติ', value: normalGroup, color: '#22c55e' },
    { label: 'ความสามารถพิเศษ', value: specialGroup, color: '#3b82f6' },
    { label: 'กลุ่มเสี่ยง', value: riskGroup, color: '#f59e0b' },
    { label: 'มีปัญหา', value: problemGroup, color: '#f43f5e' },
    { label: 'รอคัดกรอง', value: unscreened, color: '#cbd5e1' },
  ].filter((s) => s.value > 0);
  const donutTotal = donutSegments.reduce((a, b) => a + b.value, 0) || 1;
  const donutCircum = 2 * Math.PI * 46;
  let donutOffset = 0;

  // --- 3. 5-Axis Radar Chart Data (5-Module Completeness %) ---
  const activeRoomsCount = scopedStats.filter((c) => c.total_students > 0).length || 1;
  const radarMetrics = [
    {
      label: 'ทะเบียน',
      pct: totals.students > 0 ? Math.round((students.filter((s) => s.citizen_id && s.address).length / totals.students) * 100) : 0,
    },
    {
      label: 'เช็กชื่อ',
      pct: Math.round((totals.checkedRooms / activeRoomsCount) * 100),
    },
    {
      label: 'เยี่ยมบ้าน',
      pct: totals.students > 0 ? Math.min(100, Math.round((careSummary.homeVisits.length / totals.students) * 100)) : 0,
    },
    {
      label: 'สุขภาพ',
      pct: totals.students > 0 ? Math.min(100, Math.round((healthSummary.growthRecords.length / totals.students) * 100)) : 0,
    },
    {
      label: 'โฮมรูม',
      pct: Math.min(100, behaviorLogs.length * 25),
    },
  ];
  const avgCompleteness = Math.round(radarMetrics.reduce((a, b) => a + b.pct, 0) / radarMetrics.length);
  const qualityLabel = avgCompleteness >= 80 ? 'ดีเยี่ยม' : avgCompleteness >= 50 ? 'ดี' : 'กำลังดำเนินการ';

  const radarPoint = (index, ratio, radius = 62, cx = 95, cy = 88) => {
    const angle = (-90 + index * 72) * (Math.PI / 180);
    return {
      x: cx + Math.cos(angle) * radius * ratio,
      y: cy + Math.sin(angle) * radius * ratio,
    };
  };
  const radarPolygon = radarMetrics
    .map((m, i) => {
      const pt = radarPoint(i, Math.max(0.12, m.pct / 100));
      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
    })
    .join(' ');

  const quickTabs = [
    { id: 'dashboard', label: 'Dashboard ภาพรวม', active: true },
    { id: 'students', label: 'ทะเบียนนักเรียน (DMC)' },
    { id: 'attendance', label: 'เช็กชื่อมาเรียนรายวัน' },
    { id: 'care', label: 'เยี่ยมบ้าน & SDQ' },
    { id: 'health', label: 'โภชนาการ & สุขภาพ' },
    { id: 'reports', label: 'ออกรายงาน PDF A4' },
  ];

  return (
    <div className="space-y-5">
      {/* 5 Vibrant Glossy Gradient KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        <button
          onClick={() => setActivePage('students')}
          className="kpi-blue rounded-3xl p-4 text-white text-left flex items-center gap-3.5 hover:-translate-y-0.5 transition-all cursor-pointer"
        >
          <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
            <Users className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-sky-100 font-medium">จำนวนนักเรียนทั้งหมด</p>
            <p className="font-heading font-bold text-2xl leading-tight">{totals.students} คน</p>
            <p className="text-[11px] text-sky-100/90 truncate">ชาย {maleCount} • หญิง {femaleCount}</p>
          </div>
        </button>

        <button
          onClick={() => setActivePage('attendance')}
          className="kpi-green rounded-3xl p-4 text-white text-left flex items-center gap-3.5 hover:-translate-y-0.5 transition-all cursor-pointer"
        >
          <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
            <ClipboardCheck className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-emerald-100 font-medium">มาเรียนวันนี้</p>
            <p className="font-heading font-bold text-2xl leading-tight">{totals.present} คน</p>
            <p className="text-[11px] text-emerald-100/90 truncate">ร้อยละ {presentPct}% • ขาด {totals.absent}</p>
          </div>
        </button>

        <button
          onClick={() => setActivePage('care')}
          className="kpi-amber rounded-3xl p-4 text-white text-left flex items-center gap-3.5 hover:-translate-y-0.5 transition-all cursor-pointer"
        >
          <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
            <HeartHandshake className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-amber-100 font-medium">เยี่ยมบ้าน & ทุน</p>
            <p className="font-heading font-bold text-2xl leading-tight">
              {careSummary.homeVisits.length}/{totals.students}
            </p>
            <p className="text-[11px] text-amber-100/90 truncate">ทุน/ช่วยเหลือ {careSummary.scholarships.length} รายการ</p>
          </div>
        </button>

        <button
          onClick={() => setActivePage('health')}
          className="kpi-purple rounded-3xl p-4 text-white text-left flex items-center gap-3.5 hover:-translate-y-0.5 transition-all cursor-pointer"
        >
          <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
            <HeartPulse className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-purple-100 font-medium">โภชนาการสมส่วน</p>
            <p className="font-heading font-bold text-2xl leading-tight">{normalGrowth} คน</p>
            <p className="text-[11px] text-purple-100/90 truncate">บันทึกแล้ว {healthSummary.growthRecords.length} รายการ</p>
          </div>
        </button>

        <button
          onClick={() => setActivePage('care')}
          className="kpi-rose rounded-3xl p-4 text-white text-left flex items-center gap-3.5 hover:-translate-y-0.5 transition-all cursor-pointer"
        >
          <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-rose-100 font-medium">แจ้งเตือน / กลุ่มเสี่ยง</p>
            <p className="font-heading font-bold text-2xl leading-tight">{uncheckedRooms.length + riskCount} จุด</p>
            <p className="text-[11px] text-rose-100/90 truncate">ยังไม่เช็ก {uncheckedRooms.length} ห้อง • เสี่ยง {riskCount}</p>
          </div>
        </button>
      </div>

      {/* Glossy Quick Tab Pills */}
      <div className="flex flex-wrap gap-2">
        {quickTabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setActivePage(t.id)}
            className={`px-4 py-2 rounded-full text-xs font-heading font-semibold transition-all cursor-pointer ${
              t.active
                ? 'btn-glossy-blue'
                : 'bg-white text-slate-700 border border-sky-100 shadow-2xs hover:bg-sky-50 hover:text-blue-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 3 Visual Analytical Charts Row (Matching Reference Screenshots!) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* CHART 1: Grouped Bar Chart (Boys vs Girls per Class) */}
        <div className="card-portal p-5 flex flex-col">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-xl bg-gradient-to-br from-sky-400 to-blue-600 text-white flex items-center justify-center">
                <BarChart3 className="w-4 h-4" />
              </span>
              <div>
                <h2 className="font-heading font-semibold text-sm text-slate-900">จำนวนนักเรียนแยกตามชั้นเรียน</h2>
                <p className="text-[11px] text-slate-500">เปรียบเทียบนักเรียนชายและหญิงในแต่ละชั้น</p>
              </div>
            </div>
          </div>
          <div className="flex items-center justify-center gap-4 text-[11px] font-medium my-2">
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span className="w-3 h-2.5 rounded-sm bg-gradient-to-t from-blue-600 to-sky-400" /> ชาย ({maleCount} คน)
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span className="w-3 h-2.5 rounded-sm bg-gradient-to-t from-orange-600 to-rose-400" /> หญิง ({femaleCount} คน)
            </span>
          </div>
          <div className="flex-1 flex items-end justify-around gap-1.5 pt-4 pb-1 px-1 border-b border-slate-200 min-h-[170px]">
            {barClasses.map((b, idx) => (
              <div key={idx} className="flex flex-col items-center flex-1 min-w-0">
                <div className="flex items-end gap-1 h-32 w-full justify-center">
                  <div className="flex flex-col items-center justify-end h-full">
                    {b.boys > 0 && <span className="text-[9px] font-bold text-blue-700 mb-0.5">{b.boys}</span>}
                    <div
                      className="w-3 sm:w-3.5 rounded-t-md bg-gradient-to-t from-[#1668d9] to-[#46b8ff] transition-all"
                      style={{ height: `${Math.max(4, (b.boys / maxBarVal) * 100)}%` }}
                      title={`ชาย ${b.boys} คน`}
                    />
                  </div>
                  <div className="flex flex-col items-center justify-end h-full">
                    {b.girls > 0 && <span className="text-[9px] font-bold text-rose-600 mb-0.5">{b.girls}</span>}
                    <div
                      className="w-3 sm:w-3.5 rounded-t-md bg-gradient-to-t from-[#e84a36] to-[#ff8559] transition-all"
                      style={{ height: `${Math.max(4, (b.girls / maxBarVal) * 100)}%` }}
                      title={`หญิง ${b.girls} คน`}
                    />
                  </div>
                </div>
                <span className="text-[10px] font-medium text-slate-600 mt-1.5 truncate max-w-full">{b.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* CHART 2: Donut Chart (Student Care / Screening Ratio) */}
        <div className="card-portal p-5 flex flex-col">
          <div className="flex items-center gap-2 mb-2">
            <span className="w-7 h-7 rounded-xl bg-gradient-to-br from-emerald-400 to-green-600 text-white flex items-center justify-center">
              <PieChart className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-heading font-semibold text-sm text-slate-900">สัดส่วนการคัดกรองดูแลช่วยเหลือ</h2>
              <p className="text-[11px] text-slate-500">จำแนกตามกลุ่มคัดกรองนักเรียน 5 ด้าน</p>
            </div>
          </div>

          <div className="flex-1 flex flex-col items-center justify-center">
            <svg viewBox="0 0 140 140" className="w-36 h-36">
              <circle cx="70" cy="70" r="46" fill="none" stroke="#f1f5f9" strokeWidth="18" />
              {donutSegments.map((seg, idx) => {
                const dash = (seg.value / donutTotal) * donutCircum;
                const offset = -donutOffset;
                donutOffset += dash;
                return (
                  <circle
                    key={idx}
                    cx="70"
                    cy="70"
                    r="46"
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="18"
                    strokeDasharray={`${dash} ${donutCircum - dash}`}
                    strokeDashoffset={offset}
                    transform="rotate(-90 70 70)"
                  />
                );
              })}
              <text x="70" y="66" textAnchor="middle" className="fill-slate-400 text-[10px]">รวมทั้งหมด</text>
              <text x="70" y="83" textAnchor="middle" className="fill-slate-900 font-bold text-[16px]">
                {totals.students} คน
              </text>
            </svg>

            <div className="flex flex-wrap justify-center gap-2 mt-2">
              {donutSegments.map((seg, idx) => (
                <span key={idx} className="inline-flex items-center gap-1 text-[11px] text-slate-600 bg-slate-50 px-2 py-0.5 rounded-full border border-slate-100">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: seg.color }} />
                  {seg.label} ({seg.value})
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* CHART 3: 5-Axis Radar Chart (5-Module Quality Analysis) */}
        <div className="card-portal p-5 flex flex-col">
          <div className="flex items-center gap-2 mb-2">
            <span className="w-7 h-7 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center">
              <Radar className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-heading font-semibold text-sm text-slate-900">วิเคราะห์ความสมบูรณ์ 5 โมดูล</h2>
              <p className="text-[11px] text-slate-500">ความครบถ้วนงานธุรการชั้นเรียนภาพรวม</p>
            </div>
          </div>

          <div className="flex-1 flex items-center justify-between gap-2">
            <svg viewBox="0 0 190 175" className="w-44 h-40 shrink-0">
              {[0.33, 0.66, 1].map((r, ri) => (
                <polygon
                  key={ri}
                  points={[0, 1, 2, 3, 4]
                    .map((i) => {
                      const pt = radarPoint(i, r);
                      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
                    })
                    .join(' ')}
                  fill="none"
                  stroke="#cbd5e1"
                  strokeWidth="1"
                />
              ))}
              {[0, 1, 2, 3, 4].map((i) => {
                const pt = radarPoint(i, 1);
                return <line key={i} x1="95" y1="88" x2={pt.x} y2={pt.y} stroke="#e2e8f0" strokeWidth="1" />;
              })}
              <polygon points={radarPolygon} fill="rgba(29, 134, 242, 0.25)" stroke="#1470e0" strokeWidth="2" />
              {radarMetrics.map((m, i) => {
                const pt = radarPoint(i, Math.max(0.12, m.pct / 100));
                const lbl = radarPoint(i, 1.24);
                return (
                  <g key={i}>
                    <circle cx={pt.x} cy={pt.y} r="3" fill="#0d63d4" />
                    <text x={lbl.x} y={lbl.y + 3} textAnchor="middle" className="fill-slate-700 text-[9px] font-semibold">
                      {m.label}
                    </text>
                  </g>
                );
              })}
            </svg>

            <div className="flex-1 space-y-2 min-w-0">
              <div className="p-2.5 rounded-2xl bg-sky-50 border border-sky-100 text-center">
                <p className="text-[10px] text-slate-500 flex items-center justify-center gap-1">
                  <Award className="w-3 h-3 text-amber-500" /> ระดับความสมบูรณ์
                </p>
                <p className="font-heading font-bold text-lg text-[#0d3b7d]">{qualityLabel}</p>
                <p className="text-[11px] font-semibold text-blue-700">({avgCompleteness}%)</p>
              </div>
              <div className="space-y-1 text-[10px] text-slate-600">
                {radarMetrics.map((m) => (
                  <div key={m.label} className="flex justify-between">
                    <span>{m.label}</span>
                    <strong className="text-slate-800">{m.pct}%</strong>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Row: Per-Room Attendance Bars + Smart Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 card-portal p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-heading font-semibold text-base text-slate-900">สถานะการเช็กชื่อมาเรียนรายห้องเรียนวันนี้</h2>
              <p className="text-xs text-slate-500">อัปเดตล่าสุดประจำวันที่ {today}</p>
            </div>
            <button
              onClick={() => setActivePage('attendance')}
              className="px-3.5 py-1.5 rounded-full btn-glossy-blue text-xs font-medium cursor-pointer"
            >
              ไปหน้าเช็กชื่อ
            </button>
          </div>

          <div className="space-y-3">
            {scopedStats.map((c) => {
              const pct = c.total_students > 0 ? Math.round(((c.present + c.late) / c.total_students) * 100) : 0;
              return (
                <div key={c.class_id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800">{c.label}</span>
                    <span className="text-slate-500">
                      {c.total_students === 0
                        ? 'ยังไม่มีรายชื่อนักเรียน'
                        : c.checked
                          ? `มา ${c.present + c.late}/${c.total_students} คน (${pct}%)`
                          : `ยังไม่เช็กชื่อ (${c.total_students} คน)`}
                    </span>
                  </div>
                  <div className="h-3 rounded-full bg-sky-50 border border-sky-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        c.checked ? 'bg-gradient-to-r from-[#38b6ff] to-[#1366dc]' : 'bg-slate-200'
                      }`}
                      style={{ width: `${c.checked ? pct : 0}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="card-portal p-5 space-y-3.5">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center shadow-xs">
              <Bell className="w-4 h-4" />
            </span>
            <h2 className="font-heading font-semibold text-base text-slate-900">แจ้งเตือนและงานด่วนวันนี้</h2>
          </div>

          {uncheckedRooms.length > 0 ? (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-sm text-amber-900 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-xs">ยังไม่ได้เช็กชื่อวันนี้ ({uncheckedRooms.length} ห้อง)</p>
                <p className="text-xs text-amber-800 mt-0.5">{uncheckedRooms.map((r) => r.label).join(', ')}</p>
              </div>
            </div>
          ) : (
            <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="font-medium">บันทึกการเช็กชื่อครบทุกห้องเรียนแล้ว</span>
            </div>
          )}

          {(summary?.consecutiveAlerts || []).length > 0 && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-900 space-y-1">
              <p className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                ขาดเรียนติดกัน ≥ {summary.alertDays} วัน ({summary.consecutiveAlerts.length} คน)
              </p>
              {summary.consecutiveAlerts.map((a) => (
                <p key={a.student_id} className="pl-5">• {a.full_name} ({a.streak_days} วัน)</p>
              ))}
            </div>
          )}

          <div className="pt-2 space-y-2">
            <button
              onClick={() => setActivePage('students')}
              className="w-full py-2.5 px-4 rounded-2xl btn-glossy-green text-xs font-heading font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" /> นำเข้าข้อมูลนักเรียน DMC (.xlsx)
            </button>
            <button
              onClick={() => setActivePage('reports')}
              className="w-full py-2.5 px-4 rounded-2xl btn-glossy-purple text-xs font-heading font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" /> พิมพ์รายงาน A4 / Export Excel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
