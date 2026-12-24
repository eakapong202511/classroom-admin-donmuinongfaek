import React, { useState } from 'react';
import { School, Search, ArrowLeft, ShieldCheck, UserCheck, ChevronRight, LogIn } from 'lucide-react';
import { useApp } from '../context/AppContext';
import PinNumpad from '../components/PinNumpad';
import { resolveSchoolLogoUrl } from '../utils/schoolLogo';

export default function LoginPage() {
  const { schoolInfo, teachers, classrooms, login, demoMode } = useApp();
  const [search, setSearch] = useState('');
  const [selectedUser, setSelectedUser] = useState(null);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const filteredTeachers = teachers.filter((t) =>
    `${t.prefix}${t.full_name} ${t.position}`.toLowerCase().includes(search.toLowerCase())
  );

  const getClassLabels = (ids = []) => {
    if (!ids.length) return '';
    return ids
      .map((id) => {
        const c = classrooms.find((cl) => cl.class_id === id);
        return c ? `${c.grade_name}/${c.room_name}` : id;
      })
      .join(', ');
  };

  const handleLogin = async () => {
    if (!selectedUser || pin.length < 4) return;
    setError('');
    setSubmitting(true);
    const res = await login(selectedUser.user_id, pin);
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || 'รหัส PIN ไม่ถูกต้อง');
      setPin('');
    }
  };

  return (
    <div
      className="min-h-screen relative overflow-hidden flex items-center justify-center px-4 py-4 bg-cover bg-center"
      style={{ backgroundImage: "url('/bg-header.jpg')" }}
    >
      {/* Soft airy backdrop wash so the centered login card stands out cleanly */}
      <div className="absolute inset-0 bg-[#e6f5ff]/35 backdrop-blur-[1px] pointer-events-none" />

      <div className="relative z-10 w-full max-w-[560px] bg-white/94 backdrop-blur-md rounded-3xl shadow-[0_24px_56px_rgba(13,59,125,0.26)] overflow-hidden ring-2 ring-white/85 border border-sky-100">
        {/* Header — balanced height so the full card fills ~85% of viewport cleanly without scrolling */}
        <div className="bg-gradient-to-r from-[#0d3b7d] via-[#1764c7] to-[#2388e6] px-7 py-6 text-white flex items-center gap-5">
          <div className="w-20 h-20 rounded-full bg-white shadow-lg ring-4 ring-white/35 flex items-center justify-center shrink-0 overflow-hidden">
            {resolveSchoolLogoUrl(schoolInfo) ? (
              <img src={resolveSchoolLogoUrl(schoolInfo)} alt="โลโก้โรงเรียน" className="w-full h-full object-contain p-1.5" />
            ) : (
              <School className="w-10 h-10 text-[#0d3b7d]" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="inline-block px-3 py-0.5 rounded-full bg-gradient-to-r from-amber-300 to-yellow-400 text-[#0d2d5c] font-heading font-bold text-[11px] tracking-wide shadow-xs">
                CLASSROOM PORTAL
              </span>
              {demoMode && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 text-white text-[11px]">
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-300" />
                  PIN ทดสอบ: <strong>1234</strong>
                </span>
              )}
            </div>
            <h1 className="font-heading font-bold text-2xl tracking-tight truncate">
              {schoolInfo.school_name || 'โรงเรียนบ้านดอนมุยหนองแฝก'}
            </h1>
            <p className="text-sky-100 text-xs mt-0.5">ระบบธุรการชั้นเรียนแบบครบวงจร</p>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 sm:p-7 min-h-[470px] flex flex-col justify-between">
          {!selectedUser ? (
            <div className="flex-1 flex flex-col">
              <div className="flex items-center justify-between gap-2 mb-3.5">
                <div>
                  <h2 className="font-heading font-bold text-lg text-[#0d3b7d]">1. เลือกชื่อผู้ใช้งาน</h2>
                  <p className="text-xs text-slate-500">แตะชื่อครูประจำชั้นหรือผู้บริหารเพื่อป้อนรหัส PIN</p>
                </div>
                <span className="text-xs font-semibold px-3 py-1 rounded-full bg-sky-50 border border-sky-200 text-blue-700">
                  {filteredTeachers.length} บัญชี
                </span>
              </div>

              <div className="relative mb-3.5">
                <Search className="w-4 h-4 text-blue-500 absolute left-4 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="ค้นหาชื่อครู หรือตำแหน่ง..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-11 pr-4 py-2.5 rounded-full bg-sky-50/70 border border-sky-200 text-sm focus:outline-none focus:border-blue-500 focus:bg-white transition-all"
                />
              </div>

              <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1 py-0.5">
                {filteredTeachers.map((t) => (
                  <button
                    key={t.user_id}
                    type="button"
                    onClick={() => {
                      setSelectedUser(t);
                      setPin('');
                      setError('');
                    }}
                    className="login-user-card w-full flex items-center gap-3.5 p-3 rounded-2xl text-left cursor-pointer group"
                  >
                    <div
                      className={`w-12 h-12 rounded-2xl font-heading font-bold text-lg flex items-center justify-center shrink-0 text-white shadow-md ring-2 ring-white transition-transform duration-200 group-hover:scale-110 group-hover:rotate-3 ${
                        t.role === 'ADMIN'
                          ? 'bg-gradient-to-br from-amber-400 via-orange-500 to-rose-500'
                          : t.role === 'EXECUTIVE'
                            ? 'bg-gradient-to-br from-indigo-500 via-purple-600 to-fuchsia-600'
                            : 'bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-600'
                      }`}
                    >
                      {t.full_name?.slice(0, 1)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-heading font-bold text-[15px] text-slate-900 group-hover:text-[#0d3b7d] truncate">
                        {t.prefix}
                        {t.full_name}
                      </p>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {t.position}
                        {t.assigned_class_ids?.length > 0 && ` • ${getClassLabels(t.assigned_class_ids)}`}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`text-[11px] px-2.5 py-1 rounded-full font-bold shadow-xs ${
                          t.role === 'ADMIN'
                            ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-white'
                            : t.role === 'EXECUTIVE'
                              ? 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white'
                              : 'bg-gradient-to-r from-sky-500 to-blue-600 text-white'
                        }`}
                      >
                        {t.role === 'ADMIN' ? 'ผู้ดูแลระบบ' : t.role === 'EXECUTIVE' ? 'ผู้บริหาร' : 'ครูประจำชั้น'}
                      </span>
                      <ChevronRight className="login-arrow w-4 h-4 text-sky-400" />
                    </div>
                  </button>
                ))}
                {filteredTeachers.length === 0 && (
                  <p className="text-center text-sm text-slate-400 py-8">ไม่พบรายชื่อที่ค้นหา</p>
                )}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col justify-between">
              {/* Selected user bar with inline Back button */}
              <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-gradient-to-r from-sky-50 to-blue-50/70 border border-sky-200 mb-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-sky-500 to-blue-700 text-white flex items-center justify-center shrink-0 shadow-sm">
                    <UserCheck className="w-6 h-6" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-heading font-bold text-base text-[#0d3b7d] truncate">
                      {selectedUser.prefix}
                      {selectedUser.full_name}
                    </p>
                    <p className="text-xs text-slate-600 truncate">{selectedUser.position}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedUser(null);
                    setPin('');
                    setError('');
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white hover:bg-sky-100 border border-sky-200 text-xs font-semibold text-[#0d3b7d] shrink-0 cursor-pointer transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  เปลี่ยนผู้ใช้
                </button>
              </div>

              <div className="my-auto py-1">
                <p className="text-center text-sm text-slate-500 mb-3">
                  ป้อนรหัส PIN 4–6 หลัก แล้วกดปุ่ม <strong>Enter</strong> หรือ <strong>เข้าสู่ระบบ</strong>
                </p>

                {error && (
                  <div className="mb-3 px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs text-center font-semibold">
                    {error}
                  </div>
                )}

                <PinNumpad value={pin} onChange={setPin} onSubmit={handleLogin} disabled={submitting} />
              </div>

              <button
                type="button"
                disabled={submitting || pin.length < 4}
                onClick={handleLogin}
                className="mt-5 w-full py-3.5 rounded-full btn-glossy-blue font-heading font-bold text-base flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
              >
                <LogIn className="w-5 h-5" />
                {submitting ? 'กำลังตรวจสอบ...' : 'เข้าสู่ระบบ'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
