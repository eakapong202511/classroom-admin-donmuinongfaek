import React, { useEffect, useState } from 'react';
import {
  X,
  UserCircle2,
  Phone,
  MapPin,
  ClipboardCheck,
  HeartHandshake,
  Scale,
  MessageSquareHeart,
  Edit3,
} from 'lucide-react';
import { callGasApi } from '../api/gasClient';
import { useApp } from '../context/AppContext';
import { growthBadgeClass } from '../utils/healthScoring';

export default function Student360Modal({ studentId, onClose, onEdit }) {
  const { classrooms, selectedYearId, selectedTerm } = useApp();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!studentId) return;
    setLoading(true);
    callGasApi('getStudent360Profile', {
      yearId: selectedYearId,
      term: selectedTerm,
      studentId,
    }).then((res) => {
      if (res.ok && res.data) setData(res.data);
      setLoading(false);
    });
  }, [studentId, selectedYearId, selectedTerm]);

  if (!studentId) return null;

  const getClassLabel = (cid) => {
    const c = classrooms.find((x) => x.class_id === cid);
    return c ? `${c.grade_name}/${c.room_name}` : cid || '-';
  };

  const s = data?.student;
  const photo = s?.photo_data_url || (s?.photo_drive_id ? `https://drive.google.com/thumbnail?id=${s.photo_drive_id}&sz=w300` : '');
  const latestHealth = data?.healthHistory?.[data.healthHistory.length - 1];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 bg-teal-700 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {photo ? (
              <img src={photo} alt="" className="w-12 h-12 rounded-2xl object-cover border-2 border-white/40 shrink-0" />
            ) : (
              <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
                <UserCircle2 className="w-7 h-7" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-[11px] text-teal-100">โปรไฟล์นักเรียน 360° • ปีการศึกษา {selectedYearId}/{selectedTerm}</p>
              <h3 className="font-heading font-bold text-lg truncate">
                {s ? `${s.prefix}${s.first_name} ${s.last_name}` : 'กำลังโหลด...'}
              </h3>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          {loading || !s ? (
            <p className="text-center text-sm text-slate-400 py-10">กำลังรวมข้อมูลนักเรียนทั้ง 5 โมดูล...</p>
          ) : (
            <>
              {/* 1. Personal Info */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs bg-slate-50 rounded-2xl p-4 border border-slate-200/70">
                <div><span className="text-slate-400 block">ชั้น / เลขที่ / รหัส</span><strong className="text-slate-800">{getClassLabel(s.class_id)} • เลขที่ {s.student_no} • #{s.student_code}</strong></div>
                <div><span className="text-slate-400 block">เลข ปชช.</span><strong className="font-mono text-slate-800">{s.citizen_id || '-'}</strong></div>
                <div><span className="text-slate-400 block">วันเกิด / หมู่เลือด</span><strong className="text-slate-800">{s.dob || '-'} ({s.blood_type || '-'})</strong></div>
                <div><span className="text-slate-400 block">ผู้ปกครอง</span><strong className="text-slate-800">{s.parent_name || '-'}</strong></div>
                <div>
                  <span className="text-slate-400 block">เบอร์โทร</span>
                  {s.parent_phone ? (
                    <a href={`tel:${s.parent_phone}`} className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:underline">
                      <Phone className="w-3 h-3" /> {s.parent_phone}
                    </a>
                  ) : '-'}
                </div>
                <div>
                  <span className="text-slate-400 block">พิกัดบ้าน</span>
                  {s.lat && s.lng ? (
                    <a href={`https://www.google.com/maps?q=${s.lat},${s.lng}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-teal-700 font-medium hover:underline">
                      <MapPin className="w-3 h-3" /> เปิดแผนที่
                    </a>
                  ) : '-'}
                </div>
                <div className="col-span-2 sm:col-span-3"><span className="text-slate-400 block">ที่อยู่</span><strong className="text-slate-800">{s.address || '-'}</strong></div>
              </div>

              {/* 2. Attendance + 3. Care + 4. Health Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-2xl border border-slate-200 p-3.5 space-y-1">
                  <p className="text-xs font-heading font-semibold text-slate-700 flex items-center gap-1.5">
                    <ClipboardCheck className="w-4 h-4 text-teal-700" /> เวลาเรียน
                  </p>
                  <p className="font-heading font-bold text-2xl text-teal-700">{data.attendance.percent}%</p>
                  <p className="text-[11px] text-slate-500">
                    มา {data.attendance.present} • ขาด {data.attendance.absent} • ลา {data.attendance.sick + data.attendance.leave} • สาย {data.attendance.late}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 p-3.5 space-y-1">
                  <p className="text-xs font-heading font-semibold text-slate-700 flex items-center gap-1.5">
                    <HeartHandshake className="w-4 h-4 text-indigo-700" /> ดูแลช่วยเหลือ
                  </p>
                  <p className="text-xs text-slate-700">เยี่ยมบ้าน: <strong>{data.homeVisit ? `แล้ว (${data.homeVisit.visit_date})` : 'ยังไม่เยี่ยม'}</strong></p>
                  <p className="text-xs text-slate-700">คัดกรอง: <strong>{data.screening?.overall_group || 'ยังไม่คัดกรอง'}</strong></p>
                  <p className="text-xs text-slate-700">SDQ: <strong>{data.screening?.sdq_result ? `${data.screening.sdq_result} (${data.screening.sdq_total_score}/40)` : 'ยังไม่ประเมิน'}</strong></p>
                </div>

                <div className="rounded-2xl border border-slate-200 p-3.5 space-y-1">
                  <p className="text-xs font-heading font-semibold text-slate-700 flex items-center gap-1.5">
                    <Scale className="w-4 h-4 text-emerald-700" /> สุขภาพล่าสุด
                  </p>
                  <p className="text-xs text-slate-700">
                    นน. <strong>{latestHealth?.weight_kg || s.weight_kg || '-'}</strong> กก. / สส. <strong>{latestHealth?.height_cm || s.height_cm || '-'}</strong> ซม.
                  </p>
                  {latestHealth?.bmi_status && (
                    <span className={`inline-block text-[11px] px-2 py-0.5 rounded-full border font-medium ${growthBadgeClass(latestHealth.bmi_status)}`}>
                      {latestHealth.bmi_status}
                    </span>
                  )}
                  <p className="text-[11px] text-slate-500 truncate">{latestHealth?.dental_vision_note || 'ไม่มีบันทึกสุขภาพ'}</p>
                </div>
              </div>

              {/* 5. Behavior & Parent Contact Timeline */}
              <div className="rounded-2xl border border-slate-200 p-4 space-y-2">
                <p className="text-xs font-heading font-semibold text-slate-700 flex items-center gap-1.5">
                  <MessageSquareHeart className="w-4 h-4 text-amber-600" /> ประวัติพฤติกรรมและการติดต่อผู้ปกครอง ({data.behaviors.length})
                </p>
                {data.behaviors.length === 0 ? (
                  <p className="text-xs text-slate-400">ยังไม่มีบันทึกพฤติกรรมหรือการติดต่อผู้ปกครอง</p>
                ) : (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {data.behaviors.map((b) => (
                      <div key={b.entry_id} className="text-xs p-2 rounded-xl bg-slate-50 flex items-start justify-between gap-2">
                        <div>
                          <span className="font-mono text-slate-400 mr-1.5">{b.date}</span>
                          <strong className="text-slate-800">{b.title}</strong>
                          {b.detail && <p className="text-slate-500 mt-0.5">{b.detail}</p>}
                        </div>
                        {b.score_delta !== 0 && (
                          <span className={`font-semibold shrink-0 ${b.score_delta > 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                            {b.score_delta > 0 ? `+${b.score_delta}` : b.score_delta}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
          {s && onEdit && (
            <button
              onClick={() => {
                onClose();
                onEdit(s);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 text-white text-sm font-medium hover:bg-teal-800 cursor-pointer"
            >
              <Edit3 className="w-4 h-4" /> แก้ไขข้อมูลนักเรียน
            </button>
          )}
          <button onClick={onClose} className="px-4 py-2 rounded-xl text-sm text-slate-600 hover:bg-slate-200 cursor-pointer">
            ปิดหน้าต่าง
          </button>
        </div>
      </div>
    </div>
  );
}
