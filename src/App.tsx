import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { RoleGuard } from './components/RoleGuard';
import { RouteTransitionLoader } from './components/RouteTransitionLoader';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { DashboardPage } from './pages/DashboardPage';
import { DocxUploadPage } from './pages/DocxUploadPage';
import { StudentPortalPage } from './pages/StudentPortalPage';
import { ExamTakePage } from './pages/ExamTakePage';
import { ExamResultPage } from './pages/ExamResultPage';

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <RouteTransitionLoader />
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage defaultMode="login" />} />
            <Route path="/register" element={<LoginPage defaultMode="register" />} />
            <Route
              path="/admin"
              element={
                <RoleGuard allowedRole="admin">
                  <AdminDashboardPage />
                </RoleGuard>
              }
            />
            <Route
              path="/dashboard"
              element={
                <RoleGuard allowedRole="teacher">
                  <DashboardPage />
                </RoleGuard>
              }
            />
            <Route
              path="/dashboard/upload-docx"
              element={
                <RoleGuard allowedRole="teacher">
                  <DocxUploadPage />
                </RoleGuard>
              }
            />
            <Route
              path="/student"
              element={
                <RoleGuard allowedRole="student">
                  <StudentPortalPage />
                </RoleGuard>
              }
            />
            <Route path="/exam/intro" element={<ExamTakePage />} />
            <Route path="/exam/intro/:examId" element={<ExamTakePage />} />
            <Route path="/exam" element={<ExamTakePage />} />
            <Route path="/exam/:examId" element={<ExamTakePage />} />
            <Route path="/exam/result" element={<ExamResultPage />} />
            <Route path="/exam/result/:submissionId" element={<ExamResultPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
};

export default App;
