import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  Users,
  Search,
  Plus,
  FileSpreadsheet,
  Phone,
  Edit3,
  Camera,
  CheckCircle2,
  AlertTriangle,
  X,
  Upload,
  ChevronLeft,
  ChevronRight,
  Columns3,
} from 'lucide-react';
import { callGasApi } from '../api/gasClient';
import { useApp } from '../context/AppContext';
import { parseDmcExcelFile } from '../utils/dmcParser';
import { compressImageFile } from '../utils/imageCompress';
import Student360Modal from '../components/Student360Modal';

function maskCitizenId(cid) {
  const s = String(cid || '');
  if (s.length < 10) return s || '-';
  return `${s.slice(0, 1)}-${s.slice(1, 5)}-XXXXX-${s.slice(-3, -1)}-${s.slice(-1)}`;
}

function getPhotoSrc(s) {
  if (s.photo_data_url) return s.photo_data_url;
  if (s.photo_drive_id) return `https://drive.google.com/thumbnail?id=${s.photo_drive_id}&sz=w300`;
  return '';
}

export default function StudentsPage() {
  const { classrooms, accessibleClassrooms, selectedYearId, selectedClassId, showToast } = useApp();
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('STUDYING');

  const [editModal, setEditModal] = useState(null);
  const [viewStudent, setViewStudent] = useState(null);
  const [dmcModalOpen, setDmcModalOpen] = useState(false);
  const [dmcResult, setDmcResult] = useState(null);
  const [dmcError, setDmcError] = useState('');
  const [dmcReplaceAll, setDmcReplaceAll] = useState(true);
  const [importing, setImporting] = useState(false);
  const [viewMode, setViewMode] = useState('full'); // 'full' | 'compact'
  const tableWrapRef = useRef(null);
  const topScrollRef = useRef(null);
  const [tableScrollWidth, setTableScrollWidth] = useState(1400);

  const scrollTable = (delta) => {
    if (tableWrapRef.current) {
      tableWrapRef.current.scrollBy({ left: delta, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    const el = tableWrapRef.current;
    if (!el) return;
    const syncWidth = () => setTableScrollWidth(el.scrollWidth || 1400);
    syncWidth();
    const ro = new ResizeObserver(syncWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, [students, viewMode, search, statusFilter]);

  const handleTopScroll = (e) => {
    if (tableWrapRef.current) tableWrapRef.current.scrollLeft = e.currentTarget.scrollLeft;
  };
  const handleBottomScroll = (e) => {
    if (topScrollRef.current) topScrollRef.current.scrollLeft = e.currentTarget.scrollLeft;
  };

  // รวมชื่อหัวคอลัมน์ DMC ทั้งหมดที่มีอยู่ในรายชื่อนักเรียน
  const dmcColumns = React.useMemo(() => {
    const colSet = new Set();
    students.forEach((s) => {
      if (s.dmc_raw && typeof s.dmc_raw === 'object') {
        Object.keys(s.dmc_raw).forEach((k) => colSet.add(k));
      }
    });
    return Array.from(colSet);
  }, [students]);

  const loadStudents = useCallback(async () => {
    setLoading(true);
    const res = await callGasApi('getStudents', { yearId: selectedYearId, classId: selectedClassId });
    if (res.ok && res.data) setStudents(res.data);
    setLoading(false);
  }, [selectedYearId, selectedClassId]);

  useEffect(() => {
    loadStudents();
  }, [loadStudents]);

  const getClassLabel = (cid) => {
    const c = classrooms.find((x) => x.class_id === cid);
    return c ? `${c.grade_name}/${c.room_name}` : cid || '-';
  };

  const filtered = students.filter((s) => {
    if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const hay = `${s.student_code} ${s.prefix}${s.first_name} ${s.last_name} ${s.nickname} ${s.parent_name}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const maleCount = filtered.filter((s) => s.gender === 'ช').length;
  const femaleCount = filtered.filter((s) => s.gender === 'ญ').length;

  const handleDmcFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDmcError('');
    setDmcResult(null);
    try {
      const parsed = await parseDmcExcelFile(file, classrooms);
      setDmcResult(parsed);
    } catch (err) {
      setDmcError(err?.message || 'ไม่สามารถอ่านไฟล์ได้ กรุณาตรวจสอบว่าเป็นไฟล์ .xlsx จากระบบ DMC');
    }
  };

  const handleConfirmDmcImport = async () => {
    if (!dmcResult || !dmcResult.students.length) return;
    setImporting(true);
    const res = await callGasApi('importStudentsBatch', {
      yearId: selectedYearId,
      students: dmcResult.students,
      allHeaders: dmcResult.allHeaders,
      replaceAll: dmcReplaceAll,
    });
    setImporting(false);
    if (res.ok) {
      showToast(`นำเข้าข้อมูล DMC สำเร็จ (เพิ่มใหม่ ${res.data.inserted} คน, อัปเดต ${res.data.updated} คน)`, 'success');
      setDmcModalOpen(false);
      setDmcResult(null);
      loadStudents();
    } else {
      showToast(res.error || 'นำเข้าข้อมูลไม่สำเร็จ', 'error');
    }
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 600, 0.8);
      setEditModal((prev) => ({ ...prev, photo_base64: compressed, photo_data_url: compressed }));
    } catch {
      showToast('ไม่สามารถอ่านไฟล์รูปภาพได้', 'error');
    }
  };

  const handleSaveStudent = async (e) => {
    e.preventDefault();
    const res = await callGasApi('saveStudent', { yearId: selectedYearId, student: editModal });
    if (res.ok) {
      showToast('บันทึกข้อมูลนักเรียนเรียบร้อยแล้ว', 'success');
      setEditModal(null);
      loadStudents();
    } else {
      showToast(res.error || 'บันทึกไม่สำเร็จ', 'error');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header + Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-heading font-bold text-xl text-slate-900">ทะเบียนนักเรียนรายบุคคล</h1>
          <p className="text-sm text-slate-500">
            ปีการศึกษา {selectedYearId} • พบทั้งหมด <strong>{filtered.length}</strong> คน (ชาย {maleCount} / หญิง {femaleCount})
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => {
              setDmcResult(null);
              setDmcError('');
              setDmcModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium shadow-xs cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            นำเข้าไฟล์ DMC (.xlsx)
          </button>
          <button
            onClick={() =>
              setEditModal({
                student_code: '',
                citizen_id: '',
                class_id: selectedClassId !== 'ALL' ? selectedClassId : accessibleClassrooms[0]?.class_id || '',
                student_no: filtered.length + 1,
                prefix: 'เด็กชาย',
                first_name: '',
                last_name: '',
                nickname: '',
                gender: 'ช',
                dob: '',
                blood_type: '-',
                parent_name: '',
                parent_phone: '',
                address: '',
                family_income: '',
                special_tags: '',
                status: 'STUDYING',
              })
            }
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            เพิ่มนักเรียน
          </button>
        </div>
      </div>

      {/* Filter Bar + Scroll Controls */}
      <div className="card-portal p-3.5 flex flex-col gap-2.5">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="ค้นหาชื่อ-สกุล, รหัสนักเรียน, เลข ปชช., ชื่อเล่น หรือผู้ปกครอง..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2 rounded-full bg-slate-50 border border-sky-100 text-sm focus:outline-none focus:border-blue-500 focus:bg-white"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-4 py-2 rounded-full border border-sky-200 bg-sky-50/50 text-sm font-semibold text-[#0d3b7d] focus:outline-none"
          >
            <option value="STUDYING">กำลังศึกษา</option>
            <option value="TRANSFERRED">ย้ายออก / พักการเรียน</option>
            <option value="ALL">ทุกสถานะ</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 text-xs">
          <div className="flex items-center gap-1.5">
            <Columns3 className="w-3.5 h-3.5 text-blue-600" />
            <span className="text-slate-500 font-medium">รูปแบบตาราง:</span>
            <button
              type="button"
              onClick={() => setViewMode('full')}
              className={`px-3 py-1 rounded-full font-semibold cursor-pointer ${
                viewMode === 'full' ? 'btn-glossy-blue' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              ครบทุกคอลัมน์ DMC ({dmcColumns.length > 0 ? `${dmcColumns.length} คอลัมน์` : '14 คอลัมน์'})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('compact')}
              className={`px-3 py-1 rounded-full font-semibold cursor-pointer ${
                viewMode === 'compact' ? 'btn-glossy-blue' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              มุมมองย่อ
            </button>
          </div>

          {viewMode === 'full' && (
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400 hidden sm:inline">เลื่อนดูคอลัมน์:</span>
              <button
                type="button"
                onClick={() => scrollTable(-360)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-50 hover:bg-sky-100 border border-sky-200 text-[#0d3b7d] font-semibold cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> เลื่อนซ้าย
              </button>
              <button
                type="button"
                onClick={() => scrollTable(360)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-50 hover:bg-sky-100 border border-sky-200 text-[#0d3b7d] font-semibold cursor-pointer"
              >
                เลื่อนขวา <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Students List */}
      <div className="card-portal overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-400">กำลังโหลดทะเบียนนักเรียน...</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <Users className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <p className="font-heading font-medium text-slate-700">ยังไม่มีข้อมูลนักเรียนในเงื่อนไขนี้</p>
            <p className="text-xs text-slate-500 mt-1">
              คลิกปุ่ม "นำเข้าไฟล์ DMC (.xlsx)" เพื่อดึงรายชื่อนักเรียนทั้งโรงเรียนเข้าสู่ระบบได้ในครั้งเดียว
            </p>
          </div>
        ) : viewMode === 'full' ? (
          <div>
            {/* Top Synced Horizontal Scrollbar */}
            <div className="px-3 pt-2.5 pb-1.5 bg-sky-50/60 border-b border-sky-100">
              <div ref={topScrollRef} onScroll={handleTopScroll} className="table-scroll-top">
                <div style={{ width: `${tableScrollWidth}px`, height: '1px' }} />
              </div>
            </div>
            <div ref={tableWrapRef} onScroll={handleBottomScroll} className="table-scroll-x">
            <table className="w-max min-w-full text-xs text-left border-collapse">
              <thead className="bg-sky-50 text-[#0d3b7d] border-b border-sky-200 font-heading">
                <tr>
                  <th className="py-3 px-3 sticky left-0 z-20 bg-sky-50 border-r border-sky-100 text-center w-12">เลขที่</th>
                  <th className="py-3 px-3 sticky left-12 z-20 bg-sky-50 border-r border-sky-200 min-w-[200px]">ชื่อ–นามสกุล</th>
                  {dmcColumns.length > 0 ? (
                    dmcColumns.map((colName) => (
                      <th key={colName} className="py-3 px-3 whitespace-nowrap border-r border-sky-100/70">
                        {colName}
                      </th>
                    ))
                  ) : (
                    <>
                      <th className="py-3 px-3 whitespace-nowrap">รหัสนักเรียน</th>
                      <th className="py-3 px-3 whitespace-nowrap">เลขประจำตัวประชาชน</th>
                      <th className="py-3 px-3 whitespace-nowrap">ชั้น/ห้อง</th>
                      <th className="py-3 px-3 whitespace-nowrap">เพศ</th>
                      <th className="py-3 px-3 whitespace-nowrap">วันเกิด</th>
                      <th className="py-3 px-3 whitespace-nowrap">น้ำหนัก (กก.)</th>
                      <th className="py-3 px-3 whitespace-nowrap">ส่วนสูง (ซม.)</th>
                      <th className="py-3 px-3 whitespace-nowrap">กลุ่มเลือด</th>
                      <th className="py-3 px-3 whitespace-nowrap">ศาสนา</th>
                      <th className="py-3 px-3 whitespace-nowrap">ผู้ปกครอง</th>
                      <th className="py-3 px-3 whitespace-nowrap">เบอร์โทร</th>
                      <th className="py-3 px-3 whitespace-nowrap">ที่อยู่</th>
                    </>
                  )}
                  <th className="py-3 px-3 sticky right-0 z-20 bg-sky-50 border-l border-sky-200 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((s) => {
                  const photo = getPhotoSrc(s);
                  return (
                    <tr
                      key={s.student_id}
                      onClick={() => setViewStudent(s)}
                      className="hover:bg-sky-50/50 transition-colors cursor-pointer group"
                    >
                      <td className="py-2.5 px-3 sticky left-0 z-10 bg-white group-hover:bg-sky-50 border-r border-slate-100 text-center font-semibold text-slate-500">
                        {s.student_no || '-'}
                      </td>
                      <td className="py-2.5 px-3 sticky left-12 z-10 bg-white group-hover:bg-sky-50 border-r border-sky-100 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          {photo ? (
                            <img src={photo} alt="" className="w-7 h-7 rounded-full object-cover border shrink-0" />
                          ) : (
                            <div
                              className={`w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-heading font-bold shrink-0 text-white ${
                                s.gender === 'ช' ? 'bg-gradient-to-br from-sky-400 to-blue-600' : 'bg-gradient-to-br from-pink-400 to-rose-500'
                              }`}
                            >
                              {s.first_name?.slice(0, 1)}
                            </div>
                          )}
                          <span className="font-semibold text-slate-900">
                            {s.prefix}
                            {s.first_name} {s.last_name}
                          </span>
                        </div>
                      </td>
                      {dmcColumns.length > 0 ? (
                        dmcColumns.map((colName) => (
                          <td key={colName} className="py-2.5 px-3 whitespace-nowrap text-slate-700 border-r border-slate-100/60">
                            {s.dmc_raw?.[colName] || '-'}
                          </td>
                        ))
                      ) : (
                        <>
                          <td className="py-2.5 px-3 whitespace-nowrap font-mono">{s.student_code || '-'}</td>
                          <td className="py-2.5 px-3 whitespace-nowrap font-mono">{s.citizen_id || '-'}</td>
                          <td className="py-2.5 px-3 whitespace-nowrap">{getClassLabel(s.class_id)}</td>
                          <td className="py-2.5 px-3 whitespace-nowrap">{s.gender || '-'}</td>
                          <td className="py-2.5 px-3 whitespace-nowrap">{s.dob || '-'}</td>
                          <td className="py-2.5 px-3 whitespace-nowrap text-center">{s.weight_kg || '-'}</td>
                          <td className="py-2.5 px-3 whitespace-nowrap text-center">{s.height_cm || '-'}</td>
                          <td className="py-2.5 px-3 whitespace-nowrap text-center">{s.blood_type || '-'}</td>
                          <td className="py-2.5 px-3 whitespace-nowrap">{s.religion || '-'}</td>
                          <td className="py-2.5 px-3 whitespace-nowrap">{s.parent_name || '-'}</td>
                          <td className="py-2.5 px-3 whitespace-nowrap">{s.parent_phone || '-'}</td>
                          <td className="py-2.5 px-3 whitespace-nowrap">{s.address || '-'}</td>
                        </>
                      )}
                      <td className="py-2.5 px-3 sticky right-0 z-10 bg-white group-hover:bg-sky-50 border-l border-sky-100 text-right whitespace-nowrap space-x-1">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setViewStudent(s);
                          }}
                          className="px-2.5 py-1 rounded-full btn-glossy-purple text-[11px] font-semibold cursor-pointer"
                        >
                          360°
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditModal({ ...s });
                          }}
                          className="px-2.5 py-1 rounded-full btn-glossy-blue text-[11px] font-semibold cursor-pointer"
                        >
                          แก้ไข
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-sky-50 text-[#0d3b7d] text-xs border-b border-sky-200">
                <tr>
                  <th className="py-3 px-3">เลขที่</th>
                  <th className="py-3 px-3">รหัส</th>
                  <th className="py-3 px-3">ชื่อ-นามสกุล</th>
                  <th className="py-3 px-3">ชั้น/ห้อง</th>
                  <th className="py-3 px-3 hidden md:table-cell">ผู้ปกครอง / เบอร์โทร</th>
                  <th className="py-3 px-3 hidden lg:table-cell">ที่อยู่</th>
                  <th className="py-3 px-3 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((s) => {
                  const photo = getPhotoSrc(s);
                  return (
                    <tr
                      key={s.student_id}
                      onClick={() => setViewStudent(s)}
                      className="hover:bg-sky-50/40 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-3 text-slate-500 font-medium">{s.student_no || '-'}</td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-600">{s.student_code || '-'}</td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2.5">
                          {photo ? (
                            <img src={photo} alt="" className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0" />
                          ) : (
                            <div
                              className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-heading font-semibold shrink-0 text-white ${
                                s.gender === 'ช' ? 'bg-gradient-to-br from-sky-400 to-blue-600' : 'bg-gradient-to-br from-pink-400 to-rose-500'
                              }`}
                            >
                              {s.first_name?.slice(0, 1)}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 truncate">
                              {s.prefix}
                              {s.first_name} {s.last_name}
                            </p>
                            <span className="text-[11px] text-slate-400 font-mono">{maskCitizenId(s.citizen_id)}</span>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="text-xs px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 font-medium">
                          {getClassLabel(s.class_id)}
                        </span>
                      </td>
                      <td className="py-3 px-3 hidden md:table-cell">
                        <p className="text-xs text-slate-700 truncate max-w-[180px]">{s.parent_name || '-'}</p>
                        {s.parent_phone && (
                          <a
                            href={`tel:${s.parent_phone}`}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 text-xs text-blue-700 hover:underline mt-0.5"
                          >
                            <Phone className="w-3 h-3" />
                            {s.parent_phone}
                          </a>
                        )}
                      </td>
                      <td className="py-3 px-3 hidden lg:table-cell text-xs text-slate-500 max-w-[220px] truncate">
                        {s.address || '-'}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditModal({ ...s });
                          }}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-blue-700 cursor-pointer"
                          title="แก้ไขข้อมูล"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* DMC Import Modal */}
      {dmcModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-heading font-semibold text-base text-slate-900">นำเข้าข้อมูลนักเรียนจากไฟล์ DMC (.xlsx)</h3>
                  <p className="text-xs text-slate-500">รองรับไฟล์ส่งออกตรงจากระบบ DMC สพฐ. — ดึงทุกคอลัมน์และจับคู่ห้องเรียนอัตโนมัติ</p>
                </div>
              </div>
              <button onClick={() => setDmcModalOpen(false)} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 flex-1">
              <label className="block border-2 border-dashed border-emerald-300 hover:border-emerald-500 bg-emerald-50/40 rounded-2xl p-6 text-center cursor-pointer transition-colors">
                <Upload className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
                <p className="font-heading font-medium text-sm text-slate-800">คลิกเพื่อเลือกไฟล์ Excel จาก DMC (.xlsx / .xls / .csv)</p>
                <p className="text-xs text-slate-500 mt-1">ระบบจะข้ามแถววันที่สร้างรายงาน และตรวจจับหัวคอลัมน์ทุกช่องให้อัตโนมัติ</p>
                <input type="file" accept=".xlsx,.xls,.csv" onChange={handleDmcFileChange} className="hidden" />
              </label>

              {dmcError && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{dmcError}</span>
                </div>
              )}

              {dmcResult && (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <span className="font-heading font-semibold text-emerald-900 flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        อ่านไฟล์สำเร็จ: พบนักเรียนทั้งหมด {dmcResult.students.length} คน (หัวคอลัมน์อยู่ที่แถวที่ {dmcResult.headerRowNumber})
                      </span>
                      <span className="text-xs text-emerald-700">ตรวจพบ {dmcResult.detectedColumns.length} คอลัมน์</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {dmcResult.detectedColumns.map((c) => (
                        <span key={c.field} className="text-[11px] px-2 py-0.5 rounded-md bg-white border border-emerald-200 text-emerald-800">
                          {c.header}
                        </span>
                      ))}
                    </div>
                  </div>

                  {dmcResult.unmatchedGrades.length > 0 && (
                    <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <strong>พบชั้นเรียนที่ยังไม่ได้ตั้งค่าในระบบ:</strong> {dmcResult.unmatchedGrades.join(', ')} —
                        แนะนำให้ไปเพิ่มห้องเรียนเหล่านี้ในเมนู "ตั้งค่าระบบ → ระดับชั้นและห้องเรียน" ก่อนนำเข้า
                      </div>
                    </div>
                  )}

                  <div>
                    <p className="text-xs font-medium text-slate-600 mb-2">
                      ตัวอย่างข้อมูลที่อ่านได้ (แสดง 10 รายการแรก จากทั้งหมด {dmcResult.students.length} คน):
                    </p>
                    <div className="overflow-x-auto border border-slate-200 rounded-xl">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                          <tr>
                            <th className="py-2 px-2.5">ชั้น/ห้อง</th>
                            <th className="py-2 px-2.5">รหัส</th>
                            <th className="py-2 px-2.5">เลข ปชช.</th>
                            <th className="py-2 px-2.5">ชื่อ-นามสกุล</th>
                            <th className="py-2 px-2.5">วันเกิด</th>
                            <th className="py-2 px-2.5">นน./สส.</th>
                            <th className="py-2 px-2.5">ที่อยู่</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {dmcResult.students.slice(0, 10).map((s, i) => (
                            <tr key={i}>
                              <td className="py-2 px-2.5 whitespace-nowrap">
                                <span className={s.class_id ? 'text-teal-700 font-medium' : 'text-rose-600 font-medium'}>
                                  {s.class_id ? getClassLabel(s.class_id) : `${s.grade_label} (ไม่พบห้อง)`}
                                </span>
                              </td>
                              <td className="py-2 px-2.5 font-mono">{s.student_code}</td>
                              <td className="py-2 px-2.5 font-mono">{maskCitizenId(s.citizen_id)}</td>
                              <td className="py-2 px-2.5 whitespace-nowrap font-medium">
                                {s.prefix}
                                {s.first_name} {s.last_name}
                              </td>
                              <td className="py-2 px-2.5 whitespace-nowrap">{s.dob || '-'}</td>
                              <td className="py-2 px-2.5 whitespace-nowrap">
                                {s.weight_kg || '-'}/{s.height_cm || '-'}
                              </td>
                              <td className="py-2 px-2.5 max-w-[200px] truncate">{s.address || '-'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={dmcReplaceAll}
                  onChange={(e) => setDmcReplaceAll(e.target.checked)}
                  className="rounded text-emerald-600"
                />
                <span>แทนที่รายชื่อทั้งหมดด้วยไฟล์ DMC นี้ (ล้างข้อมูลตัวอย่าง/ข้อมูลซ้ำออกทั้งหมด)</span>
              </label>
              <div className="flex gap-2">
                <button
                  onClick={() => setDmcModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-sm text-slate-600 hover:bg-slate-200/70 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  disabled={!dmcResult || importing}
                  onClick={handleConfirmDmcImport}
                  className="px-5 py-2 rounded-xl text-sm font-medium bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer disabled:opacity-40"
                >
                  {importing ? 'กำลังนำเข้า...' : `ยืนยันนำเข้า ${dmcResult?.students.length || 0} คน`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* View Student 360° Profile Modal */}
      {viewStudent && (
        <Student360Modal
          studentId={viewStudent.student_id}
          onClose={() => setViewStudent(null)}
          onEdit={(stu) => setEditModal({ ...stu })}
        />
      )}

      {/* Add / Edit Student Modal */}
      {editModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveStudent}
            className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-heading font-semibold text-lg text-slate-900">
                {editModal.student_id ? 'แก้ไขข้อมูลนักเรียน' : 'เพิ่มนักเรียนใหม่'}
              </h3>
              <button type="button" onClick={() => setEditModal(null)} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              {/* Photo */}
              <div className="flex items-center gap-4">
                {getPhotoSrc(editModal) ? (
                  <img src={getPhotoSrc(editModal)} alt="" className="w-16 h-16 rounded-2xl object-cover border border-slate-200" />
                ) : (
                  <div className="w-16 h-16 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
                    <Camera className="w-6 h-6" />
                  </div>
                )}
                <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                  <Camera className="w-4 h-4 text-teal-700" />
                  ถ่ายรูป / เลือกรูปนักเรียน (ย่อขนาดอัตโนมัติ)
                  <input type="file" accept="image/*" capture="environment" onChange={handlePhotoUpload} className="hidden" />
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ห้องเรียน</label>
                  <select
                    required
                    value={editModal.class_id}
                    onChange={(e) => setEditModal({ ...editModal, class_id: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  >
                    {accessibleClassrooms.map((c) => (
                      <option key={c.class_id} value={c.class_id}>
                        {c.grade_name}/{c.room_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">เลขที่</label>
                  <input
                    type="number"
                    value={editModal.student_no || ''}
                    onChange={(e) => setEditModal({ ...editModal, student_no: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">รหัสนักเรียน</label>
                  <input
                    type="text"
                    value={editModal.student_code || ''}
                    onChange={(e) => setEditModal({ ...editModal, student_code: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">สถานะ</label>
                  <select
                    value={editModal.status}
                    onChange={(e) => setEditModal({ ...editModal, status: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  >
                    <option value="STUDYING">กำลังศึกษา</option>
                    <option value="TRANSFERRED">ย้ายออก</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">คำนำหน้า</label>
                  <select
                    value={editModal.prefix}
                    onChange={(e) => setEditModal({ ...editModal, prefix: e.target.value, gender: e.target.value.includes('หญิง') || e.target.value === 'นางสาว' ? 'ญ' : 'ช' })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  >
                    <option value="เด็กชาย">เด็กชาย</option>
                    <option value="เด็กหญิง">เด็กหญิง</option>
                    <option value="นาย">นาย</option>
                    <option value="นางสาว">นางสาว</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ชื่อ</label>
                  <input
                    type="text"
                    required
                    value={editModal.first_name}
                    onChange={(e) => setEditModal({ ...editModal, first_name: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">นามสกุล</label>
                  <input
                    type="text"
                    required
                    value={editModal.last_name}
                    onChange={(e) => setEditModal({ ...editModal, last_name: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ชื่อเล่น</label>
                  <input
                    type="text"
                    value={editModal.nickname || ''}
                    onChange={(e) => setEditModal({ ...editModal, nickname: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">เลขประจำตัวประชาชน</label>
                  <input
                    type="text"
                    maxLength={13}
                    value={editModal.citizen_id || ''}
                    onChange={(e) => setEditModal({ ...editModal, citizen_id: e.target.value.replace(/\D/g, '') })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">วันเกิด</label>
                  <input
                    type="date"
                    value={editModal.dob || ''}
                    onChange={(e) => setEditModal({ ...editModal, dob: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">หมู่เลือด</label>
                  <select
                    value={editModal.blood_type || '-'}
                    onChange={(e) => setEditModal({ ...editModal, blood_type: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  >
                    <option value="-">ไม่ระบุ</option>
                    <option value="A">A</option>
                    <option value="B">B</option>
                    <option value="O">O</option>
                    <option value="AB">AB</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ชื่อผู้ปกครอง</label>
                  <input
                    type="text"
                    value={editModal.parent_name || ''}
                    onChange={(e) => setEditModal({ ...editModal, parent_name: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">เบอร์โทรผู้ปกครอง</label>
                  <input
                    type="tel"
                    value={editModal.parent_phone || ''}
                    onChange={(e) => setEditModal({ ...editModal, parent_phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ที่อยู่ปัจจุบัน</label>
                <textarea
                  rows={2}
                  value={editModal.address || ''}
                  onChange={(e) => setEditModal({ ...editModal, address: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setEditModal(null)} className="px-4 py-2 rounded-xl text-sm text-slate-600 hover:bg-slate-200/70 cursor-pointer">
                ยกเลิก
              </button>
              <button type="submit" className="px-5 py-2 rounded-xl text-sm font-medium bg-teal-700 hover:bg-teal-800 text-white cursor-pointer">
                บันทึกข้อมูลนักเรียน
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
