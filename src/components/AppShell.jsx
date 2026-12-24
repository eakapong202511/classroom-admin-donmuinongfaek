import React, { useState } from 'react';
import {
  LayoutDashboard,
  Users,
  ClipboardCheck,
  HeartHandshake,
  HeartPulse,
  MessageSquareHeart,
  FileSpreadsheet,
  Settings,
  LogOut,
  KeyRound,
  School,
  Menu,
  X,
  Calendar,
  ChevronRight,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { callGasApi } from '../api/gasClient';
import { resolveSchoolLogoUrl } from '../utils/schoolLogo';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard ภาพรวม', icon: LayoutDashboard, iconBg: 'from-sky-400 to-blue-600' },
  { id: 'students', label: 'ทะเบียนนักเรียน', icon: Users, iconBg: 'from-amber-400 to-orange-500' },
  { id: 'attendance', label: 'เช็กชื่อมาเรียน', icon: ClipboardCheck, iconBg: 'from-emerald-400 to-green-600', badge: 'Daily', badgeCls: 'bg-emerald-500' },
  { id: 'care', label: 'ดูแลช่วยเหลือ & SDQ', icon: HeartHandshake, iconBg: 'from-rose-400 to-pink-600', badge: 'SDQ', badgeCls: 'bg-rose-500' },
  { id: 'health', label: 'โภชนาการ & สุขภาพ', icon: HeartPulse, iconBg: 'from-cyan-400 to-teal-600', badge: 'Plus', badgeCls: 'bg-teal-400 text-teal-950' },
  { id: 'behavior', label: 'พฤติกรรม & โฮมรูม', icon: MessageSquareHeart, iconBg: 'from-violet-400 to-purple-600' },
  { id: 'reports', label: 'ออกรายงาน PDF A4', icon: FileSpreadsheet, iconBg: 'from-amber-400 to-yellow-600', badge: '5 แบบ', badgeCls: 'bg-amber-400 text-slate-900' },
  { id: 'admin', label: 'ตั้งค่าระบบ / โลโก้', icon: Settings, iconBg: 'from-slate-300 to-slate-500', roles: ['ADMIN', 'EXECUTIVE'] },
];

