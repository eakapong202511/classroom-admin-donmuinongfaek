import React from 'react';
import { useApp } from './context/AppContext';
import LoginPage from './pages/LoginPage';
import AppShell from './components/AppShell';
import DashboardPage from './pages/DashboardPage';
import StudentsPage from './pages/StudentsPage';
import AttendancePage from './pages/AttendancePage';
import CarePage from './pages/CarePage';
import HealthPage from './pages/HealthPage';
import BehaviorPage from './pages/BehaviorPage';
import ReportsPage from './pages/ReportsPage';
import AdminSettingsPage from './pages/AdminSettingsPage';
import Toast from './components/Toast';

export default function App() {
  const { loading, currentUser, activePage } = useApp();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="w-10 h-10 mx-auto rounded-full border-4 border-teal-200 border-t-teal-700 animate-spin mb-3" />
          <p className="text-sm text-slate-500 font-medium">กำลังโหลดระบบธุรการชั้นเรียน...</p>
        </div>
      </div>
    );
  }

  return (
    <>
      {!currentUser ? (
        <LoginPage />
      ) : (
        <AppShell>
          {activePage === 'dashboard' && <DashboardPage />}
          {activePage === 'students' && <StudentsPage />}
          {activePage === 'attendance' && <AttendancePage />}
          {activePage === 'care' && <CarePage />}
          {activePage === 'health' && <HealthPage />}
          {activePage === 'behavior' && <BehaviorPage />}
          {activePage === 'reports' && <ReportsPage />}
          {activePage === 'admin' && <AdminSettingsPage />}
        </AppShell>
      )}
      <Toast />
    </>
  );
}
