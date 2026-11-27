import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

export interface AuthUser {
  id: number;
  username: string;
  fullName: string;
  role: 'student' | 'teacher' | 'admin';
  provider: 'local' | 'google';
  email: string | null;
  avatarUrl: string | null;
  school?: string;
  phone?: string;
  bio?: string;
  createdAt: string;
}

export interface ProfileUpdatePayload {
  fullName: string;
  email?: string;
  school?: string;
  phone?: string;
  bio?: string;
  avatarUrl?: string | null;
}

export interface LoginLogEntry {
  id: number;
  userId: number | null;
  username: string;
  provider: 'local' | 'google';
  status: 'success' | 'failed';
  ipAddress: string;
  userAgent: string;
  loggedInAt: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  loading: boolean;
  login: (params: {
    username: string;
    password: string;
    role: 'student' | 'teacher';
  }) => Promise<AuthUser>;
  register: (params: {
    username: string;
    password: string;
    fullName: string;
    role: 'student' | 'teacher';
  }) => Promise<AuthUser>;
  loginWithGoogleCredential: (params: {
    credential: string;
    role: 'student' | 'teacher';
  }) => Promise<AuthUser>;
  loginWithDevGoogle: (params: {
    email: string;
    name: string;
    role: 'student' | 'teacher';
  }) => Promise<AuthUser>;
  fetchLoginLogs: () => Promise<LoginLogEntry[]>;
  updateProfile: (payload: ProfileUpdatePayload) => Promise<AuthUser>;
  changePassword: (params: { currentPassword: string; newPassword: string }) => Promise<void>;
  logout: () => void;
}

const TOKEN_STORAGE_KEY = 'azota_auth_token';

const AuthContext = createContext<AuthContextValue | null>(null);

async function parseApiResponse(res: Response) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Yêu cầu thất bại. Vui lòng thử lại.');
  }
  return data;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_STORAGE_KEY));
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(localStorage.getItem(TOKEN_STORAGE_KEY)));

  const persistSession = useCallback((nextToken: string, nextUser: AuthUser) => {
    localStorage.setItem(TOKEN_STORAGE_KEY, nextToken);
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data) => {
        if (!cancelled && data.user) {
          setUser(data.user);
        }
      })
      .catch(() => {
        if (!cancelled) {
          logout();
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token, logout]);

  const login = useCallback(
    async ({
      username,
      password,
      role,
    }: {
      username: string;
      password: string;
      role: 'student' | 'teacher';
    }) => {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, role }),
      });
      const data = await parseApiResponse(res);
      persistSession(data.token, data.user);
      return data.user as AuthUser;
    },
    [persistSession]
  );

  const register = useCallback(
    async ({
      username,
      password,
      fullName,
      role,
    }: {
      username: string;
      password: string;
      fullName: string;
      role: 'student' | 'teacher';
    }) => {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, fullName, role }),
      });
      const data = await parseApiResponse(res);
      persistSession(data.token, data.user);
      return data.user as AuthUser;
    },
    [persistSession]
  );

  const loginWithGoogleCredential = useCallback(
    async ({ credential, role }: { credential: string; role: 'student' | 'teacher' }) => {
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential, role }),
      });
      const data = await parseApiResponse(res);
      persistSession(data.token, data.user);
      return data.user as AuthUser;
    },
    [persistSession]
  );

  const loginWithDevGoogle = useCallback(
    async ({
      email,
      name,
      role,
    }: {
      email: string;
      name: string;
      role: 'student' | 'teacher';
    }) => {
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ devGoogleAccount: { email, name }, role }),
      });
      const data = await parseApiResponse(res);
      persistSession(data.token, data.user);
      return data.user as AuthUser;
    },
    [persistSession]
  );

  const fetchLoginLogs = useCallback(async () => {
    if (!token) return [];
    const res = await fetch('/api/auth/logs', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await parseApiResponse(res);
    return (data.logs || []) as LoginLogEntry[];
  }, [token]);

  const updateProfile = useCallback(
    async (payload: ProfileUpdatePayload) => {
      if (!token) throw new Error('Bạn chưa đăng nhập.');
      const res = await fetch('/api/auth/profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await parseApiResponse(res);
      if (data.user) {
        setUser(data.user);
        return data.user as AuthUser;
      }
      throw new Error('Không thể cập nhật hồ sơ.');
    },
    [token]
  );

  const changePassword = useCallback(
    async ({ currentPassword, newPassword }: { currentPassword: string; newPassword: string }) => {
      if (!token) throw new Error('Bạn chưa đăng nhập.');
      const res = await fetch('/api/auth/password', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      await parseApiResponse(res);
    },
    [token]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        login,
        register,
        loginWithGoogleCredential,
        loginWithDevGoogle,
        fetchLoginLogs,
        updateProfile,
        changePassword,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
