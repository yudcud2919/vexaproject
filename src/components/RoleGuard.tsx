import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

interface RoleGuardProps {
  allowedRole: 'student' | 'teacher' | 'admin';
  children: React.ReactNode;
}

export const RoleGuard: React.FC<RoleGuardProps> = ({ allowedRole, children }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f3f6fa] text-sm font-semibold text-slate-500">
        Đang xác thực phiên đăng nhập...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // System admin can access /admin AND inspect both /dashboard (teacher) and /student portals
  if (user.role === 'admin') {
    return <>{children}</>;
  }

  if (user.role !== allowedRole) {
    return <Navigate to={user.role === 'teacher' ? '/dashboard' : '/student'} replace />;
  }

  return <>{children}</>;
};
