import React, { useEffect, useState, useCallback } from 'react';
import {
  Home,
  ShieldAlert,
  ClipboardList,
  Award,
  MapPin,
  Camera,
  CheckCircle2,
  Clock,
  Plus,
  Trash2,
  X,
  Navigation,
  Sparkles,
} from 'lucide-react';
import { callGasApi } from '../api/gasClient';
import { useApp } from '../context/AppContext';
import { SDQ_QUESTIONS, SDQ_DOMAIN_META, evaluateSdq } from '../utils/sdqScoring';
import { compressImageFile } from '../utils/imageCompress';

const TABS = [
  { id: 'visits', label: 'เยี่ยมบ้านนักเรียน', icon: Home },
  { id: 'screening', label: 'คัดกรอง 5 ด้าน', icon: ShieldAlert },
  { id: 'sdq', label: 'แบบประเมิน SDQ (25 ข้อ)', icon: ClipboardList },
  { id: 'scholarships', label: 'ทุนการศึกษา/ช่วยเหลือ', icon: Award },
];

const SCREEN_DIMS = [
  { key: 'screen_learning', label: 'ด้านการเรียน' },
  { key: 'screen_health', label: 'ด้านสุขภาพ' },
  { key: 'screen_econ', label: 'ด้านเศรษฐกิจ/ยากจน' },
  { key: 'screen_family', label: 'ด้านครอบครัว/คุ้มครอง' },
  { key: 'screen_behavior', label: 'ด้านพฤติกรรม/อารมณ์' },
];

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getVisitPhotos(v) {
  const urls = [];
  if (Array.isArray(v?.photo_data_urls)) urls.push(...v.photo_data_urls);
  if (Array.isArray(v?.photo_drive_ids)) {
    v.photo_drive_ids.forEach((id) => urls.push(`https://drive.google.com/thumbnail?id=${id}&sz=w500`));
  }
  return urls;
}

