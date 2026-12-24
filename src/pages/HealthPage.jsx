import React, { useEffect, useState, useCallback } from 'react';
import { Scale, Utensils, Save, CheckCircle2 } from 'lucide-react';
import { callGasApi } from '../api/gasClient';
import { useApp } from '../context/AppContext';
import { evaluateChildGrowth, growthBadgeClass } from '../utils/healthScoring';

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function HealthPage() {
  const { accessibleClassrooms, selectedYearId, selectedTerm, selectedClassId, setSelectedClassId, showToast } = useApp();
  const [tab, setTab] = useState('growth'); // 'growth' | 'lunch'
  const [round, setRound] = useState('ต้นเทอม');
  const [lunchDate, setLunchDate] = useState(todayIso());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const targetClassId =
    selectedClassId !== 'ALL' ? selectedClassId : accessibleClassrooms[0]?.class_id || '';

  const [students, setStudents] = useState([]);
  const [growthDraft, setGrowthDraft] = useState({});
  const [lunchLogs, setLunchLogs] = useState([]);
  const [lunchForm, setLunchForm] = useState({ student_present_count: 0, lunch_count: 0, milk_count: 0, note: '' });

  const loadData = useCallback(async () => {
    if (!targetClassId) return;
    setLoading(true);
    const [stuRes, healthRes, attRes] = await Promise.all([
      callGasApi('getStudents', { yearId: selectedYearId, classId: targetClassId }),
      callGasApi('getHealthOverview', { yearId: selectedYearId, term: selectedTerm, classId: targetClassId }),
      callGasApi('getAttendanceByDate', { yearId: selectedYearId, date: lunchDate, classId: targetClassId }),
    ]);

    const activeStudents = (stuRes.ok ? stuRes.data : []).filter((s) => s.status === 'STUDYING');
    setStudents(activeStudents);

    const growthRecs = (healthRes.ok ? healthRes.data.growthRecords : []).filter((r) => r.round === round);
    const draft = {};
    activeStudents.forEach((s) => {
      const ex = growthRecs.find((r) => r.student_id === s.student_id);
      draft[s.student_id] = {
        weight_kg: ex?.weight_kg ?? s.weight_kg ?? '',
        height_cm: ex?.height_cm ?? s.height_cm ?? '',
        dental_vision_note: ex?.dental_vision_note || '',
        illness_note: ex?.illness_note || '',
      };
    });
    setGrowthDraft(draft);

    const logs = healthRes.ok ? healthRes.data.lunchMilkLogs || [] : [];
    setLunchLogs(logs);

    const todayLog = logs.find((l) => l.date === lunchDate && l.class_id === targetClassId);
    const attToday = attRes.ok ? attRes.data || [] : [];
    const presentToday =
      attToday.length > 0
        ? attToday.filter((a) => a.status === 'PRESENT' || a.status === 'LATE').length
        : activeStudents.length;

    setLunchForm({
      student_present_count: todayLog ? todayLog.student_present_count : presentToday,
      lunch_count: todayLog ? todayLog.lunch_count : presentToday,
      milk_count: todayLog ? todayLog.milk_count : presentToday,
      note: todayLog?.note || '',
    });

    setLoading(false);
  }, [selectedYearId, selectedTerm, targetClassId, round, lunchDate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const updateDraft = (sid, field, val) => {
    setGrowthDraft((prev) => ({
      ...prev,
      [sid]: { ...(prev[sid] || {}), [field]: val },
    }));
  };

  const handleSaveGrowth = async () => {
    setSaving(true);
    const records = students.map((s) => {
      const d = growthDraft[s.student_id] || {};
      const ev = evaluateChildGrowth(d.weight_kg, d.height_cm, s.dob);
      return {
        student_id: s.student_id,
        measure_date: todayIso(),
        weight_kg: d.weight_kg,
        height_cm: d.height_cm,
        age_months: ev.ageMonths ?? '',
        bmi_status: ev.status,
        dental_vision_note: d.dental_vision_note || '',
        illness_note: d.illness_note || '',
      };
    });
    const res = await callGasApi('saveGrowthBatch', {
      yearId: selectedYearId,
      term: selectedTerm,
      round,
      class_id: targetClassId,
      records,
    });
    setSaving(false);
    if (res.ok) showToast(`บันทึกน้ำหนัก–ส่วนสูง (${round}) ทั้งห้องเรียบร้อยแล้ว`, 'success');
    else showToast(res.error || 'บันทึกไม่สำเร็จ', 'error');
  };

  const handleSaveLunchMilk = async (e) => {
    e.preventDefault();
    const res = await callGasApi('saveLunchMilk', {
      yearId: selectedYearId,
      date: lunchDate,
      term: selectedTerm,
      class_id: targetClassId,
      ...lunchForm,
    });
    if (res.ok) {
      showToast(`บันทึกอาหารกลางวันและนมโรงเรียนวันที่ ${lunchDate} แล้ว`, 'success');
      loadData();
    }
  };

  // Summary stats
  let measured = 0, normal = 0, risk = 0;
  students.forEach((s) => {
    const d = growthDraft[s.student_id] || {};
    const ev = evaluateChildGrowth(d.weight_kg, d.height_cm, s.dob);
    if (ev.status) {
      measured++;
      if (ev.status === 'สมส่วน') normal++;
      else risk++;
    }
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-heading font-bold text-xl text-slate-900">สุขภาพและโภชนาการ</h1>
          <p className="text-sm text-slate-500">ชั่งน้ำหนัก–วัดส่วนสูงประเมินเกณฑ์กรมอนามัย และบันทึกอาหารกลางวัน–นมโรงเรียน</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setTab('growth')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium cursor-pointer ${
              tab === 'growth' ? 'bg-teal-700 text-white' : 'bg-white border border-slate-200 text-slate-600'
            }`}
          >
            <Scale className="w-4 h-4" />
            น้ำหนัก–ส่วนสูง / สุขภาพ
          </button>
          <button
            onClick={() => setTab('lunch')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium cursor-pointer ${
              tab === 'lunch' ? 'bg-teal-700 text-white' : 'bg-white border border-slate-200 text-slate-600'
            }`}
          >
            <Utensils className="w-4 h-4" />
            อาหารกลางวัน / นมโรงเรียน
          </button>
        </div>
      </div>

      {/* 4 Vibrant Glossy KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="kpi-blue rounded-2xl p-4 text-white flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-white/20 flex items-center justify-center shrink-0"><Scale className="w-5 h-5" /></div>
          <div>
            <p className="text-xs text-sky-100 font-medium">บันทึกน้ำหนัก-ส่วนสูง</p>
            <p className="font-heading font-bold text-xl">{measured}/{students.length} <span className="text-xs font-normal text-sky-100">คน</span></p>
          </div>
        </div>
        <div className="kpi-green rounded-2xl p-4 text-white flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-white/20 flex items-center justify-center shrink-0"><CheckCircle2 className="w-5 h-5" /></div>
          <div>
            <p className="text-xs text-emerald-100 font-medium">เกณฑ์สมส่วน</p>
            <p className="font-heading font-bold text-xl">{normal} <span className="text-xs font-normal text-emerald-100">({measured ? Math.round((normal / measured) * 100) : 0}%)</span></p>
          </div>
        </div>
        <div className="kpi-rose rounded-2xl p-4 text-white flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-white/20 flex items-center justify-center shrink-0"><Scale className="w-5 h-5" /></div>
          <div>
            <p className="text-xs text-rose-100 font-medium">ผอม / ท้วม / อ้วน</p>
            <p className="font-heading font-bold text-xl">{risk} <span className="text-xs font-normal text-rose-100">คน</span></p>
          </div>
        </div>
        <div className="kpi-amber rounded-2xl p-4 text-white flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-white/20 flex items-center justify-center shrink-0"><Utensils className="w-5 h-5" /></div>
          <div>
            <p className="text-xs text-amber-100 font-medium">บันทึกอาหาร-นมแล้ว</p>
            <p className="font-heading font-bold text-xl">{lunchLogs.length} <span className="text-xs font-normal text-amber-100">วัน</span></p>
          </div>
        </div>
      </div>

      {tab === 'growth' ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={targetClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="px-3 py-2 rounded-xl border border-teal-300 bg-teal-50 text-teal-900 text-sm font-medium"
              >
                {accessibleClassrooms.map((c) => (
                  <option key={c.class_id} value={c.class_id}>
                    {c.grade_name}/{c.room_name}
                  </option>
                ))}
              </select>
              <select
                value={round}
                onChange={(e) => setRound(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm font-medium"
              >
                <option value="ต้นเทอม">รอบที่ 1 (ต้นเทอม)</option>
                <option value="ปลายเทอม">รอบที่ 2 (ปลายเทอม)</option>
              </select>
            </div>
            <button
              onClick={handleSaveGrowth}
              disabled={saving || students.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium cursor-pointer disabled:opacity-40"
            >
              <Save className="w-4 h-4" />
              {saving ? 'กำลังบันทึก...' : 'บันทึกทั้งห้อง'}
            </button>
          </div>

          {loading ? (
            <p className="text-center text-sm text-slate-400 py-8">กำลังโหลดข้อมูล...</p>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-slate-600 text-xs border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3">เลขที่</th>
                    <th className="py-2.5 px-3">ชื่อ-นามสกุล</th>
                    <th className="py-2.5 px-2 w-24">น้ำหนัก (กก.)</th>
                    <th className="py-2.5 px-2 w-24">ส่วนสูง (ซม.)</th>
                    <th className="py-2.5 px-3 text-center">BMI / แปลผล</th>
                    <th className="py-2.5 px-3">ตรวจสุขภาพ (ฟัน/ตา/เหา)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {students.map((s) => {
                    const d = growthDraft[s.student_id] || {};
                    const ev = evaluateChildGrowth(d.weight_kg, d.height_cm, s.dob);
                    return (
                      <tr key={s.student_id}>
                        <td className="py-2.5 px-3 text-slate-500">{s.student_no}</td>
                        <td className="py-2.5 px-3 font-medium whitespace-nowrap">
                          {s.prefix}
                          {s.first_name} {s.last_name}
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="number"
                            step="0.1"
                            value={d.weight_kg}
                            onChange={(e) => updateDraft(s.student_id, 'weight_kg', e.target.value)}
                            className="w-20 px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm text-center"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="number"
                            step="0.1"
                            value={d.height_cm}
                            onChange={(e) => updateDraft(s.student_id, 'height_cm', e.target.value)}
                            className="w-20 px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm text-center"
                          />
                        </td>
                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                          {ev.status ? (
                            <span
                              className={`inline-flex items-center justify-between gap-2 min-w-[144px] px-3 py-1.5 rounded-full text-xs font-heading font-bold shadow-sm transition-transform hover:scale-105 ${
                                ev.status === 'สมส่วน'
                                  ? 'btn-glossy-green'
                                  : ev.status === 'อ้วน' || ev.status === 'ผอม'
                                    ? 'btn-glossy-rose'
                                    : 'btn-glossy-amber'
                              }`}
                            >
                              <span className="inline-flex items-center gap-1.5">
                                <span className="w-4 h-4 rounded-full bg-white/25 flex items-center justify-center text-[10px]">
                                  {ev.status === 'สมส่วน' ? '✓' : ev.status === 'อ้วน' || ev.status === 'ผอม' ? '!' : '▲'}
                                </span>
                                {ev.status}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-white/90 text-slate-800 font-mono text-[11px] font-bold">
                                {ev.bmi}
                              </span>
                            </span>
                          ) : (
                            <span className="text-xs text-slate-300">-</span>
                          )}
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            placeholder="ปกติ / ฟันผุ / สายตาสั้น..."
                            value={d.dental_vision_note || ''}
                            onChange={(e) => updateDraft(s.student_id, 'dental_vision_note', e.target.value)}
                            className="w-full min-w-[160px] px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <form onSubmit={handleSaveLunchMilk} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <h2 className="font-heading font-semibold text-base text-slate-900">บันทึกอาหารกลางวันและนมโรงเรียนรายวัน</h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">วันที่</label>
                <input
                  type="date"
                  value={lunchDate}
                  onChange={(e) => setLunchDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ห้องเรียน</label>
                <select
                  value={targetClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-teal-300 bg-teal-50 text-teal-900 text-sm font-medium"
                >
                  {accessibleClassrooms.map((c) => (
                    <option key={c.class_id} value={c.class_id}>
                      {c.grade_name}/{c.room_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">มาเรียน (คน)</label>
                <input
                  type="number"
                  value={lunchForm.student_present_count}
                  onChange={(e) => setLunchForm({ ...lunchForm, student_present_count: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-center"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">รับอาหาร (คน)</label>
                <input
                  type="number"
                  value={lunchForm.lunch_count}
                  onChange={(e) => setLunchForm({ ...lunchForm, lunch_count: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-center"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ดื่มนม (กล่อง/ถุง)</label>
                <input
                  type="number"
                  value={lunchForm.milk_count}
                  onChange={(e) => setLunchForm({ ...lunchForm, milk_count: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-center"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">หมายเหตุ (เมนูอาหาร / นม UHT-พาสเจอร์ไรส์)</label>
              <input
                type="text"
                value={lunchForm.note}
                onChange={(e) => setLunchForm({ ...lunchForm, note: e.target.value })}
                placeholder="เช่น ข้าวมันไก่ + นมพาสเจอร์ไรส์"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              ยืนยันยอดวันนี้
            </button>
          </form>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h2 className="font-heading font-semibold text-base text-slate-900">ประวัติการบันทึกล่าสุด</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-y border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2 px-2.5">วันที่</th>
                    <th className="py-2 px-2 text-center">มาเรียน</th>
                    <th className="py-2 px-2 text-center">อาหารกลางวัน</th>
                    <th className="py-2 px-2 text-center">นมโรงเรียน</th>
                    <th className="py-2 px-2.5">หมายเหตุ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lunchLogs.slice(0, 15).map((l) => (
                    <tr key={l.log_id}>
                      <td className="py-2 px-2.5 font-mono">{l.date}</td>
                      <td className="py-2 px-2 text-center">{l.student_present_count}</td>
                      <td className="py-2 px-2 text-center font-semibold text-teal-700">{l.lunch_count}</td>
                      <td className="py-2 px-2 text-center font-semibold text-amber-700">{l.milk_count}</td>
                      <td className="py-2 px-2.5 text-slate-500 truncate max-w-[140px]">{l.note || '-'}</td>
                    </tr>
                  ))}
                  {lunchLogs.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-400">
                        ยังไม่มีประวัติการบันทึก
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
