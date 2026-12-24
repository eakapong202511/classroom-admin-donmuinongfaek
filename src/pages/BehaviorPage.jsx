import React, { useEffect, useState, useCallback } from 'react';
import {
  BookOpenCheck,
  ThumbsUp,
  ThumbsDown,
  PhoneCall,
  Plus,
  Trash2,
  Camera,
  X,
} from 'lucide-react';
import { callGasApi } from '../api/gasClient';
import { useApp } from '../context/AppContext';
import { compressImageFile } from '../utils/imageCompress';

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const TABS = [
  { id: 'HOMEROOM', label: 'กิจกรรมโฮมรูม', icon: BookOpenCheck },
  { id: 'CONDUCT', label: 'พฤติกรรมดีเด่น / ต้องดูแล', icon: ThumbsUp },
  { id: 'PARENT_CONTACT', label: 'ติดต่อสื่อสารผู้ปกครอง', icon: PhoneCall },
];

export default function BehaviorPage() {
  const { schoolInfo, classrooms, accessibleClassrooms, selectedYearId, selectedTerm, selectedClassId, showToast } = useApp();
  const [tab, setTab] = useState('HOMEROOM');
  const [logs, setLogs] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(null);

  const enableScore = String(schoolInfo.enable_conduct_score) !== 'false';

  const loadData = useCallback(async () => {
    setLoading(true);
    const [stuRes, logRes] = await Promise.all([
      callGasApi('getStudents', { yearId: selectedYearId, classId: selectedClassId }),
      callGasApi('getBehaviorLogs', { yearId: selectedYearId, term: selectedTerm, classId: selectedClassId }),
    ]);
    setStudents((stuRes.ok ? stuRes.data : []).filter((s) => s.status === 'STUDYING'));
    setLogs(logRes.ok ? logRes.data || [] : []);
    setLoading(false);
  }, [selectedYearId, selectedTerm, selectedClassId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const getClassLabel = (cid) => {
    const c = classrooms.find((x) => x.class_id === cid);
    return c ? `${c.grade_name}/${c.room_name}` : cid || '-';
  };

  const getStudentName = (sid) => {
    const s = students.find((x) => x.student_id === sid);
    return s ? `${s.prefix}${s.first_name} ${s.last_name}` : '';
  };

  const filteredLogs = logs.filter((l) => {
    if (tab === 'HOMEROOM') return l.entry_type === 'HOMEROOM';
    if (tab === 'CONDUCT') return l.entry_type === 'POSITIVE' || l.entry_type === 'NEGATIVE';
    return l.entry_type === 'PARENT_CONTACT';
  });

  const openNewModal = () => {
    const defaultClass = selectedClassId !== 'ALL' ? selectedClassId : accessibleClassrooms[0]?.class_id || '';
    setModal({
      date: todayIso(),
      term: selectedTerm,
      class_id: defaultClass,
      student_id: tab === 'HOMEROOM' ? '' : students[0]?.student_id || '',
      entry_type: tab === 'CONDUCT' ? 'POSITIVE' : tab,
      title: '',
      detail: '',
      score_delta: tab === 'CONDUCT' ? 5 : 0,
      photo_base64_list: [],
    });
  };

  const handlePhotoUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    const out = [];
    for (const f of files.slice(0, 3)) {
      out.push(await compressImageFile(f, 960, 0.78));
    }
    setModal((prev) => ({ ...prev, photo_base64_list: [...(prev.photo_base64_list || []), ...out] }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const stu = students.find((s) => s.student_id === modal.student_id);
    const entry = {
      ...modal,
      class_id: stu?.class_id || modal.class_id,
      score_delta:
        modal.entry_type === 'NEGATIVE'
          ? -Math.abs(Number(modal.score_delta || 0))
          : modal.entry_type === 'POSITIVE'
            ? Math.abs(Number(modal.score_delta || 0))
            : 0,
    };
    const res = await callGasApi('saveBehaviorLog', { yearId: selectedYearId, entry });
    if (res.ok) {
      showToast('บันทึกข้อมูลเรียบร้อยแล้ว', 'success');
      setModal(null);
      loadData();
    }
  };

  const handleDelete = async (entryId) => {
    if (!window.confirm('ยืนยันการลบรายการนี้?')) return;
    const res = await callGasApi('deleteBehaviorLog', { yearId: selectedYearId, entryId });
    if (res.ok) {
      showToast('ลบรายการแล้ว', 'info');
      loadData();
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-heading font-bold text-xl text-slate-900">พฤติกรรมและกิจกรรมโฮมรูม</h1>
          <p className="text-sm text-slate-500">บันทึกกิจกรรมโฮมรูม พฤติกรรมรายบุคคล และประวัติการติดต่อสื่อสารผู้ปกครอง</p>
        </div>
        <button
          onClick={openNewModal}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium shadow-xs cursor-pointer self-start"
        >
          <Plus className="w-4 h-4" />
          เพิ่มบันทึกใหม่
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap cursor-pointer ${
                active ? 'bg-teal-700 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-400">กำลังโหลด...</div>
      ) : filteredLogs.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-400">
          ยังไม่มีบันทึกในหมวดนี้ — กดปุ่ม "+ เพิ่มบันทึกใหม่" ด้านบนได้เลยครับ
        </div>
      ) : (
        <div className="space-y-3">
          {filteredLogs.map((item) => {
            const photos = [
              ...(item.photo_data_urls || []),
              ...(item.photo_drive_ids || []).map((id) => `https://drive.google.com/thumbnail?id=${id}&sz=w500`),
            ];
            return (
              <div key={item.entry_id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-mono text-slate-500">{item.date}</span>
                      <span className="text-xs px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 font-medium">
                        {getClassLabel(item.class_id)}
                      </span>
                      {item.student_id && (
                        <span className="text-xs font-semibold text-teal-800">{getStudentName(item.student_id)}</span>
                      )}
                      {item.entry_type === 'POSITIVE' && (
                        <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-medium">
                          <ThumbsUp className="w-3 h-3" /> ชมเชย {enableScore && item.score_delta ? `+${item.score_delta}` : ''}
                        </span>
                      )}
                      {item.entry_type === 'NEGATIVE' && (
                        <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-medium">
                          <ThumbsDown className="w-3 h-3" /> ต้องดูแล {enableScore && item.score_delta ? item.score_delta : ''}
                        </span>
                      )}
                    </div>
                    <h3 className="font-heading font-semibold text-sm text-slate-900">{item.title}</h3>
                    <p className="text-sm text-slate-600 whitespace-pre-line">{item.detail}</p>
                    {photos.length > 0 && (
                      <div className="flex gap-2 pt-2">
                        {photos.map((src, i) => (
                          <img key={i} src={src} alt="" className="w-24 h-20 object-cover rounded-xl border border-slate-200" />
                        ))}
                      </div>
                    )}
                  </div>
                  <button
                    onClick={() => handleDelete(item.entry_id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Modal */}
      {modal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleSave} className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-3 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-heading font-semibold text-base text-slate-900">เพิ่มบันทึกใหม่</h3>
              <button type="button" onClick={() => setModal(null)} className="p-1.5 rounded-lg hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">วันที่</label>
                <input
                  type="date"
                  required
                  value={modal.date}
                  onChange={(e) => setModal({ ...modal, date: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ห้องเรียน</label>
                <select
                  value={modal.class_id}
                  onChange={(e) => setModal({ ...modal, class_id: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  {accessibleClassrooms.map((c) => (
                    <option key={c.class_id} value={c.class_id}>
                      {c.grade_name}/{c.room_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {tab !== 'HOMEROOM' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">นักเรียน</label>
                <select
                  required
                  value={modal.student_id}
                  onChange={(e) => setModal({ ...modal, student_id: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  {students.map((s) => (
                    <option key={s.student_id} value={s.student_id}>
                      {s.prefix}
                      {s.first_name} {s.last_name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {tab === 'CONDUCT' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ประเภทพฤติกรรม</label>
                  <select
                    value={modal.entry_type}
                    onChange={(e) => setModal({ ...modal, entry_type: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  >
                    <option value="POSITIVE">พฤติกรรมดีเด่น / ชมเชย (+)</option>
                    <option value="NEGATIVE">พฤติกรรมต้องดูแล / ตักเตือน (-)</option>
                  </select>
                </div>
                {enableScore && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">คะแนน (+ / -)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={modal.score_delta}
                      onChange={(e) => setModal({ ...modal, score_delta: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {tab === 'HOMEROOM' ? 'หัวข้อกิจกรรมโฮมรูม' : tab === 'PARENT_CONTACT' ? 'เรื่องที่สื่อสาร / ช่องทาง' : 'หัวข้อพฤติกรรม'}
              </label>
              <input
                type="text"
                required
                value={modal.title}
                onChange={(e) => setModal({ ...modal, title: e.target.value })}
                placeholder={tab === 'HOMEROOM' ? 'เช่น อบรมระเบียบวินัยและความสะอาดห้องเรียน' : 'ระบุหัวข้อ...'}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">รายละเอียด / แนวทางแก้ไข / ข้อตกลง</label>
              <textarea
                rows={3}
                value={modal.detail}
                onChange={(e) => setModal({ ...modal, detail: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            {tab === 'HOMEROOM' && (
              <div>
                <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-teal-300 bg-teal-50 text-teal-800 text-xs font-medium cursor-pointer">
                  <Camera className="w-4 h-4" />
                  แนบรูปกิจกรรมโฮมรูม
                  <input type="file" accept="image/*" multiple onChange={handlePhotoUpload} className="hidden" />
                </label>
                {modal.photo_base64_list?.length > 0 && (
                  <div className="flex gap-2 mt-2">
                    {modal.photo_base64_list.map((src, i) => (
                      <img key={i} src={src} alt="" className="w-20 h-16 object-cover rounded-lg border" />
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModal(null)} className="px-4 py-2 rounded-xl text-sm text-slate-600 cursor-pointer">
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
