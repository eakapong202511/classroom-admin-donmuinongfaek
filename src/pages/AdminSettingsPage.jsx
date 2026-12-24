import React, { useEffect, useState, useCallback } from 'react';
import {
  Building2,
  Layers,
  UserCog,
  CalendarRange,
  Plus,
  Trash2,
  KeyRound,
  Save,
  CheckCircle2,
  Edit3,
  Upload,
  Link2,
  School,
} from 'lucide-react';
import { callGasApi } from '../api/gasClient';
import { useApp } from '../context/AppContext';
import { resolveSchoolLogoUrl, resizeLogoImage } from '../utils/schoolLogo';

const TABS = [
  { id: 'school', label: 'ข้อมูลโรงเรียน', icon: Building2 },
  { id: 'classrooms', label: 'ระดับชั้นและห้องเรียน', icon: Layers },
  { id: 'teachers', label: 'บัญชีครูและรหัส PIN', icon: UserCog },
  { id: 'years', label: 'ปีการศึกษาและภาคเรียน', icon: CalendarRange },
];

export default function AdminSettingsPage() {
  const { currentUser, showToast, refreshBootstrap } = useApp();
  const [activeTab, setActiveTab] = useState('school');
  const [loading, setLoading] = useState(true);

  const [schoolForm, setSchoolForm] = useState({
    school_name: '',
    school_affiliation: '',
    director_name: '',
    academic_head_name: '',
    logo_url: '',
    logo_drive_id: '',
    logo_data_url: '',
    absence_alert_days: '3',
    enable_conduct_score: 'true',
  });
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [classrooms, setClassrooms] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);

  // Forms for modals/inline creation
  const [classModal, setClassModal] = useState(null);
  const [teacherModal, setTeacherModal] = useState(null);
  const [newYearInput, setNewYearInput] = useState('2570');
  const [rollFrom, setRollFrom] = useState('2569');
  const [rollTo, setRollTo] = useState('2570');
  const [rollPreview, setRollPreview] = useState(null);
  const [rolling, setRolling] = useState(false);

  const isAdmin = currentUser?.role === 'ADMIN';
  const canEditSchool = currentUser?.role === 'ADMIN' || currentUser?.role === 'EXECUTIVE';

  const loadData = useCallback(async () => {
    setLoading(true);
    const res = await callGasApi('getAdminOverview');
    if (res.ok && res.data) {
      setSchoolForm((prev) => ({ ...prev, ...(res.data.schoolInfo || {}) }));
      setClassrooms(res.data.classrooms || []);
      setTeachers(res.data.teachers || []);
      setAcademicYears(res.data.academicYears || []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveSchool = async (e) => {
    e.preventDefault();
    const res = await callGasApi('updateSchoolInfo', schoolForm);
    if (res.ok) {
      showToast('บันทึกข้อมูลโรงเรียนเรียบร้อยแล้ว', 'success');
      await refreshBootstrap();
    } else {
      showToast(res.error || 'เกิดข้อผิดพลาด', 'error');
    }
  };

  const handleUploadLogoFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    try {
      const { dataUrl, mimeType } = await resizeLogoImage(file, 320);
      const res = await callGasApi('uploadSchoolLogo', {
        filename: 'school_logo.' + (mimeType === 'image/png' ? 'png' : 'jpg'),
        base64: dataUrl,
        mimeType,
      });
      if (res.ok) {
        setSchoolForm((prev) => ({
          ...prev,
          logo_data_url: dataUrl,
          logo_drive_id: res.data?.fileId || '',
          logo_url: '',
        }));
        showToast('อัปโหลดโลโก้โรงเรียนเรียบร้อยแล้ว', 'success');
        await refreshBootstrap();
      } else {
        showToast(res.error || 'อัปโหลดโลโก้ไม่สำเร็จ', 'error');
      }
    } catch {
      showToast('ไม่สามารถอ่านไฟล์ภาพได้', 'error');
    } finally {
      setUploadingLogo(false);
      e.target.value = '';
    }
  };

  const handleClearLogo = async () => {
    const next = { ...schoolForm, logo_url: '', logo_drive_id: '', logo_data_url: '' };
    setSchoolForm(next);
    const res = await callGasApi('updateSchoolInfo', { logo_url: '', logo_drive_id: '', logo_data_url: '' });
    if (res.ok) {
      showToast('ลบโลโก้โรงเรียนกลับเป็นไอคอนเริ่มต้นแล้ว', 'info');
      await refreshBootstrap();
    }
  };

  const handleSaveClassroom = async (e) => {
    e.preventDefault();
    const res = await callGasApi('saveClassroom', classModal);
    if (res.ok) {
      showToast('บันทึกข้อมูลห้องเรียนเรียบร้อยแล้ว', 'success');
      setClassModal(null);
      await loadData();
      await refreshBootstrap();
    } else {
      showToast(res.error || 'บันทึกไม่สำเร็จ', 'error');
    }
  };

  const handleDeleteClassroom = async (classId) => {
    if (!window.confirm('ยืนยันการลบห้องเรียนนี้หรือไม่?')) return;
    const res = await callGasApi('deleteClassroom', { classId });
    if (res.ok) {
      showToast('ลบห้องเรียนแล้ว', 'info');
      await loadData();
      await refreshBootstrap();
    }
  };

  const handleSaveTeacher = async (e) => {
    e.preventDefault();
    const res = await callGasApi('saveTeacher', teacherModal);
    if (res.ok) {
      showToast('บันทึกข้อมูลบุคลากรเรียบร้อยแล้ว', 'success');
      setTeacherModal(null);
      await loadData();
      await refreshBootstrap();
    } else {
      showToast(res.error || 'บันทึกไม่สำเร็จ', 'error');
    }
  };

  const handleResetPin = async (teacher) => {
    const newPin = window.prompt(`กำหนดรหัส PIN ใหม่ (4–6 หลัก) สำหรับ ${teacher.prefix}${teacher.full_name}`, '1234');
    if (!newPin) return;
    const res = await callGasApi('resetTeacherPin', { userId: teacher.user_id, newPin });
    if (res.ok) showToast('รีเซ็ตรหัส PIN เรียบร้อยแล้ว', 'success');
    else showToast(res.error || 'รีเซ็ตไม่สำเร็จ', 'error');
  };

  const handleDeleteTeacher = async (teacher) => {
    if (!window.confirm(`ยืนยันการลบบัญชี ${teacher.prefix}${teacher.full_name}?`)) return;
    const res = await callGasApi('deleteTeacher', { userId: teacher.user_id });
    if (res.ok) {
      showToast('ลบบัญชีเรียบร้อยแล้ว', 'info');
      await loadData();
      await refreshBootstrap();
    } else {
      showToast(res.error || 'ลบไม่สำเร็จ', 'error');
    }
  };

  const handleCreateYear = async (e) => {
    e.preventDefault();
    const res = await callGasApi('createAcademicYear', { yearId: newYearInput });
    if (res.ok) {
      showToast(`สร้างฐานข้อมูลปีการศึกษา ${newYearInput} สำเร็จ`, 'success');
      setNewYearInput(String(Number(newYearInput) + 1));
      await loadData();
      await refreshBootstrap();
    } else {
      showToast(res.error || 'ไม่สามารถสร้างปีการศึกษาได้', 'error');
    }
  };

  const handleSetActiveYear = async (yearId, activeTerm) => {
    const res = await callGasApi('setActiveAcademicYear', { yearId, activeTerm });
    if (res.ok) {
      showToast(`ตั้งค่าปีการศึกษาปัจจุบันเป็น ${yearId} ภาคเรียนที่ ${activeTerm}`, 'success');
      await loadData();
      await refreshBootstrap();
    }
  };

  const handlePreviewRollover = async () => {
    const res = await callGasApi('previewRollover', { fromYearId: rollFrom, toYearId: rollTo });
    if (res.ok && res.data) setRollPreview(res.data);
    else showToast(res.error || 'ไม่สามารถตรวจสอบข้อมูลเลื่อนชั้นได้', 'error');
  };

  const handleExecuteRollover = async () => {
    if (!window.confirm(`ยืนยันการเลื่อนชั้นนักเรียนทั้งหมดจากปี ${rollFrom} ไปยังปี ${rollTo} ใช่หรือไม่?`)) return;
    setRolling(true);
    const res = await callGasApi('executeRollover', { fromYearId: rollFrom, toYearId: rollTo });
    setRolling(false);
    if (res.ok) {
      showToast(`เลื่อนชั้นสำเร็จ! เลื่อนชั้น ${res.data.promoted} คน, จบการศึกษา ${res.data.graduated} คน`, 'success');
      setRollPreview(null);
      await loadData();
      await refreshBootstrap();
    } else {
      showToast(res.error || 'เลื่อนชั้นไม่สำเร็จ', 'error');
    }
  };

  const toggleClassAssignment = (classId) => {
    const current = teacherModal.assigned_class_ids || [];
    const exists = current.includes(classId);
    setTeacherModal({
      ...teacherModal,
      assigned_class_ids: exists ? current.filter((id) => id !== classId) : [...current, classId],
    });
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-heading font-bold text-xl text-slate-900">ตั้งค่าระบบโรงเรียน</h1>
        <p className="text-sm text-slate-500">
          จัดการข้อมูลโรงเรียน ระดับชั้น/ห้องเรียน บัญชีครู/รหัส PIN และปีการศึกษา {!isAdmin && '(โหมดดูข้อมูลสำหรับผู้บริหาร)'}
        </p>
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
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap transition-all cursor-pointer ${
                active
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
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
          กำลังโหลดข้อมูล...
        </div>
      ) : (
        <>
          {/* TAB 1: SCHOOL INFO */}
          {activeTab === 'school' && (
            <form onSubmit={handleSaveSchool} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5 max-w-2xl">
              <h2 className="font-heading font-semibold text-base text-slate-900">ข้อมูลพื้นฐาน โลโก้โรงเรียน และบล็อกลงนามเอกสาร A4</h2>

              {/* School Logo Upload / URL Section */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <p className="text-xs font-semibold text-slate-700">ตรา / โลโก้โรงเรียน (แสดงในหน้าเข้าสู่ระบบ แถบเมนู และหัวกระดาษรายงาน A4)</p>
                <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                  <div className="w-20 h-20 rounded-2xl bg-white border border-slate-200 flex items-center justify-center overflow-hidden shrink-0 shadow-xs">
                    {resolveSchoolLogoUrl(schoolForm) ? (
                      <img src={resolveSchoolLogoUrl(schoolForm)} alt="โลโก้โรงเรียน" className="w-full h-full object-contain p-1" />
                    ) : (
                      <School className="w-9 h-9 text-teal-700" />
                    )}
                  </div>
                  <div className="flex-1 space-y-2.5">
                    {canEditSchool && (
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium cursor-pointer">
                          <Upload className="w-3.5 h-3.5" />
                          {uploadingLogo ? 'กำลังอัปโหลด...' : 'อัปโหลดไฟล์ภาพโลโก้'}
                          <input type="file" accept="image/*" onChange={handleUploadLogoFile} disabled={uploadingLogo} className="hidden" />
                        </label>
                        {resolveSchoolLogoUrl(schoolForm) && (
                          <button
                            type="button"
                            onClick={handleClearLogo}
                            className="px-3 py-2 rounded-xl border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 text-xs font-medium cursor-pointer"
                          >
                            ลบโลโก้
                          </button>
                        )}
                      </div>
                    )}
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1 flex items-center gap-1">
                        <Link2 className="w-3 h-3" /> หรือวางลิงก์ภาพโลโก้ (รองรับ URL รูปภาพ และลิงก์แชร์ Google Drive)
                      </label>
                      <input
                        type="url"
                        disabled={!canEditSchool}
                        placeholder="https://... หรือลิงก์แชร์ Google Drive"
                        value={schoolForm.logo_url || ''}
                        onChange={(e) => setSchoolForm({ ...schoolForm, logo_url: e.target.value })}
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs focus:outline-none focus:border-teal-600 disabled:bg-slate-100"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">ชื่อโรงเรียน</label>
                  <input
                    type="text"
                    disabled={!canEditSchool}
                    value={schoolForm.school_name}
                    onChange={(e) => setSchoolForm({ ...schoolForm, school_name: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-teal-600 disabled:bg-slate-50"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">สังกัด / สำนักงานเขตพื้นที่การศึกษา</label>
                  <input
                    type="text"
                    disabled={!canEditSchool}
                    value={schoolForm.school_affiliation}
                    onChange={(e) => setSchoolForm({ ...schoolForm, school_affiliation: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-teal-600 disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ชื่อผู้อำนวยการโรงเรียน (สำหรับลงนาม)</label>
                  <input
                    type="text"
                    disabled={!canEditSchool}
                    value={schoolForm.director_name}
                    onChange={(e) => setSchoolForm({ ...schoolForm, director_name: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-teal-600 disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ชื่อหัวหน้างานวิชาการ (สำหรับลงนาม)</label>
                  <input
                    type="text"
                    disabled={!canEditSchool}
                    value={schoolForm.academic_head_name}
                    onChange={(e) => setSchoolForm({ ...schoolForm, academic_head_name: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-teal-600 disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">แจ้งเตือนเมื่อขาดเรียนติดกัน (วัน)</label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    disabled={!canEditSchool}
                    value={schoolForm.absence_alert_days}
                    onChange={(e) => setSchoolForm({ ...schoolForm, absence_alert_days: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-teal-600 disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ระบบคะแนนความประพฤติ</label>
                  <select
                    disabled={!canEditSchool}
                    value={String(schoolForm.enable_conduct_score)}
                    onChange={(e) => setSchoolForm({ ...schoolForm, enable_conduct_score: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-teal-600 disabled:bg-slate-50"
                  >
                    <option value="true">เปิดใช้งานคะแนนเพิ่ม/หัก</option>
                    <option value="false">บันทึกเฉพาะพฤติกรรม (ไม่ใช้คะแนน)</option>
                  </select>
                </div>
              </div>
              {canEditSchool && (
                <div className="pt-2">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    บันทึกข้อมูลและโลโก้โรงเรียน
                  </button>
                </div>
              )}
            </form>
          )}

          {/* TAB 2: CLASSROOMS */}
          {activeTab === 'classrooms' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <h2 className="font-heading font-semibold text-base text-slate-900">โครงสร้างระดับชั้นและห้องเรียน</h2>
                  <p className="text-xs text-slate-500">เพิ่ม/ลบ/กำหนดลำดับชั้นถัดไปสำหรับการเลื่อนชั้นอัตโนมัติได้อย่างยืดหยุ่น</p>
                </div>
                {isAdmin && (
                  <button
                    onClick={() =>
                      setClassModal({
                        level_order: classrooms.length + 1,
                        grade_name: '',
                        room_name: '1',
                        next_class_id: 'GRADUATED',
                        is_active: true,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 text-white text-sm font-medium hover:bg-teal-800 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    เพิ่มห้องเรียน
                  </button>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-slate-600 text-xs border-y border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">ลำดับ</th>
                      <th className="py-2.5 px-3">ระดับชั้น / ห้อง</th>
                      <th className="py-2.5 px-3">รหัสห้อง</th>
                      <th className="py-2.5 px-3">เลื่อนขึ้นชั้นถัดไป</th>
                      {isAdmin && <th className="py-2.5 px-3 text-right">จัดการ</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {classrooms.map((c) => {
                      const nextCls = classrooms.find((n) => n.class_id === c.next_class_id);
                      return (
                        <tr key={c.class_id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-3 text-slate-500">{c.level_order}</td>
                          <td className="py-3 px-3 font-medium text-slate-900">
                            {c.grade_name}/{c.room_name}
                          </td>
                          <td className="py-3 px-3 font-mono text-xs text-slate-500">{c.class_id}</td>
                          <td className="py-3 px-3">
                            {c.next_class_id === 'GRADUATED' ? (
                              <span className="text-xs px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                                จบการศึกษา
                              </span>
                            ) : (
                              <span className="text-xs text-teal-800">
                                → {nextCls ? `${nextCls.grade_name}/${nextCls.room_name}` : c.next_class_id}
                              </span>
                            )}
                          </td>
                          {isAdmin && (
                            <td className="py-3 px-3 text-right space-x-1">
                              <button
                                onClick={() => setClassModal(c)}
                                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-teal-700 cursor-pointer"
                                title="แก้ไข"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleDeleteClassroom(c.class_id)}
                                className="p-1.5 rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                                title="ลบ"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: TEACHERS */}
          {activeTab === 'teachers' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <h2 className="font-heading font-semibold text-base text-slate-900">บัญชีครู ผู้บริหาร และสิทธิ์ประจำชั้น</h2>
                  <p className="text-xs text-slate-500">กำหนดบทบาท มอบหมายห้องประจำชั้น และรีเซ็ตรหัส PIN ได้ทันที</p>
                </div>
                {isAdmin && (
                  <button
                    onClick={() =>
                      setTeacherModal({
                        prefix: 'นางสาว',
                        full_name: '',
                        position: 'ครูประจำชั้น',
                        role: 'TEACHER',
                        assigned_class_ids: [],
                        pin: '1234',
                        is_active: true,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 text-white text-sm font-medium hover:bg-teal-800 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    เพิ่มบัญชีครู
                  </button>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-slate-600 text-xs border-y border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">ชื่อ-สกุล</th>
                      <th className="py-2.5 px-3">ตำแหน่ง</th>
                      <th className="py-2.5 px-3">บทบาท</th>
                      <th className="py-2.5 px-3">ห้องที่รับผิดชอบ</th>
                      {isAdmin && <th className="py-2.5 px-3 text-right">จัดการ</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {teachers.map((t) => (
                      <tr key={t.user_id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-3 font-medium text-slate-900">
                          {t.prefix}
                          {t.full_name}
                        </td>
                        <td className="py-3 px-3 text-slate-600">{t.position}</td>
                        <td className="py-3 px-3">
                          <span
                            className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                              t.role === 'ADMIN'
                                ? 'bg-amber-100 text-amber-800'
                                : t.role === 'EXECUTIVE'
                                  ? 'bg-indigo-100 text-indigo-800'
                                  : 'bg-teal-100 text-teal-800'
                            }`}
                          >
                            {t.role === 'ADMIN' ? 'แอดมิน' : t.role === 'EXECUTIVE' ? 'ผู้บริหาร' : 'ครูประจำชั้น'}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-600">
                          {t.assigned_class_ids?.length > 0
                            ? t.assigned_class_ids
                                .map((id) => {
                                  const c = classrooms.find((cl) => cl.class_id === id);
                                  return c ? `${c.grade_name}/${c.room_name}` : id;
                                })
                                .join(', ')
                            : t.role === 'TEACHER'
                              ? 'ยังไม่ระบุห้อง'
                              : 'ทุกห้องเรียน'}
                        </td>
                        {isAdmin && (
                          <td className="py-3 px-3 text-right whitespace-nowrap space-x-1">
                            <button
                              onClick={() => setTeacherModal({ ...t })}
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-teal-700 cursor-pointer"
                              title="แก้ไขข้อมูล"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleResetPin(t)}
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-amber-50 hover:text-amber-700 cursor-pointer"
                              title="รีเซ็ตรหัส PIN"
                            >
                              <KeyRound className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteTeacher(t)}
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                              title="ลบบัญชี"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: ACADEMIC YEARS */}
          {activeTab === 'years' && (
            <div className="space-y-4">
              {isAdmin && (
                <form
                  onSubmit={handleCreateYear}
                  className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap items-end gap-3"
                >
                  <div className="flex-1 min-w-[200px]">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      เปิดปีการศึกษาใหม่ (ระบบจะสร้างไฟล์ Google Sheet และโฟลเดอร์ Drive ประจำปีให้อัตโนมัติ)
                    </label>
                    <input
                      type="text"
                      maxLength={4}
                      value={newYearInput}
                      onChange={(e) => setNewYearInput(e.target.value.replace(/\D/g, ''))}
                      placeholder="เช่น 2570"
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-teal-600"
                    />
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 text-white text-sm font-medium hover:bg-teal-800 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    สร้างฐานข้อมูลปีใหม่
                  </button>
                </form>
              )}

              {/* Rollover Wizard */}
              {isAdmin && (
                <div className="bg-gradient-to-br from-teal-50 to-emerald-50 rounded-2xl border border-teal-200 p-5 space-y-4">
                  <div>
                    <h3 className="font-heading font-semibold text-base text-teal-950">
                      ระบบเลื่อนชั้นนักเรียนอัตโนมัติ (Rollover Wizard)
                    </h3>
                    <p className="text-xs text-teal-800">
                      คัดลอกนักเรียนที่กำลังศึกษาจากปีเก่าขึ้นชั้นถัดไปอัตโนมัติตามลำดับห้องเรียนที่ตั้งค่าไว้ (ชั้นสูงสุดจะเปลี่ยนเป็นจบการศึกษา)
                    </p>
                  </div>
                  <div className="flex flex-wrap items-end gap-3">
                    <div>
                      <label className="block text-xs font-medium text-teal-900 mb-1">จากปีการศึกษา</label>
                      <select
                        value={rollFrom}
                        onChange={(e) => setRollFrom(e.target.value)}
                        className="px-3 py-2 rounded-xl border border-teal-300 bg-white text-sm font-medium"
                      >
                        {academicYears.map((y) => (
                          <option key={y.year_id} value={y.year_id}>
                            ปี {y.year_id}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-teal-900 mb-1">ไปยังปีการศึกษาใหม่</label>
                      <input
                        type="text"
                        maxLength={4}
                        value={rollTo}
                        onChange={(e) => setRollTo(e.target.value.replace(/\D/g, ''))}
                        className="w-28 px-3 py-2 rounded-xl border border-teal-300 bg-white text-sm font-medium"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handlePreviewRollover}
                      className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium cursor-pointer"
                    >
                      ตรวจสอบรายการเลื่อนชั้น
                    </button>
                  </div>

                  {rollPreview && (
                    <div className="bg-white rounded-xl border border-teal-200 p-4 space-y-3">
                      <p className="text-sm font-medium text-slate-900">
                        สรุปแผนเลื่อนชั้นปี {rollPreview.fromYearId} → {rollPreview.toYearId}: เลื่อนชั้น{' '}
                        <strong className="text-teal-700">{rollPreview.promotedCount} คน</strong> • จบการศึกษา{' '}
                        <strong className="text-amber-700">{rollPreview.graduatedCount} คน</strong>
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        {rollPreview.groups.map((g, i) => (
                          <div key={i} className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-slate-100">
                            <span>
                              {g.from_label} → <strong>{g.to_label}</strong>
                            </span>
                            <span className="font-semibold text-teal-800">{g.count} คน</span>
                          </div>
                        ))}
                      </div>
                      <button
                        type="button"
                        disabled={rolling || rollPreview.totalStudying === 0}
                        onClick={handleExecuteRollover}
                        className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium cursor-pointer disabled:opacity-40"
                      >
                        {rolling ? 'กำลังเลื่อนชั้น...' : 'ยืนยันเลื่อนชั้นนักเรียนทั้งโรงเรียน'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {academicYears.map((y) => (
                  <div
                    key={y.year_id}
                    className={`bg-white rounded-2xl border p-5 ${
                      y.is_current ? 'border-teal-500 ring-1 ring-teal-500/20' : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="font-heading font-bold text-lg text-slate-900">ปีการศึกษา {y.year_id}</h3>
                      {y.is_current ? (
                        <span className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full bg-teal-700 text-white font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          ปีปัจจุบัน (เทอม {y.active_term})
                        </span>
                      ) : (
                        <span className="text-xs px-2.5 py-1 rounded-full bg-slate-100 text-slate-500">เก็บประวัติ</span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 font-mono truncate mb-4">Sheet ID: {y.spreadsheet_id}</p>
                    {isAdmin && (
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleSetActiveYear(y.year_id, 1)}
                          className="flex-1 py-1.5 px-3 rounded-xl text-xs font-medium border border-slate-200 hover:bg-teal-50 hover:border-teal-300 cursor-pointer"
                        >
                          ตั้งเป็นปัจจุบัน (เทอม 1)
                        </button>
                        <button
                          onClick={() => handleSetActiveYear(y.year_id, 2)}
                          className="flex-1 py-1.5 px-3 rounded-xl text-xs font-medium border border-slate-200 hover:bg-teal-50 hover:border-teal-300 cursor-pointer"
                        >
                          ตั้งเป็นปัจจุบัน (เทอม 2)
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* Classroom Modal */}
      {classModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveClassroom} className="bg-white rounded-2xl max-w-md w-full p-5 space-y-3 shadow-xl">
            <h3 className="font-heading font-semibold text-lg text-slate-900">
              {classModal.class_id ? 'แก้ไขห้องเรียน' : 'เพิ่มห้องเรียนใหม่'}
            </h3>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ลำดับชั้น</label>
                <input
                  type="number"
                  required
                  value={classModal.level_order}
                  onChange={(e) => setClassModal({ ...classModal, level_order: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">ชื่อระดับชั้น (เช่น ป.1, อ.2, ม.1)</label>
                <input
                  type="text"
                  required
                  value={classModal.grade_name}
                  onChange={(e) => setClassModal({ ...classModal, grade_name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ห้องที่</label>
                <input
                  type="text"
                  required
                  value={classModal.room_name}
                  onChange={(e) => setClassModal({ ...classModal, room_name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ชั้นถัดไป (เลื่อนชั้น)</label>
                <select
                  value={classModal.next_class_id}
                  onChange={(e) => setClassModal({ ...classModal, next_class_id: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  <option value="GRADUATED">จบการศึกษา</option>
                  {classrooms
                    .filter((c) => c.class_id !== classModal.class_id)
                    .map((c) => (
                      <option key={c.class_id} value={c.class_id}>
                        {c.grade_name}/{c.room_name}
                      </option>
                    ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3">
              <button
                type="button"
                onClick={() => setClassModal(null)}
                className="px-4 py-2 rounded-xl text-sm text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                ยกเลิก
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl text-sm font-medium bg-teal-700 text-white cursor-pointer">
                บันทึก
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Teacher Modal */}
      {teacherModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveTeacher}
            className="bg-white rounded-2xl max-w-md w-full p-5 space-y-3 shadow-xl max-h-[90vh] overflow-y-auto"
          >
            <h3 className="font-heading font-semibold text-lg text-slate-900">
              {teacherModal.user_id ? 'แก้ไขข้อมูลบุคลากร' : 'เพิ่มบัญชีครู / ผู้บริหาร'}
            </h3>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">คำนำหน้า</label>
                <select
                  value={teacherModal.prefix}
                  onChange={(e) => setTeacherModal({ ...teacherModal, prefix: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  <option value="นาย">นาย</option>
                  <option value="นาง">นาง</option>
                  <option value="นางสาว">นางสาว</option>
                  <option value="ว่าที่ ร.ต.">ว่าที่ ร.ต.</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">ชื่อ–นามสกุล</label>
                <input
                  type="text"
                  required
                  value={teacherModal.full_name}
                  onChange={(e) => setTeacherModal({ ...teacherModal, full_name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ตำแหน่ง</label>
                <input
                  type="text"
                  required
                  value={teacherModal.position}
                  onChange={(e) => setTeacherModal({ ...teacherModal, position: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">บทบาทสิทธิ์</label>
                <select
                  value={teacherModal.role}
                  onChange={(e) => setTeacherModal({ ...teacherModal, role: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  <option value="TEACHER">ครูประจำชั้น</option>
                  <option value="EXECUTIVE">ผู้บริหาร / วิชาการ</option>
                  <option value="ADMIN">ผู้ดูแลระบบ (แอดมิน)</option>
                </select>
              </div>
            </div>

            {!teacherModal.user_id && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">รหัส PIN เริ่มต้น (4–6 หลัก)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={teacherModal.pin || ''}
                  onChange={(e) => setTeacherModal({ ...teacherModal, pin: e.target.value.replace(/\D/g, '') })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">ห้องเรียนที่รับผิดชอบ (เลือกได้หลายห้อง)</label>
              <div className="grid grid-cols-2 gap-1.5 max-h-40 overflow-y-auto p-2 rounded-xl bg-slate-50 border border-slate-200">
                {classrooms.map((c) => {
                  const checked = (teacherModal.assigned_class_ids || []).includes(c.class_id);
                  return (
                    <label
                      key={c.class_id}
                      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs cursor-pointer ${
                        checked ? 'bg-teal-100 text-teal-900 font-medium' : 'hover:bg-white'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleClassAssignment(c.class_id)}
                        className="accent-teal-700"
                      />
                      <span>
                        {c.grade_name}/{c.room_name}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3">
              <button
                type="button"
                onClick={() => setTeacherModal(null)}
                className="px-4 py-2 rounded-xl text-sm text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                ยกเลิก
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl text-sm font-medium bg-teal-700 text-white cursor-pointer">
                บันทึก
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
