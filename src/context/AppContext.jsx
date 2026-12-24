import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { callGasApi, getSavedToken, saveToken, isDemoMode } from '../api/gasClient';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [loading, setLoading] = useState(true);
  const [demoMode, setDemoMode] = useState(false);
  const [schoolInfo, setSchoolInfo] = useState({});
  const [academicYears, setAcademicYears] = useState([]);
  const [classrooms, setClassrooms] = useState([]);
  const [teachers, setTeachers] = useState([]);

  const [currentUser, setCurrentUser] = useState(null);
  const [selectedYearId, setSelectedYearId] = useState('2569');
  const [selectedTerm, setSelectedTerm] = useState(1);
  const [selectedClassId, setSelectedClassId] = useState('ALL');
  const [activePage, setActivePage] = useState('dashboard');
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type, id: Date.now() });
    setTimeout(() => {
      setToast((prev) => (prev && Date.now() - prev.id >= 3400 ? null : prev));
    }, 3500);
  }, []);

  const refreshBootstrap = useCallback(async () => {
    const res = await callGasApi('getBootstrap');
    setDemoMode(isDemoMode() || Boolean(res.demo));
    if (res.ok && res.data) {
      setSchoolInfo(res.data.schoolInfo || {});
      const years = res.data.academicYears || [];
      setAcademicYears(years);
      setClassrooms(res.data.classrooms || []);
      setTeachers(res.data.teachers || []);

      const activeYear = years.find((y) => y.is_current) || years[0];
      if (activeYear) {
        setSelectedYearId(String(activeYear.year_id));
        setSelectedTerm(Number(activeYear.active_term || 1));
      }
    }
  }, []);

  useEffect(() => {
    (async () => {
      setLoading(true);
      await refreshBootstrap();
      const token = getSavedToken();
      if (token) {
        const me = await callGasApi('getMe');
        if (me.ok && me.data) {
          setCurrentUser(me.data);
          if (me.data.role === 'TEACHER' && me.data.assigned_class_ids?.length > 0) {
            setSelectedClassId(me.data.assigned_class_ids[0]);
          }
        } else {
          saveToken('');
        }
      }
      setLoading(false);
    })();
  }, [refreshBootstrap]);

  const login = async (userId, pin) => {
    const res = await callGasApi('loginWithPin', { userId, pin });
    if (res.ok && res.data) {
      saveToken(res.data.token);
      setCurrentUser(res.data.user);
      if (res.data.user.role === 'TEACHER' && res.data.user.assigned_class_ids?.length > 0) {
        setSelectedClassId(res.data.user.assigned_class_ids[0]);
      } else {
        setSelectedClassId('ALL');
      }
      setActivePage('dashboard');
      showToast(`ยินดีต้อนรับ ${res.data.user.prefix}${res.data.user.full_name}`, 'success');
    }
    return res;
  };

  const logout = async () => {
    await callGasApi('logout');
    saveToken('');
    setCurrentUser(null);
    setActivePage('dashboard');
    showToast('ออกจากระบบเรียบร้อยแล้ว', 'info');
  };

  // ห้องเรียนที่ผู้ใช้ปัจจุบันมีสิทธิ์เข้าถึง
  const accessibleClassrooms =
    currentUser?.role === 'TEACHER'
      ? classrooms.filter((c) => currentUser.assigned_class_ids?.includes(c.class_id))
      : classrooms;

  return (
    <AppContext.Provider
      value={{
        loading,
        demoMode,
        schoolInfo,
        academicYears,
        classrooms,
        accessibleClassrooms,
        teachers,
        currentUser,
        selectedYearId,
        setSelectedYearId,
        selectedTerm,
        setSelectedTerm,
        selectedClassId,
        setSelectedClassId,
        activePage,
        setActivePage,
        toast,
        showToast,
        login,
        logout,
        refreshBootstrap,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}