export default function AppShell({ children }) {
  const {
    demoMode,
    schoolInfo,
    academicYears,
    accessibleClassrooms,
    currentUser,
    selectedYearId,
    setSelectedYearId,
    selectedTerm,
    setSelectedTerm,
    selectedClassId,
    setSelectedClassId,
    activePage,
    setActivePage,
    logout,
    showToast,
    refreshBootstrap,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [savingPin, setSavingPin] = useState(false);

  const logoUrl = resolveSchoolLogoUrl(schoolInfo);
  const visibleNav = NAV_ITEMS.filter((item) => !item.roles || item.roles.includes(currentUser?.role));
  const mobileBottomNav = visibleNav.filter((i) => ['dashboard', 'attendance', 'students', 'care'].includes(i.id)).slice(0, 4);

  const roleBadge = {
    ADMIN: { label: 'Admin', cls: 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white' },
    EXECUTIVE: { label: 'ผู้บริหาร', cls: 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white' },
    TEACHER: { label: 'ครูประจำชั้น', cls: 'bg-gradient-to-r from-teal-500 to-emerald-600 text-white' },
  }[currentUser?.role] || { label: 'ผู้ใช้งาน', cls: 'bg-slate-600 text-white' };

  const handleChangePin = async (e) => {
    e.preventDefault();
    if (!/^\d{4,6}$/.test(newPin)) {
      showToast('รหัส PIN ใหม่ต้องเป็นตัวเลข 4–6 หลัก', 'error');
      return;
    }
    setSavingPin(true);
    const res = await callGasApi('changeMyPin', { oldPin, newPin });
    setSavingPin(false);
    if (res.ok) {
      showToast('เปลี่ยนรหัส PIN เรียบร้อยแล้ว', 'success');
      setPinModalOpen(false);
      setOldPin('');
      setNewPin('');
    } else {
      showToast(res.error || 'ไม่สามารถเปลี่ยนรหัส PIN ได้', 'error');
    }
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#edf5fc]">
      {/* Royal-Navy Desktop Sidebar */}
      <aside className="hidden md:flex md:flex-col w-64 shrink-0 sidebar-royal text-white sticky top-0 h-screen no-print">
        {/* Centered Logo & School Brand */}
        <div className="px-4 pt-5 pb-4 text-center border-b border-white/10">
          <div className="w-16 h-16 mx-auto rounded-full bg-white shadow-lg ring-4 ring-white/20 flex items-center justify-center overflow-hidden mb-2.5">
            {logoUrl ? (
              <img src={logoUrl} alt="ตราโรงเรียน" className="w-full h-full object-contain p-1" />
            ) : (
              <School className="w-8 h-8 text-[#0d3b7d]" />
            )}
          </div>
          <span className="inline-block px-3 py-0.5 rounded-full bg-gradient-to-r from-amber-300 to-yellow-400 text-[#0d2d5c] font-heading font-bold text-[10px] tracking-wide shadow-sm mb-1.5">
            CLASSROOM PORTAL
          </span>
          <p className="font-heading font-semibold text-sm text-white leading-snug">
            {schoolInfo.school_name || 'โรงเรียนบ้านดอนมุยหนองแฝก'}
          </p>
          <p className="text-[11px] text-sky-200/80 truncate mt-0.5">
            {schoolInfo.school_affiliation || 'สพป.สกลนคร เขต 3'}
          </p>
        </div>

        {/* Navigation Links */}
        <div className="px-3 pt-3 pb-1 text-[11px] font-medium text-sky-200/70">เมนูหลักระบบธุรการชั้นเรียน</div>
        <nav className="flex-1 overflow-y-auto px-3 pb-3 space-y-1">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActivePage(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-[13px] font-medium transition-all cursor-pointer ${
                  active
                    ? 'btn-glossy-blue font-semibold'
                    : 'text-sky-100/90 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 shadow-xs ${
                      active ? 'bg-white/20 text-white' : `bg-gradient-to-br ${item.iconBg} text-white`
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </span>
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge && (
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full font-bold shrink-0 ${
                      active ? 'bg-white/25 text-white' : item.badgeCls || 'bg-sky-500 text-white'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Action Buttons (like reference) */}
        <div className="p-3 border-t border-white/10 space-y-2 bg-[#082756]/50">
          <button
            onClick={() => setActivePage('reports')}
            className="w-full py-2 px-3 rounded-full btn-glossy-green text-xs font-heading font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            ส่งออก Excel & PDF A4
          </button>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={() => setPinModalOpen(true)}
              className="py-1.5 px-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-[11px] text-sky-100 flex items-center justify-center gap-1 cursor-pointer"
            >
              <KeyRound className="w-3 h-3" /> เปลี่ยน PIN
            </button>
            <button
              onClick={logout}
              className="py-1.5 px-2 rounded-full bg-rose-500/20 hover:bg-rose-500/35 border border-rose-300/30 text-[11px] text-rose-100 flex items-center justify-center gap-1 cursor-pointer"
            >
              <LogOut className="w-3 h-3" /> ออกระบบ
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 md:pb-0">
        {/* Theme 2 Modern Flat-3D Vector School Header Banner */}
        <header
          className="relative overflow-hidden border-b border-sky-200/80 px-4 md:px-6 pt-5 pb-6 no-print bg-cover bg-right md:bg-center"
          style={{ backgroundImage: "url('/bg-header.jpg')" }}
        >
          {/* Soft left-side sky glaze for crisp title contrast while keeping schoolhouse vivid on right */}
          <div className="absolute inset-0 bg-gradient-to-r from-[#d8f1ff]/80 via-[#e8f7ff]/35 to-transparent pointer-events-none" />

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Left Title + Badges */}
            <div className="flex items-center gap-3.5">
              <div className="w-13 h-13 rounded-full bg-white shadow-md ring-2 ring-white flex items-center justify-center overflow-hidden shrink-0">
                {logoUrl ? (
                  <img src={logoUrl} alt="โลโก้โรงเรียน" className="w-full h-full object-contain p-1" />
                ) : (
                  <School className="w-7 h-7 text-[#0d3b7d]" />
                )}
              </div>
              <div className="min-w-0">
                <h1
                  className="font-heading font-bold text-xl md:text-2xl text-[#0b3570] tracking-tight"
                  style={{ textShadow: '0 2px 0 rgba(255,255,255,0.9)' }}
                >
                  ระบบธุรการชั้นเรียนครบวงจร
                </h1>
                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#0d3b7d] text-white text-[11px] font-semibold shadow-xs">
                    ภาคเรียนที่ {selectedTerm}/{selectedYearId}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-300 to-yellow-400 text-[#0d2d5c] text-[11px] font-bold shadow-xs">
                    {schoolInfo.school_name || 'โรงเรียนบ้านดอนมุยหนองแฝก'}
                  </span>
                </div>
              </div>
            </div>

            {/* Right Floating White Pill Toolbar */}
            <div className="flex flex-wrap items-center gap-1.5 bg-white/90 backdrop-blur rounded-full px-2.5 py-1.5 shadow-md border border-white self-start lg:self-center">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-medium">
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                {demoMode ? 'โหมดทดสอบ' : 'เชื่อมต่อ GAS'}
              </span>
              <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold shadow-xs ${roleBadge.cls}`}>
                {roleBadge.label} • {currentUser?.full_name?.split(' ')[0]}
              </span>
              <button
                onClick={() => setActivePage('students')}
                className="px-3 py-1 rounded-full btn-glossy-blue text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Upload className="w-3 h-3" /> + อัปโหลด DMC
              </button>
              <button
                onClick={logout}
                className="px-2.5 py-1 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-medium cursor-pointer"
              >
                ออกจากระบบ
              </button>
            </div>
          </div>
        </header>

        {/* Prominent Animated Filter Strip (ตัวกรองข้อมูลหลัก) */}
        <div className="px-4 md:px-6 pt-3 no-print">
          <div className="bg-white/95 rounded-2xl border border-sky-100 shadow-sm px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-heading font-semibold text-slate-600">ตัวกรองข้อมูลหลัก:</span>

              {/* Animated Glossy Year & Term Pill */}
              <div className="filter-pill-year inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-heading font-semibold">
                <Calendar className="w-4 h-4 text-amber-300 shrink-0" />
                <select
                  aria-label="ปีการศึกษา"
                  value={selectedYearId}
                  onChange={(e) => setSelectedYearId(e.target.value)}
                  className="bg-transparent text-white font-semibold focus:outline-none cursor-pointer"
                >
                  {academicYears.map((y) => (
                    <option key={y.year_id} value={y.year_id}>
                      ปีการศึกษา {y.year_id}
                    </option>
                  ))}
                </select>
                <span className="text-sky-200/70">|</span>
                <select
                  aria-label="ภาคเรียน"
                  value={selectedTerm}
                  onChange={(e) => setSelectedTerm(Number(e.target.value))}
                  className="bg-transparent text-white font-semibold focus:outline-none cursor-pointer"
                >
                  <option value={1}>ภาคเรียนที่ 1</option>
                  <option value={2}>ภาคเรียนที่ 2</option>
                </select>
              </div>

              {/* Animated Glossy Classroom Switcher Pill */}
              <div className="filter-pill-class inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-heading font-semibold">
                <span className="w-2 h-2 rounded-full bg-amber-300 animate-pulse shrink-0" />
                <select
                  aria-label="ห้องเรียน"
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="bg-transparent text-white font-semibold focus:outline-none cursor-pointer"
                >
                  {currentUser?.role !== 'TEACHER' && <option value="ALL">ทุกห้องเรียน (ทั้งโรงเรียน)</option>}
                  {accessibleClassrooms.map((c) => (
                    <option key={c.class_id} value={c.class_id}>
                      เฉพาะชั้น {c.grade_name}/{c.room_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              onClick={() => {
                refreshBootstrap();
                showToast('อัปเดตข้อมูลล่าสุดแล้ว', 'info');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-sky-50 hover:bg-sky-100 border border-sky-200 text-xs font-semibold text-[#0d3b7d] transition-all hover:-translate-y-0.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-blue-600" />
              รีเฟรชข้อมูล
            </button>
          </div>
        </div>

        {/* Page Body */}
        <main className="flex-1 p-4 md:p-6 max-w-7xl w-full mx-auto">{children}</main>

        {/* Theme 2 Modern Flat-3D Vector Meadow & Wildflowers Footer Strip */}
        <footer
          className="relative h-20 md:h-24 w-full overflow-hidden mt-4 no-print pointer-events-none bg-cover bg-bottom"
          style={{ backgroundImage: "url('/bg-footer.jpg')" }}
        >
          <div className="absolute inset-x-0 top-0 h-8 bg-gradient-to-b from-[#edf5fc] via-[#edf5fc]/60 to-transparent" />
        </footer>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur border-t border-sky-100 px-2 py-1.5 flex items-center justify-around shadow-lg no-print">
        {mobileBottomNav.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                setActivePage(item.id);
                setMobileMenuOpen(false);
              }}
              className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-2xl text-[11px] font-medium ${
                active ? 'btn-glossy-blue' : 'text-slate-500'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label.split(' ')[0]}</span>
            </button>
          );
        })}
        <button
          onClick={() => setMobileMenuOpen(true)}
          className="flex flex-col items-center gap-0.5 px-3 py-1 rounded-2xl text-[11px] font-medium text-slate-500"
        >
          <Menu className="w-4 h-4" />
          <span>เมนูอื่น</span>
        </button>
      </nav>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 bg-slate-900/50 flex justify-end no-print">
          <div className="w-72 sidebar-royal text-white h-full flex flex-col p-4 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-white/15">
              <div>
                <p className="font-heading font-semibold text-sm">{currentUser?.prefix}{currentUser?.full_name}</p>
                <span className="text-[11px] text-sky-200">{roleBadge.label}</span>
              </div>
              <button onClick={() => setMobileMenuOpen(false)} className="p-1.5 rounded-xl bg-white/15">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto py-3 space-y-1">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActivePage(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium ${
                      activePage === item.id ? 'btn-glossy-blue' : 'text-sky-100 hover:bg-white/10'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4" />
                      {item.label}
                    </span>
                    <ChevronRight className="w-4 h-4 opacity-50" />
                  </button>
                );
              })}
            </div>
            <div className="pt-3 border-t border-white/15 grid grid-cols-2 gap-2">
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  setPinModalOpen(true);
                }}
                className="py-2 text-xs font-medium rounded-full bg-white/15 text-white"
              >
                เปลี่ยน PIN
              </button>
              <button onClick={logout} className="py-2 text-xs font-medium rounded-full btn-glossy-rose">
                ออกจากระบบ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Change PIN Modal */}
      {pinModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl">
            <h3 className="font-heading font-semibold text-lg text-slate-900 mb-1">เปลี่ยนรหัส PIN ของฉัน</h3>
            <p className="text-xs text-slate-500 mb-4">กำหนดรหัสตัวเลข 4–6 หลักสำหรับเข้าสู่ระบบครั้งถัดไป</p>
            <form onSubmit={handleChangePin} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">รหัส PIN เดิม</label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={oldPin}
                  onChange={(e) => setOldPin(e.target.value.replace(/\D/g, ''))}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">รหัส PIN ใหม่ (4–6 หลัก)</label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-blue-600"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPinModalOpen(false)}
                  className="px-4 py-2 rounded-full text-sm font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={savingPin}
                  className="px-5 py-2 rounded-full text-sm font-medium btn-glossy-blue cursor-pointer disabled:opacity-50"
                >
                  {savingPin ? 'กำลังบันทึก...' : 'บันทึกรหัสใหม่'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
