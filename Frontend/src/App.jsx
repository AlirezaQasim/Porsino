import React from 'react';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/themecontext';
import { RouterProvider, useLocation } from './lib/router';
import Login from './pages/Auth/login';
import Signup from './pages/Auth/signup';
import ForgotPasswordPage from './pages/Auth/forgetpass';
import LanguageSelection from './pages/Main/sellang';
import Main from './pages/Main/main';
import DashboardPage from './pages/Users/dashboard';
import UserProfilePage from './pages/Users/userprofile';

const routes = {
  '/': LanguageSelection,
  '/main': Main,
  '/login': Login,
  '/signup': Signup,
  '/forgot-password': ForgotPasswordPage,
  '/dashboard': DashboardPage,
  '/profile': UserProfilePage,
};

function AppRoutes() {
  const { pathname } = useLocation();
  const Page = routes[pathname] || LanguageSelection;
  return <Page />;
}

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
