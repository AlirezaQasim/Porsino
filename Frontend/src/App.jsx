import React from 'react';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/themecontext';
import { RouterProvider, useLocation } from './lib/router';
import ProtectedRoute from './components/common/ProtectedRoute';

import LanguageSelection from './pages/Main/sellang';
import MainPage from './pages/Main/main';
import LoginPage from './pages/Auth/login';
import SignupPage from './pages/Auth/signup';
import ForgetPasswordPage from './pages/Auth/forgetpass';
import DashboardPage from './pages/Users/dashboard';
import UserProfilePage from './pages/Users/userprofile';
import ExamHubPage from './pages/Exam/ExamHubPage';
import ExamRunnerPage from './pages/Exam/ExamRunnerPage';
import ReportCardPage from './pages/Exam/ReportCardPage';
import QuestionBankPage from './pages/Questions/QuestionBankPage';
import QuestionDesignPage from './pages/Questions/QuestionDesignPage';
import ArchivePage from './pages/Questions/ArchivePage';
import GradingWorkspacePage from './pages/Grading/GradingWorkspacePage';
import SupportTicketsPage from './pages/Support/SupportTicketsPage';
import UsersManagementPage from './pages/Admin/UsersManagementPage';
import RbacMatrixPage from './pages/Admin/RbacMatrixPage';
import AuditLogsPage from './pages/Admin/AuditLogsPage';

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
        <ProtectedRoute requiredPermissions={['exams.take']}>
          <ExamHubPage />
        </ProtectedRoute>
      );
    case '/report-cards':
      return (
        <ProtectedRoute requiredPermissions={['exams.results_own']}>
          <ReportCardPage />
        </ProtectedRoute>
      );
    case '/questions':
      return (
        <ProtectedRoute requiredPermissions={['questions.view']}>
          <QuestionBankPage />
        </ProtectedRoute>
      );
    case '/questions/design':
      return (
        <ProtectedRoute requiredPermissions={['questions.create', 'questions.update', 'questions.import', 'exams.create', 'exams.manage']}>
          <QuestionDesignPage />
        </ProtectedRoute>
      );
    case '/questions/archive':
      return (
        <ProtectedRoute requiredPermissions={['questions.view', 'questions.delete', 'exams.manage']}>
          <ArchivePage />
        </ProtectedRoute>
      );
    case '/grading':
      return (
        <ProtectedRoute requiredPermissions={['grading.view_queue']}>
          <GradingWorkspacePage />
        </ProtectedRoute>
      );
    case '/support':
      return (
        <ProtectedRoute requiredPermissions={['tickets.view_own', 'tickets.view_all']}>
          <SupportTicketsPage />
        </ProtectedRoute>
      );
    case '/admin/users':
      return (
        <ProtectedRoute requiredPermissions={['users.view']}>
          <UsersManagementPage />
        </ProtectedRoute>
      );
    case '/admin/rbac':
      return (
        <ProtectedRoute requiredPermissions={['rbac.view']}>
          <RbacMatrixPage />
        </ProtectedRoute>
      );
    case '/admin/audit':
      return (
        <ProtectedRoute requiredPermissions={['audit.view']}>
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
          <AppRoutes />
        </ThemeProvider>
      </AuthProvider>
    </RouterProvider>
  );
}

export default App;
