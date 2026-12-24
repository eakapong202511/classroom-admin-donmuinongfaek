import React, { useEffect, useState, useCallback } from 'react';
import {
  ClipboardCheck,
  CalendarDays,
  Save,
  CheckCircle2,
  Users,
  AlertTriangle,
  UserCheck,
  UserX,
  Thermometer,
  FileClock,
  Clock,
} from 'lucide-react';
import { callGasApi } from '../api/gasClient';
import { useApp } from '../context/AppContext';

const STATUS_OPTS = [
  { id: 'PRESENT', short: 'มา', code: '✓', activeCls: 'btn-glossy-green border-emerald-400' },
  { id: 'ABSENT', short: 'ขาด', code: 'ข', activeCls: 'btn-glossy-rose border-rose-400' },
  { id: 'SICK', short: 'ป่วย', code: 'ป', activeCls: 'btn-glossy-amber border-amber-400' },
  { id: 'LEAVE', short: 'กิจ', code: 'ก', activeCls: 'btn-glossy-blue border-sky-400' },
  { id: 'LATE', short: 'สาย', code: 'ส', activeCls: 'btn-glossy-purple border-purple-400' },
];

function todayIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function AttendancePage() {
  const { accessibleClassrooms, selectedYearId, selectedTerm, selectedClassId, setSelectedClassId, showToast } = useApp();
  const [tab, setTab] = useState('daily'); // 'daily' | 'monthly'
  const [dateStr, setDateStr] = useState(todayIso());
  const [monthStr, setMonthStr] = useState(todayIso().slice(0, 7));

  const targetClassId =
    selectedClassId !== 'ALL' ? selectedClassId : accessibleClassrooms[0]?.class_id || '';

  const [students, setStudents] = useState([]);
  const [records, setRecords] = useState({}); // { student_id: { status, note } }
  const [alreadySaved, setAlreadySaved] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [monthlyData, setMonthlyData] = useState({ dates: [], summary: [] });

  const loadDaily = useCallback(async () => {
    if (!targetClassId) return;
    setLoading(true);
    const [stuRes, attRes] = await Promise.all([
      callGasApi('getStudents', { yearId: selectedYearId, classId: targetClassId }),
      callGasApi('getAttendanceByDate', { yearId: selectedYearId, date: dateStr, classId: targetClassId }),
    ]);

    const activeStudents = (stuRes.ok ? stuRes.data : []).filter((s) => s.status === 'STUDYING');
    setStudents(activeStudents);

    const existingMap = {};
    (attRes.ok ? attRes.data : []).forEach((r) => {
      existingMap[r.student_id] = { status: r.status, note: r.note || '' };
    });

    setAlreadySaved(Object.keys(existingMap).length > 0);

    const initial = {};
    activeStudents.forEach((s) => {
      initial[s.student_id] = existingMap[s.student_id] || { status: 'PRESENT', note: '' };
    });
    setRecords(initial);
    setLoading(false);
  }, [selectedYearId, targetClassId, dateStr]);

  const loadMonthly = useCallback(async () => {
    setLoading(true);
    const res = await callGasApi('getAttendanceMonthlySummary', {
      yearId: selectedYearId,
      term: selectedTerm,
      month: monthStr,
      classId: selectedClassId,
    });
    if (res.ok && res.data) setMonthlyData(res.data);
    setLoading(false);
  }, [selectedYearId, selectedTerm, monthStr, selectedClassId]);

  useEffect(() => {
    if (tab === 'daily') loadDaily();
    else loadMonthly();
  }, [tab, loadDaily, loadMonthly]);

  const setStudentStatus = (studentId, status) => {
    setRecords((prev) => ({
      ...prev,
      [studentId]: { ...(prev[studentId] || { note: '' }), status },
    }));
  };

  const setStudentNote = (studentId, note) => {
    setRecords((prev) => ({
      ...prev,
      [studentId]: { ...(prev[studentId] || { status: 'PRESENT' }), note },
    }));
  };

  const setAllPresent = () => {
    const next = {};
    students.forEach((s) => {
      next[s.student_id] = { status: 'PRESENT', note: '' };
    });
    setRecords(next);
  };

  const handleSave = async () => {
    if (!targetClassId || students.length === 0) return;
    setSaving(true);
    const payloadRecords = students.map((s) => ({
      student_id: s.student_id,
      status: records[s.student_id]?.status || 'PRESENT',
      note: records[s.student_id]?.note || '',
    }));
    const res = await callGasApi('saveAttendanceBatch', {
      yearId: selectedYearId,
      date: dateStr,
      term: selectedTerm,
      class_id: targetClassId,
      records: payloadRecords,
    });
    setSaving(false);
    if (res.ok) {
      setAlreadySaved(true);
      showToast(`บันทึกการเช็กชื่อวันที่ ${dateStr} เรียบร้อยแล้ว (${payloadRecords.length} คน)`, 'success');
    } else {
      showToast(res.error || 'บันทึกไม่สำเร็จ', 'error');
    }
  };

  const counts = students.reduce(
    (acc, s) => {
      const st = records[s.student_id]?.status || 'PRESENT';
      acc[st] = (acc[st] || 0) + 1;
      return acc;
    },
    { PRESENT: 0, ABSENT: 0, SICK: 0, LEAVE: 0, LATE: 0 }
  );

  return (
    <div className="space-y-5">
      {/* Header + Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-heading font-bold text-xl text-slate-900">เช็กชื่อมาเรียนและเวลาเรียน</h1>
          <p className="text-sm text-slate-500">แตะเลือกสถานะหน้าแถวได้ทันที (ค่าเริ่มต้นทุกคนเป็น "มาเรียน")</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setTab('daily')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-heading font-medium cursor-pointer ${
              tab === 'daily' ? 'btn-glossy-blue' : 'bg-white border border-sky-100 text-slate-600 shadow-2xs hover:bg-sky-50'
            }`}
          >
            <ClipboardCheck className="w-4 h-4" />
            เช็กชื่อรายวัน
          </button>
          <button
            onClick={() => setTab('monthly')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-heading font-medium cursor-pointer ${
              tab === 'monthly' ? 'btn-glossy-blue' : 'bg-white border border-sky-100 text-slate-600 shadow-2xs hover:bg-sky-50'
            }`}
          >
            <CalendarDays className="w-4 h-4" />
            สรุปรายเดือน
          </button>
        </div>
      </div>

      {tab === 'daily' ? (
        <>
          {/* Controls */}
          <div className="card-portal p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-0.5">วันที่เช็กชื่อ</label>
                <input
                  type="date"
                  value={dateStr}
                  onChange={(e) => setDateStr(e.target.value)}
                  className="px-3.5 py-1.5 rounded-full border border-sky-200 bg-sky-50/50 text-sm font-semibold text-slate-800"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-0.5">ห้องเรียน</label>
                <select
                  value={targetClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="px-3.5 py-1.5 rounded-full border border-sky-300 bg-sky-50 text-[#0d3b7d] text-sm font-semibold"
                >
                  {accessibleClassrooms.map((c) => (
                    <option key={c.class_id} value={c.class_id}>
                      {c.grade_name}/{c.room_name}
                    </option>
                  ))}
                </select>
              </div>
              {alreadySaved && (
                <span className="inline-flex items-center gap-1 text-xs px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium mt-4">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  เช็กชื่อวันนี้แล้ว (แก้ไขและบันทึกทับได้)
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={setAllPresent}
                className="px-3.5 py-2 rounded-full text-xs font-semibold border border-sky-200 bg-sky-50/70 hover:bg-sky-100 text-[#0d3b7d] cursor-pointer"
              >
                ตั้งทุกคนเป็น "มาเรียน"
              </button>
              <button
                type="button"
                disabled={saving || students.length === 0}
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full btn-glossy-green text-sm font-heading font-semibold cursor-pointer disabled:opacity-40"
              >
                <Save className="w-4 h-4" />
                {saving ? 'กำลังบันทึก...' : 'บันทึกเช็กชื่อ'}
              </button>
            </div>
          </div>

          {/* 6 Vibrant Glossy 3D Gradient KPI Stat Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="kpi-blue rounded-2xl p-3.5 text-white flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] text-sky-100 font-medium">ทั้งหมด</p>
                <p className="font-heading font-bold text-2xl leading-tight">{students.length}</p>
              </div>
            </div>
            <div className="kpi-green rounded-2xl p-3.5 text-white flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                <UserCheck className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] text-emerald-100 font-medium">มาเรียน</p>
                <p className="font-heading font-bold text-2xl leading-tight">{counts.PRESENT}</p>
              </div>
            </div>
            <div className="kpi-rose rounded-2xl p-3.5 text-white flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                <UserX className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] text-rose-100 font-medium">ขาด</p>
                <p className="font-heading font-bold text-2xl leading-tight">{counts.ABSENT}</p>
              </div>
            </div>
            <div className="kpi-amber rounded-2xl p-3.5 text-white flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                <Thermometer className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] text-amber-100 font-medium">ลาป่วย</p>
                <p className="font-heading font-bold text-2xl leading-tight">{counts.SICK}</p>
              </div>
            </div>
            <div
              className="rounded-2xl p-3.5 text-white flex items-center gap-3"
              style={{
                background: 'linear-gradient(145deg, #22d3ee 0%, #0ea5e9 55%, #0284c7 100%)',
                boxShadow: '0 8px 20px rgba(14,165,233,0.28), inset 0 1px 1px rgba(255,255,255,0.55)',
              }}
            >
              <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                <FileClock className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] text-cyan-100 font-medium">ลากิจ</p>
                <p className="font-heading font-bold text-2xl leading-tight">{counts.LEAVE}</p>
              </div>
            </div>
            <div className="kpi-purple rounded-2xl p-3.5 text-white flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] text-purple-100 font-medium">มาสาย</p>
                <p className="font-heading font-bold text-2xl leading-tight">{counts.LATE}</p>
              </div>
            </div>
          </div>

          {/* Student Check-in Cards */}
          {loading ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-400">
              กำลังโหลดรายชื่อนักเรียน...
            </div>
          ) : students.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
              <Users className="w-9 h-9 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-700">ยังไม่มีนักเรียนในห้องนี้</p>
              <p className="text-xs text-slate-500 mt-1">เพิ่มนักเรียนหรือนำเข้าไฟล์ DMC ในเมนู "ทะเบียนนักเรียน" ก่อนเริ่มเช็กชื่อครับ</p>
            </div>
          ) : (
            <div className="space-y-2">
              {students.map((s) => {
                const rec = records[s.student_id] || { status: 'PRESENT', note: '' };
                return (
                  <div
                    key={s.student_id}
                    className="bg-white rounded-2xl border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-8 h-8 rounded-xl bg-slate-100 text-slate-600 font-heading font-semibold text-xs flex items-center justify-center shrink-0">
                        {s.student_no || '-'}
                      </span>
                      <div className="min-w-0">
                        <p className="font-medium text-sm text-slate-900 truncate">
                          {s.prefix}
                          {s.first_name} {s.last_name}
                          {s.nickname && <span className="text-xs text-slate-500 ml-1">({s.nickname})</span>}
                        </p>
                        <p className="text-[11px] text-slate-400 font-mono">รหัส {s.student_code || '-'}</p>
                      </div>
                    </div>

                    <div className="flex flex-col sm:items-end gap-2.5 w-full sm:w-auto">
                      <div className="grid grid-cols-5 gap-2 w-full sm:w-auto">
                        {STATUS_OPTS.map((opt) => {
                          const isSelected = rec.status === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setStudentStatus(s.student_id, opt.id)}
                              className={`min-h-[44px] sm:min-w-[76px] px-3 py-2.5 rounded-2xl text-sm font-heading font-semibold border transition-all active:scale-95 cursor-pointer ${
                                isSelected
                                  ? `${opt.activeCls} scale-[1.03]`
                                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-sky-50 hover:border-sky-300 hover:text-slate-900'
                              }`}
                            >
                              {opt.short}
                            </button>
                          );
                        })}
                      </div>
                      {rec.status !== 'PRESENT' && (
                        <input
                          type="text"
                          placeholder="ระบุหมายเหตุ (เช่น แม่โทรแจ้งเป็นไข้)..."
                          value={rec.note}
                          onChange={(e) => setStudentNote(s.student_id, e.target.value)}
                          className="w-full sm:w-80 px-3.5 py-2 rounded-xl border border-sky-200 text-xs focus:outline-none focus:border-blue-500"
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        /* Monthly Summary Table */
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-heading font-semibold text-base text-slate-900">ตารางสรุปเวลาเรียนรายเดือน</h2>
              <p className="text-xs text-slate-500">สัญลักษณ์: ✓ มาเรียน | ข ขาด | ป ลาป่วย | ก ลากิจ | ส มาสาย</p>
            </div>
            <input
              type="month"
              value={monthStr}
              onChange={(e) => setMonthStr(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-300 text-sm font-medium"
            />
          </div>

          {monthlyData.summary.length === 0 ? (
            <p className="text-center text-sm text-slate-400 py-10">ยังไม่มีข้อมูลการเช็กชื่อในเดือนนี้</p>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-2.5 sticky left-0 bg-slate-50">เลขที่</th>
                    <th className="py-2.5 px-2.5 sticky left-10 bg-slate-50 min-w-[160px]">ชื่อ-สกุล</th>
                    {monthlyData.dates.map((d) => (
                      <th key={d} className="py-2.5 px-2 text-center font-mono">
                        {d.slice(8, 10)}
                      </th>
                    ))}
                    <th className="py-2.5 px-2 text-center text-emerald-700">มา</th>
                    <th className="py-2.5 px-2 text-center text-rose-700">ขาด</th>
                    <th className="py-2.5 px-2 text-center text-amber-700">ลา</th>
                    <th className="py-2.5 px-2 text-center text-violet-700">สาย</th>
                    <th className="py-2.5 px-2.5 text-right">ร้อยละ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {monthlyData.summary.map((row) => {
                    const lowPct = row.total > 0 && row.percent < 80;
                    return (
                      <tr key={row.student_id} className={lowPct ? 'bg-rose-50/50' : ''}>
                        <td className="py-2.5 px-2.5 text-slate-500">{row.student_no}</td>
                        <td className="py-2.5 px-2.5 font-medium text-slate-900 whitespace-nowrap">{row.full_name}</td>
                        {monthlyData.dates.map((d) => {
                          const st = row.daily[d];
                          const opt = STATUS_OPTS.find((o) => o.id === st);
                          return (
                            <td key={d} className="py-2.5 px-2 text-center font-medium">
                              {opt ? (
                                <span
                                  className={
                                    st === 'PRESENT'
                                      ? 'text-emerald-600'
                                      : st === 'ABSENT'
                                        ? 'text-rose-600 font-bold'
                                        : 'text-amber-600'
                                  }
                                >
                                  {opt.code}
                                </span>
                              ) : (
                                <span className="text-slate-300">-</span>
                              )}
                            </td>
                          );
                        })}
                        <td className="py-2.5 px-2 text-center font-semibold text-emerald-700">{row.present}</td>
                        <td className="py-2.5 px-2 text-center font-semibold text-rose-700">{row.absent}</td>
                        <td className="py-2.5 px-2 text-center text-amber-700">{row.sick + row.leave}</td>
                        <td className="py-2.5 px-2 text-center text-violet-700">{row.late}</td>
                        <td className="py-2.5 px-2.5 text-right font-semibold">
                          <span className={lowPct ? 'text-rose-600 inline-flex items-center gap-1' : 'text-teal-700'}>
                            {lowPct && <AlertTriangle className="w-3 h-3" />}
                            {row.percent}%
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
