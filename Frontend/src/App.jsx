import React, { Suspense, lazy } from 'react';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/themecontext';
import { RouterProvider, useLocation } from './lib/router';
import ProtectedRoute from './components/common/ProtectedRoute';

const LanguageSelection = lazy(() => import('./pages/Main/sellang'));
const MainPage = lazy(() => import('./pages/Main/main'));
const LoginPage = lazy(() => import('./pages/Auth/login'));
const SignupPage = lazy(() => import('./pages/Auth/signup'));
const ForgetPasswordPage = lazy(() => import('./pages/Auth/forgetpass'));
const DashboardPage = lazy(() => import('./pages/Users/dashboard'));
const UserProfilePage = lazy(() => import('./pages/Users/userprofile'));
const ExamHubPage = lazy(() => import('./pages/Exam/ExamHubPage'));
const ExamRunnerPage = lazy(() => import('./pages/Exam/ExamRunnerPage'));
const ReportCardPage = lazy(() => import('./pages/Exam/ReportCardPage'));
const QuestionBankPage = lazy(() => import('./pages/Questions/QuestionBankPage'));
const QuestionDesignPage = lazy(() => import('./pages/Questions/QuestionDesignPage'));
const ArchivePage = lazy(() => import('./pages/Questions/ArchivePage'));
const GradingWorkspacePage = lazy(() => import('./pages/Grading/GradingWorkspacePage'));
const SupportTicketsPage = lazy(() => import('./pages/Support/SupportTicketsPage'));
const UsersManagementPage = lazy(() => import('./pages/Admin/UsersManagementPage'));
const ExamMonitoringPage = lazy(() => import('./pages/Admin/ExamMonitoringPage'));
const RbacMatrixPage = lazy(() => import('./pages/Admin/RbacMatrixPage'));
const AuditLogsPage = lazy(() => import('./pages/Admin/AuditLogsPage'));

const RouteFallback = () => (
  <div className="min-h-screen flex items-center justify-center p-6">
    <div className="glass-panel px-6 py-4 flex items-center gap-3 text-sm text-[var(--text-muted)]">
      <span className="w-4 h-4 rounded-full border-2 border-[var(--primary)] border-t-transparent animate-spin" />
      <span>...</span>
    </div>
  </div>
);

const AppRoutes = () => {
  const { pathname } = useLocation();

  const attemptMatch = pathname.match(/^\/exams\/attempt\/(\d+)$/);
  if (attemptMatch) {
    return <ExamRunnerPage attemptId={Number(attemptMatch[1])} />;
  }

  const reportMatch = pathname.match(/^\/report-cards\/(\d+)$/);
  if (reportMatch) {
    return (
      <ProtectedRoute requiredPermissions={['exams.results_own', 'grading.view_queue', 'exams.manage']}>
        <ReportCardPage attemptId={Number(reportMatch[1])} />
      </ProtectedRoute>
    );
  }

  switch (pathname) {
    case '/':
      return <LanguageSelection />;
    case '/main':
      return <MainPage />;
    case '/login':
      return <LoginPage />;
    case '/signup':
      return <SignupPage />;
    case '/forgot-password':
      return <ForgetPasswordPage />;
    case '/dashboard':
      return (
        <ProtectedRoute>
          <DashboardPage />
        </ProtectedRoute>
      );
    case '/profile':
      return (
        <ProtectedRoute>
          <UserProfilePage />
        </ProtectedRoute>
      );
    case '/exams':
      return (
        <ProtectedRoute requiredPermissions={['exams.take']} requiredMenu="exams">
          <ExamHubPage />
        </ProtectedRoute>
      );
    case '/report-cards':
      return (
        <ProtectedRoute requiredPermissions={['exams.results_own']} requiredMenu="report_cards">
          <ReportCardPage />
        </ProtectedRoute>
      );
    case '/questions':
      return (
        <ProtectedRoute requiredPermissions={['questions.view']} requiredMenu="questions">
          <QuestionBankPage />
        </ProtectedRoute>
      );
    case '/questions/design':
      return (
        <ProtectedRoute
          requiredPermissions={['questions.create', 'questions.update', 'questions.import', 'exams.create', 'exams.manage']}
          requiredMenu="questions"
        >
          <QuestionDesignPage />
        </ProtectedRoute>
      );
    case '/questions/archive':
      return (
        <ProtectedRoute requiredPermissions={['questions.view', 'questions.delete', 'exams.manage']} requiredMenu="questions">
          <ArchivePage />
        </ProtectedRoute>
      );
    case '/grading':
      return (
        <ProtectedRoute requiredPermissions={['grading.view_queue']} requiredMenu="grading">
          <GradingWorkspacePage />
        </ProtectedRoute>
      );
    case '/support':
      return (
        <ProtectedRoute requiredPermissions={['tickets.view_own', 'tickets.view_all']} requiredMenu="support">
          <SupportTicketsPage />
        </ProtectedRoute>
      );
    case '/admin/users':
      return (
        <ProtectedRoute requiredPermissions={['users.view']} requiredMenu="admin_users">
          <UsersManagementPage />
        </ProtectedRoute>
      );
    case '/admin/monitoring':
      return (
        <ProtectedRoute requiredPermissions={['exams.manage', 'users.view', 'audit.view']} requiredMenu="admin_monitoring">
          <ExamMonitoringPage />
        </ProtectedRoute>
      );
    case '/admin/rbac':
      return (
        <ProtectedRoute requiredPermissions={['rbac.view']} requiredMenu="admin_rbac">
          <RbacMatrixPage />
        </ProtectedRoute>
      );
    case '/admin/audit':
      return (
        <ProtectedRoute requiredPermissions={['audit.view']} requiredMenu="admin_audit">
          <AuditLogsPage />
        </ProtectedRoute>
      );
    default:
      return <MainPage />;
  }
};

function App() {
  return (
    <RouterProvider>
      <AuthProvider>
        <ThemeProvider>
          <Suspense fallback={<RouteFallback />}>
            <AppRoutes />
          </Suspense>
        </ThemeProvider>
      </AuthProvider>
    </RouterProvider>
  );
}

export default App;
