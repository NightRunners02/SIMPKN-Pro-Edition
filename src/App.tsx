import React, { useState, useEffect, useCallback } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { NotificationProvider } from './context/NotificationContext';
import { LoginView } from './components/auth/LoginView';
import { AppLayout } from './components/layout/AppLayout';
import { ToastContainer } from './components/common/ToastContainer';
import { dbService } from './services/db';
import { applyDocumentFavicon, getCachedFaviconUrl } from './utils/favicon';

// Sidebar Page Modules (1 folder per sidebar menu)
import {
  MahasiswaDashboard,
  DosenDashboard,
  PembimbingLapanganDashboard,
  AdminDashboard,
  SuperAdminDashboard,
} from './pages/dashboard';
import { PKNRegistrationView } from './pages/pkn_registration';
import { CompanyDirectoryView } from './pages/companies';
import { DailyLogsView } from './pages/daily_logs';
import { GuidanceView } from './pages/guidance';
import { ReportsView } from './pages/reports';
import { AssessmentsView } from './pages/assessments';
import { MBKMProgramsView } from './pages/mbkm_programs';
import { CourseConversionView } from './pages/course_conversions';
import { DocumentCenterView } from './pages/documents';
import { CertificateView } from './pages/certificates';
import { AnnouncementsView } from './pages/announcements';
import { ExportReportsView } from './pages/reports_export';
import { AdminManagementView } from './pages/admin_management';
import { ActivityLogsView } from './pages/activity_logs';
import { SystemSettingsView } from './pages/system_settings';
import { ProfileSettingsView } from './pages/profile_settings';

const VALID_SIDEBAR_TABS = new Set([
  'dashboard',
  'pkn_registration',
  'companies',
  'daily_logs',
  'guidance',
  'reports',
  'assessments',
  'mbkm_programs',
  'course_conversions',
  'documents',
  'certificates',
  'announcements',
  'reports_export',
  'admin_management',
  'activity_logs',
  'system_settings',
  'profile_settings',
]);

function resolveTabFromLocation(): string {
  if (typeof window === 'undefined') return 'dashboard';
  const queryTab = new URLSearchParams(window.location.search).get('tab');
  const rawPath = window.location.pathname.replace(/^\/+/, '').split('/')[0];
  const candidate = (queryTab || rawPath || 'dashboard').replace(/-/g, '_').toLowerCase();
  return VALID_SIDEBAR_TABS.has(candidate) ? candidate : 'dashboard';
}

const MainApp: React.FC = () => {
  const { user, role, isLoading } = useAuth();
  const [currentTab, setCurrentTabState] = useState<string>(resolveTabFromLocation);
  const [isSqlModalOpen, setIsSqlModalOpen] = useState<boolean>(false);

  const navigateTab = useCallback((tab: string) => {
    const normalized = VALID_SIDEBAR_TABS.has(tab) ? tab : 'dashboard';
    setCurrentTabState(normalized);

    if (typeof window !== 'undefined') {
      const targetPath = normalized === 'dashboard' ? '/dashboard' : `/${normalized}`;
      if (window.location.pathname !== targetPath || window.location.search) {
        window.history.pushState({ tab: normalized }, '', targetPath);
      }
    }
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setCurrentTabState(resolveTabFromLocation());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    const cached = getCachedFaviconUrl();
    if (cached) {
      applyDocumentFavicon(cached);
    }

    const syncBranding = async () => {
      try {
        const settings = await dbService.getSystemSettings();
        applyDocumentFavicon(settings.favicon_url, settings.app_name);
      } catch {
        applyDocumentFavicon();
      }
    };

    syncBranding();
    const unsub = dbService.subscribe('system_settings', syncBranding);
    return () => unsub();
  }, []);

  if (isLoading) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400">
        <div className="w-10 h-10 border-4 border-slate-300 border-t-slate-900 dark:border-slate-800 dark:border-t-slate-100 rounded-full animate-spin mb-4" />
        <span className="text-xs font-mono">Memuat SIMPKN Informatika UMM...</span>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <LoginView />
        <ToastContainer />
      </>
    );
  }

  const renderDashboard = () => {
    switch (role) {
      case 'dosen_pembimbing':
        return <DosenDashboard onNavigateTab={navigateTab} />;
      case 'pembimbing_lapangan':
        return <PembimbingLapanganDashboard onNavigateTab={navigateTab} />;
      case 'admin_pkn':
        return <AdminDashboard onNavigateTab={navigateTab} />;
      case 'super_admin':
        return <SuperAdminDashboard onNavigateTab={navigateTab} onOpenSqlModal={() => setIsSqlModalOpen(true)} />;
      case 'mahasiswa':
      default:
        return <MahasiswaDashboard onNavigateTab={navigateTab} />;
    }
  };

  const renderContent = () => {
    switch (currentTab) {
      case 'dashboard':
        return renderDashboard();
      case 'pkn_registration':
        return <PKNRegistrationView onNavigateTab={navigateTab} />;
      case 'companies':
        return <CompanyDirectoryView />;
      case 'daily_logs':
        return <DailyLogsView onNavigateTab={navigateTab} />;
      case 'guidance':
        return <GuidanceView onNavigateTab={navigateTab} />;
      case 'reports':
        return <ReportsView onNavigateTab={navigateTab} />;
      case 'assessments':
        return <AssessmentsView onNavigateTab={navigateTab} />;
      case 'mbkm_programs':
        return <MBKMProgramsView />;
      case 'course_conversions':
        return <CourseConversionView />;
      case 'documents':
        return <DocumentCenterView />;
      case 'certificates':
        return <CertificateView />;
      case 'announcements':
        return <AnnouncementsView />;
      case 'reports_export':
        return <ExportReportsView />;
      case 'admin_management':
        return <AdminManagementView />;
      case 'activity_logs':
        return <ActivityLogsView />;
      case 'system_settings':
        return <SystemSettingsView onOpenSqlModal={() => setIsSqlModalOpen(true)} />;
      case 'profile_settings':
        return <ProfileSettingsView />;
      default:
        return renderDashboard();
    }
  };

  return (
    <AppLayout
      currentTab={currentTab}
      setCurrentTab={navigateTab}
      isSqlModalOpen={isSqlModalOpen}
      setIsSqlModalOpen={setIsSqlModalOpen}
    >
      {renderContent()}
    </AppLayout>
  );
};

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <NotificationProvider>
          <MainApp />
        </NotificationProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