export default function CarePage() {
  const { classrooms, currentUser, selectedYearId, selectedTerm, selectedClassId, showToast } = useApp();
  const [activeTab, setActiveTab] = useState('visits');
  const [loading, setLoading] = useState(true);
  const [students, setStudents] = useState([]);
  const [homeVisits, setHomeVisits] = useState([]);
  const [screenings, setScreenings] = useState([]);
  const [scholarships, setScholarships] = useState([]);

  // Modals
  const [visitModal, setVisitModal] = useState(null);
  const [screenModal, setScreenModal] = useState(null);
  const [sdqModal, setSdqModal] = useState(null);
  const [schModal, setSchModal] = useState(null);
  const [gettingGps, setGettingGps] = useState(false);

  const isExec = currentUser?.role === 'ADMIN' || currentUser?.role === 'EXECUTIVE';

  const loadAll = useCallback(async () => {
    setLoading(true);
    const [stuRes, careRes] = await Promise.all([
      callGasApi('getStudents', { yearId: selectedYearId, classId: selectedClassId }),
      callGasApi('getCareOverview', { yearId: selectedYearId, term: selectedTerm, classId: selectedClassId }),
    ]);
    setStudents((stuRes.ok ? stuRes.data : []).filter((s) => s.status === 'STUDYING'));
    if (careRes.ok && careRes.data) {
      setHomeVisits(careRes.data.homeVisits || []);
      setScreenings(careRes.data.screenings || []);
      setScholarships(careRes.data.scholarships || []);
    }
    setLoading(false);
  }, [selectedYearId, selectedTerm, selectedClassId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const getClassLabel = (cid) => {
    const c = classrooms.find((x) => x.class_id === cid);
    return c ? `${c.grade_name}/${c.room_name}` : cid || '-';
  };

  // KPI calculations
  const visitedCount = students.filter((s) => homeVisits.some((v) => v.student_id === s.student_id)).length;
  const visitedPct = students.length > 0 ? Math.round((visitedCount / students.length) * 100) : 0;
  const screenedCount = students.filter((s) => screenings.some((sc) => sc.student_id === s.student_id)).length;
  const riskCount = screenings.filter((sc) => sc.overall_group === 'เสี่ยง' || sc.overall_group === 'มีปัญหา').length;

  // --- Home Visit Handlers ---
  const openVisitModal = (stu) => {
    const existing = homeVisits.find((v) => v.student_id === stu.student_id);
    setVisitModal({
      student: stu,
      visit_id: existing?.visit_id || '',
      term: selectedTerm,
      student_id: stu.student_id,
      class_id: stu.class_id,
      visit_date: existing?.visit_date || todayIso(),
      living_condition: existing?.living_condition || 'อาศัยอยู่กับบิดา-มารดา สภาพบ้านมั่นคงแข็งแรง',
      travel_mode: existing?.travel_mode || 'ผู้ปกครองรับ-ส่ง',
      needs_help: existing?.needs_help || 'ไม่มีความต้องการพิเศษ',
      summary: existing?.summary || '',
      lat: existing?.lat || stu.lat || '',
      lng: existing?.lng || stu.lng || '',
      photo_drive_ids: existing?.photo_drive_ids || [],
      photo_data_urls: existing?.photo_data_urls || [],
      photo_base64_list: [],
      approved_by: existing?.approved_by || '',
    });
  };

  const handleGetGps = () => {
    if (!navigator.geolocation) {
      showToast('อุปกรณ์นี้ไม่รองรับการดึงพิกัด GPS', 'error');
      return;
    }
    setGettingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setVisitModal((prev) => ({
          ...prev,
          lat: pos.coords.latitude.toFixed(6),
          lng: pos.coords.longitude.toFixed(6),
        }));
        setGettingGps(false);
        showToast('ดึงพิกัด GPS ปัจจุบันสำเร็จ', 'success');
      },
      () => {
        setGettingGps(false);
        showToast('ไม่สามารถดึงพิกัดได้ กรุณาอนุญาตการเข้าถึงตำแหน่ง', 'error');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleVisitPhotos = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const compressedList = [];
    for (const f of files.slice(0, 4)) {
      const c = await compressImageFile(f, 1000, 0.78);
      compressedList.push(c);
    }
    setVisitModal((prev) => ({
      ...prev,
      photo_base64_list: [...(prev.photo_base64_list || []), ...compressedList],
    }));
  };

  const handleSaveVisit = async (e) => {
    e.preventDefault();
    const { student, ...visitPayload } = visitModal;
    const res = await callGasApi('saveHomeVisit', { yearId: selectedYearId, visit: visitPayload });
    if (res.ok) {
      showToast(`บันทึกการเยี่ยมบ้าน ${student.first_name} เรียบร้อยแล้ว`, 'success');
      setVisitModal(null);
      loadAll();
    } else {
      showToast(res.error || 'บันทึกไม่สำเร็จ', 'error');
    }
  };

  const handleApproveVisit = async (visitId) => {
    const res = await callGasApi('approveHomeVisit', { yearId: selectedYearId, visitId });
    if (res.ok) {
      showToast('ผู้บริหารรับทราบ/อนุมัติบันทึกเยี่ยมบ้านแล้ว', 'success');
      loadAll();
    }
  };

  // --- Screening 5 Dimensions Handlers ---
  const openScreenModal = (stu) => {
    const ex = screenings.find((x) => x.student_id === stu.student_id);
    setScreenModal({
      student: stu,
      screen_id: ex?.screen_id || '',
      term: selectedTerm,
      student_id: stu.student_id,
      class_id: stu.class_id,
      screen_learning: ex?.screen_learning || 'ปกติ',
      screen_health: ex?.screen_health || 'ปกติ',
      screen_econ: ex?.screen_econ || 'ปกติ',
      screen_family: ex?.screen_family || 'ปกติ',
      screen_behavior: ex?.screen_behavior || 'ปกติ',
      overall_group: ex?.overall_group || 'ปกติ',
      sdq_answers: ex?.sdq_answers || {},
      sdq_total_score: ex?.sdq_total_score ?? '',
      sdq_result: ex?.sdq_result || '',
    });
  };

  const updateScreenDim = (key, val) => {
    setScreenModal((prev) => {
      const next = { ...prev, [key]: val };
      const vals = SCREEN_DIMS.map((d) => next[d.key]);
      if (vals.includes('มีปัญหา')) next.overall_group = 'มีปัญหา';
      else if (vals.includes('เสี่ยง')) next.overall_group = 'เสี่ยง';
      else if (next.overall_group !== 'ความสามารถพิเศษ') next.overall_group = 'ปกติ';
      return next;
    });
  };

  const handleSaveScreening = async (e) => {
    e.preventDefault();
    const { student, ...record } = screenModal;
    const res = await callGasApi('saveScreeningSdq', { yearId: selectedYearId, record });
    if (res.ok) {
      showToast(`บันทึกผลคัดกรอง ${student.first_name} เรียบร้อยแล้ว`, 'success');
      setScreenModal(null);
      loadAll();
    }
  };

  // --- SDQ 25-Item Handlers ---
  const openSdqModal = (stu) => {
    const ex = screenings.find((x) => x.student_id === stu.student_id);
    setSdqModal({
      student: stu,
      baseRecord: ex || {
        term: selectedTerm,
        student_id: stu.student_id,
        class_id: stu.class_id,
        screen_learning: 'ปกติ',
        screen_health: 'ปกติ',
        screen_econ: 'ปกติ',
        screen_family: 'ปกติ',
        screen_behavior: 'ปกติ',
        overall_group: 'ปกติ',
      },
      answers: { ...(ex?.sdq_answers || {}) },
    });
  };

  const fillDefaultNormalSdq = () => {
    const next = {};
    SDQ_QUESTIONS.forEach((q) => {
      next[q.id] = q.domain === 'prosocial' || q.reverse ? 2 : 0;
    });
    setSdqModal((prev) => ({ ...prev, answers: next }));
  };

  const handleSaveSdq = async () => {
    const evalRes = evaluateSdq(sdqModal.answers);
    if (evalRes.answeredCount < 25) {
      showToast(`กรุณาประเมินให้ครบทั้ง 25 ข้อ (ตอบแล้ว ${evalRes.answeredCount}/25 ข้อ)`, 'error');
      return;
    }
    const record = {
      ...sdqModal.baseRecord,
      term: selectedTerm,
      student_id: sdqModal.student.student_id,
      class_id: sdqModal.student.class_id,
      sdq_answers: sdqModal.answers,
      sdq_total_score: evalRes.totalDifficulties,
      sdq_result: evalRes.overallResult,
    };
    const res = await callGasApi('saveScreeningSdq', { yearId: selectedYearId, record });
    if (res.ok) {
      showToast(`บันทึกผล SDQ ${sdqModal.student.first_name} (${evalRes.overallResult}) สำเร็จ`, 'success');
      setSdqModal(null);
      loadAll();
    }
  };

  // --- Scholarship Handlers ---
  const handleSaveScholarship = async (e) => {
    e.preventDefault();
    const stu = students.find((s) => s.student_id === schModal.student_id);
    const payload = { ...schModal, class_id: stu?.class_id || schModal.class_id };
    const res = await callGasApi('saveScholarship', { yearId: selectedYearId, item: payload });
    if (res.ok) {
      showToast('บันทึกข้อมูลทุนการศึกษา/แผนช่วยเหลือแล้ว', 'success');
      setSchModal(null);
      loadAll();
    }
  };

  const handleDeleteScholarship = async (itemId) => {
    if (!window.confirm('ยืนยันการลบรายการนี้?')) return;
    const res = await callGasApi('deleteScholarship', { yearId: selectedYearId, itemId });
    if (res.ok) {
      showToast('ลบรายการแล้ว', 'info');
      loadAll();
    }
  };

  const badgeColor = (status) => {
    if (status === 'มีปัญหา') return 'bg-rose-100 text-rose-800 border-rose-200';
    if (status === 'เสี่ยง') return 'bg-amber-100 text-amber-800 border-amber-200';
    if (status === 'ความสามารถพิเศษ') return 'bg-indigo-100 text-indigo-800 border-indigo-200';
    return 'bg-emerald-100 text-emerald-800 border-emerald-200';
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-heading font-bold text-xl text-slate-900">ระบบดูแลช่วยเหลือนักเรียน</h1>
        <p className="text-sm text-slate-500">
          ปีการศึกษา {selectedYearId} ภาคเรียนที่ {selectedTerm} • บันทึกเยี่ยมบ้าน คัดกรอง 5 ด้าน แบบประเมิน SDQ และทุนการศึกษา
        </p>
      </div>

      {/* 4 Vibrant Glossy KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="kpi-green rounded-2xl p-4 text-white flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-white/20 flex items-center justify-center shrink-0"><Home className="w-5 h-5" /></div>
          <div>
            <p className="text-xs text-emerald-100 font-medium">เยี่ยมบ้านแล้ว</p>
            <p className="font-heading font-bold text-xl">{visitedCount}/{students.length} <span className="text-xs font-normal text-emerald-100">({visitedPct}%)</span></p>
          </div>
        </div>
        <div className="kpi-blue rounded-2xl p-4 text-white flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-white/20 flex items-center justify-center shrink-0"><ClipboardList className="w-5 h-5" /></div>
          <div>
            <p className="text-xs text-sky-100 font-medium">คัดกรอง / SDQ แล้ว</p>
            <p className="font-heading font-bold text-xl">{screenedCount}/{students.length} <span className="text-xs font-normal text-sky-100">คน</span></p>
          </div>
        </div>
        <div className="kpi-rose rounded-2xl p-4 text-white flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-white/20 flex items-center justify-center shrink-0"><ShieldAlert className="w-5 h-5" /></div>
          <div>
            <p className="text-xs text-rose-100 font-medium">กลุ่มเสี่ยง / มีปัญหา</p>
            <p className="font-heading font-bold text-xl">{riskCount} <span className="text-xs font-normal text-rose-100">คน</span></p>
          </div>
        </div>
        <div className="kpi-amber rounded-2xl p-4 text-white flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-white/20 flex items-center justify-center shrink-0"><Award className="w-5 h-5" /></div>
          <div>
            <p className="text-xs text-amber-100 font-medium">รายการทุนและช่วยเหลือ</p>
            <p className="font-heading font-bold text-xl">{scholarships.length} <span className="text-xs font-normal text-amber-100">รายการ</span></p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-heading font-medium whitespace-nowrap cursor-pointer ${
                active ? 'btn-glossy-blue' : 'bg-white border border-sky-100 text-slate-600 shadow-2xs hover:bg-sky-50'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-400">
          กำลังโหลดข้อมูลระบบดูแลช่วยเหลือ...
        </div>
      ) : (
        <>
          {/* TAB 1: HOME VISITS */}
          {activeTab === 'visits' && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-slate-600 text-xs border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-3">เลขที่</th>
                      <th className="py-3 px-3">ชื่อ-นามสกุล</th>
                      <th className="py-3 px-3">ชั้น/ห้อง</th>
                      <th className="py-3 px-3">สถานะเยี่ยมบ้าน</th>
                      <th className="py-3 px-3 hidden md:table-cell">รูป / พิกัด GPS</th>
                      <th className="py-3 px-3 text-right">ดำเนินการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {students.map((s) => {
                      const v = homeVisits.find((x) => x.student_id === s.student_id);
                      const photos = getVisitPhotos(v);
                      return (
                        <tr key={s.student_id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-3 text-slate-500">{s.student_no}</td>
                          <td className="py-3 px-3 font-medium text-slate-900">
                            {s.prefix}
                            {s.first_name} {s.last_name}
                          </td>
                          <td className="py-3 px-3 text-xs text-slate-600">{getClassLabel(s.class_id)}</td>
                          <td className="py-3 px-3">
                            {v ? (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-medium">
                                  <CheckCircle2 className="w-3.5 h-3.5" /> เยี่ยมแล้ว ({v.visit_date})
                                </span>
                                {v.approved_by && (
                                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                                    ผอ.รับทราบแล้ว
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-500">
                                <Clock className="w-3.5 h-3.5" /> ยังไม่เยี่ยม
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 hidden md:table-cell text-xs text-slate-500">
                            {v ? (
                              <div className="flex items-center gap-2">
                                <span>{photos.length} รูป</span>
                                {v.lat && v.lng && (
                                  <a
                                    href={`https://www.google.com/maps?q=${v.lat},${v.lng}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-0.5 text-teal-700 hover:underline"
                                  >
                                    <MapPin className="w-3.5 h-3.5" /> แผนที่
                                  </a>
                                )}
                              </div>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap space-x-1.5">
                            {isExec && v && !v.approved_by && (
                              <button
                                onClick={() => handleApproveVisit(v.visit_id)}
                                className="px-2.5 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-xs font-medium cursor-pointer"
                              >
                                รับทราบ
                              </button>
                            )}
                            <button
                              onClick={() => openVisitModal(s)}
                              className="px-3 py-1.5 rounded-lg bg-teal-50 text-teal-800 hover:bg-teal-100 text-xs font-medium cursor-pointer"
                            >
                              {v ? 'ดู / แก้ไข' : 'บันทึกเยี่ยมบ้าน'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {students.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-sm text-slate-400">
                          ยังไม่มีรายชื่อนักเรียนในห้องนี้
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 2: SCREENING 5 DIMENSIONS */}
          {activeTab === 'screening' && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-slate-600 text-xs border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-3">ชื่อ-นามสกุล</th>
                      <th className="py-3 px-2 text-center">เรียน</th>
                      <th className="py-3 px-2 text-center">สุขภาพ</th>
                      <th className="py-3 px-2 text-center">เศรษฐกิจ</th>
                      <th className="py-3 px-2 text-center">ครอบครัว</th>
                      <th className="py-3 px-2 text-center">พฤติกรรม</th>
                      <th className="py-3 px-3 text-center">สรุปกลุ่ม</th>
                      <th className="py-3 px-3 text-right">ประเมิน</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {students.map((s) => {
                      const sc = screenings.find((x) => x.student_id === s.student_id);
                      return (
                        <tr key={s.student_id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-3 font-medium text-slate-900 whitespace-nowrap">
                            {s.prefix}
                            {s.first_name} {s.last_name}
                          </td>
                          {SCREEN_DIMS.map((d) => (
                            <td key={d.key} className="py-3 px-2 text-center text-xs">
                              {sc ? (
                                <span className={`px-2 py-0.5 rounded-full border ${badgeColor(sc[d.key])}`}>{sc[d.key]}</span>
                              ) : (
                                <span className="text-slate-300">-</span>
                              )}
                            </td>
                          ))}
                          <td className="py-3 px-3 text-center">
                            {sc ? (
                              <span className={`text-xs px-2.5 py-0.5 rounded-full font-semibold border ${badgeColor(sc.overall_group)}`}>
                                {sc.overall_group}
                              </span>
                            ) : (
                              <span className="text-xs text-slate-400">ยังไม่คัดกรอง</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <button
                              onClick={() => openScreenModal(s)}
                              className="px-3 py-1.5 rounded-lg bg-teal-50 text-teal-800 hover:bg-teal-100 text-xs font-medium cursor-pointer"
                            >
                              คัดกรอง
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: SDQ 25 QUESTIONS */}
          {activeTab === 'sdq' && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-slate-600 text-xs border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-3">เลขที่</th>
                      <th className="py-3 px-3">ชื่อ-นามสกุล</th>
                      <th className="py-3 px-3">ชั้น/ห้อง</th>
                      <th className="py-3 px-3 text-center">คะแนนรวมปัญหา (0–40)</th>
                      <th className="py-3 px-3 text-center">ผลแปลความหมาย SDQ</th>
                      <th className="py-3 px-3 text-right">ทำแบบประเมิน</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {students.map((s) => {
                      const sc = screenings.find((x) => x.student_id === s.student_id);
                      const hasSdq = sc && sc.sdq_result;
                      return (
                        <tr key={s.student_id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-3 text-slate-500">{s.student_no}</td>
                          <td className="py-3 px-3 font-medium text-slate-900">
                            {s.prefix}
                            {s.first_name} {s.last_name}
                          </td>
                          <td className="py-3 px-3 text-xs text-slate-600">{getClassLabel(s.class_id)}</td>
                          <td className="py-3 px-3 text-center font-heading font-bold text-slate-800">
                            {hasSdq ? sc.sdq_total_score : '-'}
                          </td>
                          <td className="py-3 px-3 text-center">
                            {hasSdq ? (
                              <span className={`text-xs px-2.5 py-0.5 rounded-full font-semibold border ${badgeColor(sc.sdq_result)}`}>
                                {sc.sdq_result}
                              </span>
                            ) : (
                              <span className="text-xs text-slate-400">ยังไม่ประเมิน</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <button
                              onClick={() => openSdqModal(s)}
                              className="px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-xs font-medium cursor-pointer"
                            >
                              {hasSdq ? 'ดู / ประเมินใหม่' : 'เริ่มประเมิน SDQ'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: SCHOLARSHIPS & SUPPORT */}
          {activeTab === 'scholarships' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-heading font-semibold text-base text-slate-900">ทะเบียนทุนการศึกษาและการส่งต่อช่วยเหลือ</h2>
                  <p className="text-xs text-slate-500">บันทึกทุน กสศ. ทุนปัจจัยพื้นฐานยากจน และแผนติดตามดูแลนักเรียน</p>
                </div>
                <button
                  onClick={() =>
                    setSchModal({
                      student_id: students[0]?.student_id || '',
                      scholarship_name: 'ทุนเสมอภาค (กสศ.)',
                      amount: 3000,
                      received_date: todayIso(),
                      support_plan: '',
                      follow_up_note: '',
                    })
                  }
                  disabled={students.length === 0}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 text-white text-sm font-medium hover:bg-teal-800 cursor-pointer disabled:opacity-40"
                >
                  <Plus className="w-4 h-4" />
                  เพิ่มรายการทุน/ช่วยเหลือ
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-slate-600 text-xs border-y border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">นักเรียน</th>
                      <th className="py-2.5 px-3">ชื่อทุน / ประเภทการช่วยเหลือ</th>
                      <th className="py-2.5 px-3 text-right">จำนวนเงิน (บาท)</th>
                      <th className="py-2.5 px-3">วันที่รับ</th>
                      <th className="py-2.5 px-3">แผนช่วยเหลือ/ติดตามผล</th>
                      <th className="py-2.5 px-3 text-right">ลบ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {scholarships.map((it) => {
                      const stu = students.find((s) => s.student_id === it.student_id);
                      return (
                        <tr key={it.item_id}>
                          <td className="py-3 px-3 font-medium text-slate-900">
                            {stu ? `${stu.prefix}${stu.first_name} ${stu.last_name}` : it.student_id}
                          </td>
                          <td className="py-3 px-3 text-teal-800 font-medium">{it.scholarship_name}</td>
                          <td className="py-3 px-3 text-right font-mono">{Number(it.amount || 0).toLocaleString()}</td>
                          <td className="py-3 px-3 text-xs text-slate-500">{it.received_date}</td>
                          <td className="py-3 px-3 text-xs text-slate-600 max-w-xs">
                            {it.support_plan || '-'} {it.follow_up_note && `(${it.follow_up_note})`}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <button
                              onClick={() => handleDeleteScholarship(it.item_id)}
                              className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {scholarships.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-sm text-slate-400">
                          ยังไม่มีรายการทุนการศึกษาหรือแผนช่วยเหลือ
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* MODAL 1: HOME VISIT */}
      {visitModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveVisit} className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-heading font-semibold text-base text-slate-900">
                  บันทึกเยี่ยมบ้าน: {visitModal.student.prefix}
                  {visitModal.student.first_name} {visitModal.student.last_name}
                </h3>
                <p className="text-xs text-slate-500">{getClassLabel(visitModal.class_id)} • ภาคเรียนที่ {selectedTerm}</p>
              </div>
              <button type="button" onClick={() => setVisitModal(null)} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">วันที่เยี่ยมบ้าน</label>
                  <input
                    type="date"
                    required
                    value={visitModal.visit_date}
                    onChange={(e) => setVisitModal({ ...visitModal, visit_date: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">การเดินทางมาโรงเรียน</label>
                  <select
                    value={visitModal.travel_mode}
                    onChange={(e) => setVisitModal({ ...visitModal, travel_mode: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  >
                    <option value="ผู้ปกครองรับ-ส่ง">ผู้ปกครองรับ-ส่ง</option>
                    <option value="เดินเท้า">เดินเท้า</option>
                    <option value="รถจักรยาน/จักรยานยนต์">รถจักรยาน/จักรยานยนต์</option>
                    <option value="รถรับส่งนักเรียน">รถรับส่งนักเรียน</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">สภาพบ้านและความเป็นอยู่</label>
                <input
                  type="text"
                  value={visitModal.living_condition}
                  onChange={(e) => setVisitModal({ ...visitModal, living_condition: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ความต้องการความช่วยเหลือ</label>
                <input
                  type="text"
                  value={visitModal.needs_help}
                  onChange={(e) => setVisitModal({ ...visitModal, needs_help: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">สรุปผลการเยี่ยมบ้าน / ข้อเสนอแนะ</label>
                <textarea
                  rows={3}
                  value={visitModal.summary}
                  onChange={(e) => setVisitModal({ ...visitModal, summary: e.target.value })}
                  placeholder="บันทึกรายละเอียดที่ได้พูดคุยกับผู้ปกครอง..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              {/* GPS Location */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-700 flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-teal-700" /> พิกัด GPS บ้านนักเรียน
                  </span>
                  <button
                    type="button"
                    onClick={handleGetGps}
                    disabled={gettingGps}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 cursor-pointer"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    {gettingGps ? 'กำลังจับพิกัด...' : 'ดึงพิกัด GPS ปัจจุบัน'}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    placeholder="Latitude"
                    value={visitModal.lat}
                    onChange={(e) => setVisitModal({ ...visitModal, lat: e.target.value })}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-mono bg-white"
                  />
                  <input
                    placeholder="Longitude"
                    value={visitModal.lng}
                    onChange={(e) => setVisitModal({ ...visitModal, lng: e.target.value })}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-mono bg-white"
                  />
                </div>
              </div>

              {/* Multi-Photo Upload */}
              <div className="space-y-2">
                <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-teal-300 bg-teal-50 text-teal-800 text-xs font-medium cursor-pointer hover:bg-teal-100">
                  <Camera className="w-4 h-4" />
                  ถ่ายรูป / เลือกรูปภาพเยี่ยมบ้าน (ย่อขนาดอัตโนมัติลง Google Drive)
                  <input type="file" accept="image/*" multiple capture="environment" onChange={handleVisitPhotos} className="hidden" />
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                  {[...getVisitPhotos(visitModal), ...(visitModal.photo_base64_list || [])].map((src, i) => (
                    <img key={i} src={src} alt="" className="w-full h-24 object-cover rounded-xl border border-slate-200" />
                  ))}
                </div>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setVisitModal(null)} className="px-4 py-2 rounded-xl text-sm text-slate-600 cursor-pointer">
                ยกเลิก
              </button>
              <button type="submit" className="px-5 py-2 rounded-xl text-sm font-medium bg-teal-700 hover:bg-teal-800 text-white cursor-pointer">
                บันทึกเยี่ยมบ้าน
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 2: SCREENING 5 DIMENSIONS */}
      {screenModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveScreening} className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-heading font-semibold text-base text-slate-900">
                คัดกรอง 5 ด้าน: {screenModal.student.prefix}
                {screenModal.student.first_name} {screenModal.student.last_name}
              </h3>
              <button type="button" onClick={() => setScreenModal(null)} className="p-1.5 rounded-lg hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3">
              {SCREEN_DIMS.map((d) => (
                <div key={d.key} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50">
                  <span className="text-sm font-medium text-slate-800">{d.label}</span>
                  <div className="flex gap-1.5">
                    {['ปกติ', 'เสี่ยง', 'มีปัญหา'].map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => updateScreenDim(d.key, opt)}
                        className={`px-3 py-1 rounded-lg text-xs font-medium border cursor-pointer ${
                          screenModal[d.key] === opt ? badgeColor(opt) : 'bg-white text-slate-500 border-slate-200'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              <div className="pt-2 border-t border-slate-100">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">สรุปการจัดกลุ่มนักเรียน (คำนวณอัตโนมัติ / ปรับได้)</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {['ปกติ', 'เสี่ยง', 'มีปัญหา', 'ความสามารถพิเศษ'].map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setScreenModal({ ...screenModal, overall_group: g })}
                      className={`py-2 px-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                        screenModal.overall_group === g ? badgeColor(g) : 'bg-white text-slate-500 border-slate-200'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setScreenModal(null)} className="px-4 py-2 rounded-xl text-sm text-slate-600 cursor-pointer">
                ยกเลิก
              </button>
              <button type="submit" className="px-5 py-2 rounded-xl text-sm font-medium bg-teal-700 text-white cursor-pointer">
                บันทึกผลคัดกรอง
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 3: SDQ 25 QUESTIONS */}
      {sdqModal && (() => {
        const evalRes = evaluateSdq(sdqModal.answers);
        return (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-heading font-semibold text-base text-slate-900">
                    แบบประเมิน SDQ (25 ข้อ ฉบับครู): {sdqModal.student.prefix}
                    {sdqModal.student.first_name} {sdqModal.student.last_name}
                  </h3>
                  <p className="text-xs text-slate-500">ตอบแล้ว {evalRes.answeredCount}/25 ข้อ • คำนวณและแปลผลทันที</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={fillDefaultNormalSdq}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-sky-50 hover:bg-sky-100 border border-sky-200 text-[#0d3b7d] text-xs font-semibold cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" /> เติมค่าปกติทั้งหมด
                  </button>
                  <button onClick={() => setSdqModal(null)} className="p-1.5 rounded-lg hover:bg-slate-100">
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Live Score Banner */}
              <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap gap-2">
                  {Object.entries(SDQ_DOMAIN_META).map(([k, meta]) => (
                    <span key={k} className="px-2.5 py-1 rounded-lg bg-white border border-slate-200">
                      {meta.label}: <strong>{evalRes.scores[k]}</strong> ({evalRes.domainResults[k]})
                    </span>
                  ))}
                </div>
                <span className={`px-3 py-1 rounded-full font-semibold border ${badgeColor(evalRes.overallResult)}`}>
                  รวมปัญหา {evalRes.totalDifficulties}/40 → {evalRes.overallResult}
                </span>
              </div>

              <div className="p-5 sm:p-6 overflow-y-auto space-y-2.5 flex-1">
                {SDQ_QUESTIONS.map((q) => (
                  <div key={q.id} className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-3.5 rounded-2xl border border-slate-200/80 hover:bg-sky-50/40 hover:border-sky-200 transition-colors">
                    <p className="text-[15px] text-slate-800 leading-snug">
                      <span className="font-heading font-bold text-blue-700 mr-1.5">{q.id}.</span>
                      {q.text}
                    </p>
                    <div className="grid grid-cols-3 gap-2 shrink-0 w-full md:w-auto">
                      {[
                        { v: 0, l: 'ไม่จริง' },
                        { v: 1, l: 'ค่อนข้างจริง' },
                        { v: 2, l: 'จริงแน่นอน' },
                      ].map((opt) => {
                        const selected = sdqModal.answers[q.id] === opt.v;
                        return (
                          <button
                            key={opt.v}
                            type="button"
                            onClick={() =>
                              setSdqModal((prev) => ({
                                ...prev,
                                answers: { ...prev.answers, [q.id]: opt.v },
                              }))
                            }
                            className={`min-h-[46px] md:min-w-[106px] px-3.5 py-2.5 rounded-xl text-sm font-heading font-semibold border transition-all active:scale-95 cursor-pointer ${
                              selected
                                ? 'btn-glossy-blue border-blue-500 scale-[1.03]'
                                : 'bg-white text-slate-700 border-slate-300 hover:bg-sky-50 hover:border-sky-400 hover:text-[#0d3b7d]'
                            }`}
                          >
                            {opt.l}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
                <button onClick={() => setSdqModal(null)} className="px-5 py-2.5 rounded-full text-sm font-medium text-slate-600 hover:bg-slate-200 cursor-pointer">
                  ยกเลิก
                </button>
                <button
                  onClick={handleSaveSdq}
                  className="px-6 py-2.5 rounded-full btn-glossy-green text-sm font-heading font-semibold cursor-pointer"
                >
                  บันทึกผล SDQ
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL 4: SCHOLARSHIP */}
      {schModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveScholarship} className="bg-white rounded-3xl max-w-md w-full p-6 space-y-3 shadow-2xl">
            <h3 className="font-heading font-semibold text-base text-slate-900">เพิ่มรายการทุนการศึกษา / แผนช่วยเหลือ</h3>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">นักเรียน</label>
              <select
                required
                value={schModal.student_id}
                onChange={(e) => setSchModal({ ...schModal, student_id: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              >
                {students.map((s) => (
                  <option key={s.student_id} value={s.student_id}>
                    {s.prefix}
                    {s.first_name} {s.last_name} ({getClassLabel(s.class_id)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">ชื่อทุน / ประเภทการช่วยเหลือ</label>
              <input
                type="text"
                required
                value={schModal.scholarship_name}
                onChange={(e) => setSchModal({ ...schModal, scholarship_name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">จำนวนเงิน (บาท)</label>
                <input
                  type="number"
                  value={schModal.amount}
                  onChange={(e) => setSchModal({ ...schModal, amount: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">วันที่รับทุน</label>
                <input
                  type="date"
                  value={schModal.received_date}
                  onChange={(e) => setSchModal({ ...schModal, received_date: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">แผนการช่วยเหลือ / ส่งต่อ</label>
              <textarea
                rows={2}
                value={schModal.support_plan}
                onChange={(e) => setSchModal({ ...schModal, support_plan: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setSchModal(null)} className="px-4 py-2 rounded-xl text-sm text-slate-600 cursor-pointer">
                ยกเลิก
              </button>
              <button type="submit" className="px-5 py-2 rounded-xl text-sm font-medium bg-teal-700 text-white cursor-pointer">
                บันทึก
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
