import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  GraduationCap,
  Lock,
  Sparkles,
  User,
  UserCheck,
  UserPlus,
  Zap,
} from 'lucide-react';
import { AzotaLogo } from '../components/AzotaLogo';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { ThemeToggle } from '../components/ThemeToggle';
import { useAuth } from '../context/AuthContext';

interface LoginPageProps {
  defaultMode?: 'login' | 'register';
}

export const LoginPage: React.FC<LoginPageProps> = ({ defaultMode = 'login' }) => {
  const [mode, setMode] = useState<'login' | 'register'>(defaultMode);
  const [role, setRole] = useState<'student' | 'teacher'>('student');
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const navigate = useNavigate();
  const { login, register, loginWithGoogleCredential, loginWithDevGoogle } = useAuth();

  const redirectAfterAuth = (userRole: 'student' | 'teacher' | 'admin') => {
    if (userRole === 'admin') {
      navigate('/admin');
    } else if (userRole === 'teacher') {
      navigate('/dashboard');
    } else {
      navigate('/student');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (mode === 'register') {
      if (password !== confirmPassword) {
        setError('Mật khẩu xác nhận không khớp.');
        return;
      }
      if (password.length < 6) {
        setError('Mật khẩu phải có ít nhất 6 ký tự.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'register') {
        const created = await register({
          username: username.trim(),
          password,
          fullName: fullName.trim() || username.trim(),
          role,
        });
        setSuccessMsg('Đăng ký thành công! Đang chuyển hướng...');
        redirectAfterAuth(created.role);
      } else {
        const loggedIn = await login({
          username: username.trim(),
          password,
          role,
        });
        setSuccessMsg('Đăng nhập thành công!');
        redirectAfterAuth(loggedIn.role);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đã có lỗi xảy ra.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleCredential = async (credential: string) => {
    setError(null);
    setSubmitting(true);
    try {
      const loggedIn = await loginWithGoogleCredential({ credential, role });
      redirectAfterAuth(loggedIn.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng nhập Google thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDevGoogleSelect = async (account: { email: string; name: string }) => {
    setError(null);
    setSubmitting(true);
    try {
      const loggedIn = await loginWithDevGoogle({
        email: account.email,
        name: account.name,
        role,
      });
      redirectAfterAuth(loggedIn.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng nhập Google thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-[#f3f6fa]">
      {/* Left Brand Panel with Animated Background & EdTech Copy */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-azota-800 via-azota-600 to-sky-500 p-12 text-white lg:flex lg:w-5/12">
        {/* Animated Aurora Blobs & Subtle Grid */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div className="animate-blob absolute -left-20 -top-20 h-80 w-80 rounded-full bg-sky-300/25 blur-3xl" />
          <div className="animate-blob-delay-2 absolute -bottom-24 -right-16 h-96 w-96 rounded-full bg-indigo-400/25 blur-3xl" />
          <div className="animate-blob-delay-4 absolute left-1/3 top-1/2 h-64 w-64 rounded-full bg-blue-300/20 blur-3xl" />
          <div
            className="animate-grid-bg absolute inset-0 opacity-25"
            style={{
              backgroundImage:
                'radial-gradient(rgba(255, 255, 255, 0.45) 1.2px, transparent 1.2px)',
              backgroundSize: '28px 28px',
            }}
          />
        </div>

        <Link to="/" className="relative z-10 w-fit transition hover:opacity-90">
          <AzotaLogo light size="lg" />
        </Link>

        <div className="animate-card-fade relative z-10 max-w-md space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3.5 py-1 text-xs font-semibold text-blue-50 backdrop-blur-sm">
            <Sparkles className="h-3.5 w-3.5 animate-pulse text-amber-300" />
            Đồng hành cùng Giáo viên &amp; Học sinh Việt Nam
          </div>

          <h1 className="text-3xl font-extrabold leading-snug tracking-tight">
            Nền tảng tạo bài tập, đề thi trực tuyến nhanh chóng và hiệu quả
          </h1>

          <p className="text-sm leading-relaxed text-blue-100">
            Hơn 1.000.000+ giáo viên và 10.000.000+ học sinh tin dùng để số hóa đề thi từ Word/PDF,
            luyện tập trắc nghiệm chuẩn cấu trúc mới và theo dõi kết quả học tập mọi lúc, mọi nơi.
          </p>

          <div className="grid grid-cols-2 gap-3.5 pt-2">
            <div className="group rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-md transition duration-300 hover:-translate-y-1 hover:bg-white/15">
              <div className="flex items-center gap-2 text-amber-300">
                <Clock className="h-4 w-4 transition-transform group-hover:rotate-12" />
                <span className="text-2xl font-extrabold text-white">1 phút</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-blue-100">
                Tạo đề thi trắc nghiệm trực tuyến từ file Word / PDF
              </p>
            </div>

            <div className="group rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-md transition duration-300 hover:-translate-y-1 hover:bg-white/15">
              <div className="flex items-center gap-2 text-emerald-300">
                <Zap className="h-4 w-4 transition-transform group-hover:scale-110" />
                <span className="text-2xl font-extrabold text-white">Tức thì</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-blue-100">
                Chấm điểm tự động &amp; thống kê phổ điểm chi tiết
              </p>
            </div>
          </div>
        </div>

        <p className="relative z-10 text-xs text-blue-100/80">© 2026 Vexa — Nền tảng thi trực tuyến</p>
      </div>

      {/* Right Auth Card with Subtle Animated Background */}
      <div className="relative flex flex-1 flex-col items-center justify-center overflow-hidden px-4 py-10 sm:px-8">
        <div className="absolute right-5 top-5 z-20">
          <ThemeToggle />
        </div>
        {/* Soft drifting background glow behind card */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div className="animate-blob absolute -right-24 -top-24 h-80 w-80 rounded-full bg-blue-200/40 blur-3xl" />
          <div className="animate-blob-delay-2 absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-sky-200/40 blur-3xl" />
        </div>

        <div className="animate-card-fade relative z-10 w-full max-w-md rounded-2xl border border-slate-200/80 bg-white/95 p-8 shadow-xl shadow-slate-200/60 backdrop-blur">
          <div className="mb-6 flex items-center justify-between lg:hidden">
            <Link to="/">
              <AzotaLogo />
            </Link>
          </div>

          {/* Login / Register Mode Tabs with Sliding Pill */}
          <div className="relative mb-6 grid grid-cols-2 rounded-xl bg-slate-100 p-1">
            <div
              className={`pointer-events-none absolute bottom-1 left-1 top-1 w-[calc(50%-4px)] rounded-lg bg-white shadow-sm transition-transform duration-300 ease-out ${
                mode === 'register' ? 'translate-x-full' : 'translate-x-0'
              }`}
            />
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`relative z-10 rounded-lg py-2 text-sm font-bold transition-colors ${
                mode === 'login' ? 'text-azota-700' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`relative z-10 inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-bold transition-colors ${
                mode === 'register' ? 'text-azota-700' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserPlus className="h-4 w-4" />
              Đăng ký
            </button>
          </div>

          <div key={mode} className="animate-card-fade">
            <h2 className="text-2xl font-extrabold text-slate-900">
              {mode === 'login' ? 'Chào mừng trở lại' : 'Tạo tài khoản mới'}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {mode === 'login'
                ? 'Đăng nhập để tiếp tục tạo đề, làm bài thi và theo dõi kết quả học tập của bạn'
                : 'Đăng ký miễn phí để bắt đầu tạo đề, làm bài thi và theo dõi kết quả học tập'}
            </p>
          </div>

          {/* Role switcher */}
          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setRole('student')}
              className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-bold transition-all duration-200 ${
                role === 'student'
                  ? 'scale-[1.01] border-azota-600 bg-azota-50 text-azota-700 shadow-xs'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <GraduationCap className="h-4 w-4" />
              Học sinh
            </button>
            <button
              type="button"
              onClick={() => setRole('teacher')}
              className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-bold transition-all duration-200 ${
                role === 'teacher'
                  ? 'scale-[1.01] border-azota-600 bg-azota-50 text-azota-700 shadow-xs'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <UserCheck className="h-4 w-4" />
              Giáo viên
            </button>
          </div>

          {/* Error / Success Alerts */}
          {error && (
            <div className="animate-shake mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {successMsg && (
            <div className="animate-card-fade mt-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <form key={`form-${mode}`} className="animate-card-fade mt-5 space-y-4" onSubmit={handleSubmit}>
            {mode === 'register' && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Họ và tên
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ví dụ: Nguyễn Văn An"
                    className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-4 text-sm text-slate-800 outline-none transition focus:border-azota-500 focus:ring-2 focus:ring-azota-500/15"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Tên đăng nhập / Email / SĐT
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Nhập tên đăng nhập"
                  className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-4 text-sm text-slate-800 outline-none transition focus:border-azota-500 focus:ring-2 focus:ring-azota-500/15"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">Mật khẩu</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Nhập mật khẩu (tối thiểu 6 ký tự)"
                  className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-10 text-sm text-slate-800 outline-none transition focus:border-azota-500 focus:ring-2 focus:ring-azota-500/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {mode === 'register' && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Xác nhận mật khẩu
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Nhập lại mật khẩu"
                    className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-4 text-sm text-slate-800 outline-none transition focus:border-azota-500 focus:ring-2 focus:ring-azota-500/15"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-azota-600 py-3 text-sm font-bold text-white shadow-md shadow-azota-600/20 transition duration-200 hover:-translate-y-0.5 hover:bg-azota-700 hover:shadow-lg hover:shadow-azota-600/25 active:translate-y-0 disabled:opacity-60"
            >
              {submitting
                ? 'Đang xử lý...'
                : mode === 'login'
                  ? 'Đăng nhập'
                  : 'Đăng ký tài khoản'}
            </button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200" />
            <span className="text-xs text-slate-400">Hoặc tiếp tục với</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          <GoogleSignInButton
            disabled={submitting}
            onCredential={handleGoogleCredential}
            onDevGoogleSelect={handleDevGoogleSelect}
          />

          <p className="mt-6 text-center text-xs text-slate-500">
            <Link to="/" className="font-semibold text-azota-600 hover:underline">
              ← Quay lại trang chủ
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};
