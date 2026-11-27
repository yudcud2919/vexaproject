import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  KeyRound,
  Moon,
  Save,
  ShieldCheck,
  Sliders,
  Sun,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { pushNotification } from '../utils/notificationStore';

const PREFS_STORAGE_KEY = 'wmcp_project_settings_v1';

export interface ProjectExamPreferences {
  defaultDurationMinutes: number;
  defaultGrade: string;
  defaultSubject: string;
  defaultShuffleQuestions: boolean;
  defaultShuffleOptions: boolean;
  enableAnswerSound: boolean;
  enableCelebrationConfetti: boolean;
}

const DEFAULT_PREFS: ProjectExamPreferences = {
  defaultDurationMinutes: 45,
  defaultGrade: 'Khối 12',
  defaultSubject: 'Toán học',
  defaultShuffleQuestions: false,
  defaultShuffleOptions: false,
  enableAnswerSound: true,
  enableCelebrationConfetti: true,
};

export function loadProjectPreferences(): ProjectExamPreferences {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_PREFS;
  }
}

export const DashboardSettingsView: React.FC = () => {
  const { user, updateProfile, changePassword } = useAuth();
  const { theme, setTheme } = useTheme();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Profile form state
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [school, setSchool] = useState(user?.school || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(user?.avatarUrl || null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Password form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Exam & project default preferences
  const [prefs, setPrefs] = useState<ProjectExamPreferences>(() => loadProjectPreferences());
  const [prefsSaved, setPrefsSaved] = useState(false);

  useEffect(() => {
    if (!user) return;
    setFullName(user.fullName || '');
    setEmail(user.email || '');
    setSchool(user.school || '');
    setPhone(user.phone || '');
    setBio(user.bio || '');
    setAvatarUrl(user.avatarUrl || null);
  }, [user]);

  const handleAvatarFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setProfileMsg({ type: 'err', text: 'Vui lòng chọn tệp hình ảnh hợp lệ (PNG, JPG, WEBP).' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 192;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        setAvatarUrl(canvas.toDataURL('image/jpeg', 0.85));
        setProfileMsg(null);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    setSavingProfile(true);
    try {
      await updateProfile({ fullName, email, school, phone, bio, avatarUrl });
      setProfileMsg({ type: 'ok', text: 'Đã cập nhật thông tin hồ sơ thành công!' });
      pushNotification({
        userId: user?.id,
        category: 'profile_updated',
        title: 'Đã cập nhật hồ sơ cá nhân',
        message: `Thông tin tài khoản "${fullName.trim()}" đã được lưu vào cơ sở dữ liệu.`,
      });
    } catch (err) {
      setProfileMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không thể lưu hồ sơ.',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMsg(null);
    if (newPassword.length < 6) {
      setPasswordMsg({ type: 'err', text: 'Mật khẩu mới phải có ít nhất 6 ký tự.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordMsg({ type: 'err', text: 'Xác nhận mật khẩu mới không khớp.' });
      return;
    }
    setSavingPassword(true);
    try {
      await changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordMsg({ type: 'ok', text: 'Đã đổi mật khẩu thành công!' });
      pushNotification({
        userId: user?.id,
        category: 'password_changed',
        title: 'Đã thay đổi mật khẩu',
        message: 'Mật khẩu đăng nhập tài khoản của bạn đã được cập nhật thành công.',
      });
    } catch (err) {
      setPasswordMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không thể đổi mật khẩu.',
      });
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSavePrefs = () => {
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
      setPrefsSaved(true);
      window.setTimeout(() => setPrefsSaved(false), 2600);
      pushNotification({
        userId: user?.id,
        category: 'settings_saved',
        title: 'Đã lưu cấu hình mặc định',
        message: `Thời gian mặc định: ${prefs.defaultDurationMinutes} phút • ${prefs.defaultGrade} • ${prefs.defaultSubject}.`,
      });
    } catch {
      // ignore
    }
  };

  const initials = (fullName || user?.username || 'GV')
    .split(' ')
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

  return (
    <div className="space-y-6 pb-8">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Cài đặt hệ thống &amp; Hồ sơ</h1>
        <p className="mt-1 text-sm text-slate-500">
          Quản lý giao diện hiển thị, thông tin cá nhân, bảo mật tài khoản và cấu hình mặc định.
        </p>
      </div>

      {/* Section 0: Light / Dark Mode Appearance */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center gap-2.5 border-b border-slate-100 px-6 py-4">
          {theme === 'dark' ? (
            <Moon className="h-4 w-4 text-amber-400" />
          ) : (
            <Sun className="h-4 w-4 text-amber-500" />
          )}
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">
            Giao diện hiển thị (Light Mode / Dark Mode)
          </h2>
        </div>

        <div className="grid gap-3 p-6 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`flex items-center gap-3.5 rounded-xl border p-4 text-left transition ${
              theme === 'light'
                ? 'border-azota-500 bg-azota-50/70 ring-2 ring-azota-500/20'
                : 'border-slate-200 bg-white hover:border-azota-300'
            }`}
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-600">
              <Sun className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">Giao diện Sáng (Light Mode)</p>
              <p className="text-xs text-slate-500">Nền sáng rõ nét, phù hợp học tập ban ngày</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTheme('dark')}
            className={`flex items-center gap-3.5 rounded-xl border p-4 text-left transition ${
              theme === 'dark'
                ? 'border-azota-500 bg-azota-50/70 ring-2 ring-azota-500/20'
                : 'border-slate-200 bg-white hover:border-azota-300'
            }`}
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-400">
              <Moon className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">Giao diện Tối (Dark Mode)</p>
              <p className="text-xs text-slate-500">Dịu mắt hơn khi ôn luyện &amp; soạn đề buổi tối</p>
            </div>
          </button>
        </div>
      </section>

      {/* Section 1: Profile Editing */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center gap-2.5 border-b border-slate-100 px-6 py-4">
          <UserIcon className="h-4 w-4 text-azota-600" />
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">
            Thông tin cá nhân (Profile)
          </h2>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-5 p-6">
          {/* Avatar Row */}
          <div className="flex flex-wrap items-center gap-4">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={fullName}
                className="h-16 w-16 rounded-2xl object-cover ring-2 ring-azota-100"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-azota-600 to-sky-500 text-xl font-extrabold text-white shadow-sm">
                {initials}
              </div>
            )}
            <div className="space-y-1.5">
              <p className="text-sm font-bold text-slate-800">Ảnh đại diện</p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:border-azota-300 hover:bg-azota-50 hover:text-azota-700"
                >
                  <Camera className="h-3.5 w-3.5" />
                  Đổi ảnh đại diện
                </button>
                {avatarUrl && (
                  <button
                    type="button"
                    onClick={() => setAvatarUrl(null)}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Xóa ảnh
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">Họ và tên *</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Nhập họ và tên hiển thị"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none transition focus:border-azota-500 focus:ring-2 focus:ring-azota-500/15"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">Tên đăng nhập</label>
              <input
                type="text"
                disabled
                value={user?.username || ''}
                className="w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-sm text-slate-500"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">Email liên hệ</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="giaovien@truong.edu.vn"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none transition focus:border-azota-500 focus:ring-2 focus:ring-azota-500/15"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">Số điện thoại</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="09xx xxx xxx"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none transition focus:border-azota-500 focus:ring-2 focus:ring-azota-500/15"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                Trường / Đơn vị công tác
              </label>
              <input
                type="text"
                value={school}
                onChange={(e) => setSchool(e.target.value)}
                placeholder="VD: Trường THPT Chuyên Quốc Học Huế"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none transition focus:border-azota-500 focus:ring-2 focus:ring-azota-500/15"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-bold text-slate-700">Giới thiệu ngắn</label>
              <textarea
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="VD: Giáo viên Toán khối 12 — Ôn thi THPT Quốc Gia"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none transition focus:border-azota-500 focus:ring-2 focus:ring-azota-500/15"
              />
            </div>
          </div>

          {profileMsg && (
            <div
              className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold ${
                profileMsg.type === 'ok'
                  ? 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border border-rose-200 bg-rose-50 text-rose-700'
              }`}
            >
              {profileMsg.type === 'ok' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              {profileMsg.text}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-2 rounded-xl bg-azota-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-azota-700 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {savingProfile ? 'Đang lưu...' : 'Lưu thông tin hồ sơ'}
            </button>
          </div>
        </form>
      </section>

      {/* Section 2: Project & Exam Default Configuration */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center gap-2.5 border-b border-slate-100 px-6 py-4">
          <Sliders className="h-4 w-4 text-azota-600" />
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">
            Cấu hình mặc định tạo đề &amp; phòng thi
          </h2>
        </div>

        <div className="space-y-5 p-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                Thời gian làm bài mặc định (phút)
              </label>
              <input
                type="number"
                min={5}
                max={300}
                value={prefs.defaultDurationMinutes}
                onChange={(e) =>
                  setPrefs((p) => ({
                    ...p,
                    defaultDurationMinutes: Math.max(5, Number(e.target.value) || 45),
                  }))
                }
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-azota-500"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">Khối học mặc định</label>
              <select
                value={prefs.defaultGrade}
                onChange={(e) => setPrefs((p) => ({ ...p, defaultGrade: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-azota-500"
              >
                {['Khối 12', 'Khối 11', 'Khối 10', 'Khối 9', 'Khối 8', 'Khối 7', 'Khối 6'].map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">Môn học mặc định</label>
              <select
                value={prefs.defaultSubject}
                onChange={(e) => setPrefs((p) => ({ ...p, defaultSubject: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-azota-500"
              >
                {[
                  'Toán học',
                  'Vật lý',
                  'Hóa học',
                  'Sinh học',
                  'Tiếng Anh',
                  'Tin học',
                  'Ngữ văn',
                  'Lịch sử',
                  'Địa lý',
                ].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {[
              {
                key: 'defaultShuffleQuestions' as const,
                title: 'Tự động bật đảo câu hỏi',
                desc: 'Mặc định đảo thứ tự câu hỏi trong từng phần khi xuất bản đề mới',
              },
              {
                key: 'defaultShuffleOptions' as const,
                title: 'Tự động bật đảo đáp án',
                desc: 'Mặc định trộn đáp án A/B/C/D và ý a/b/c/d khi tạo đề thi',
              },
              {
                key: 'enableAnswerSound' as const,
                title: 'Âm thanh thông báo khi sửa đáp án',
                desc: 'Phát tiếng thông báo nhẹ mỗi khi chọn hoặc đổi đáp án chuẩn',
              },
              {
                key: 'enableCelebrationConfetti' as const,
                title: 'Hiệu ứng ăn mừng khi nộp bài',
                desc: 'Hiển thị pháo giấy chúc mừng trên trang kết quả sau khi hoàn thành',
              },
            ].map((item) => {
              const checked = prefs[item.key];
              return (
                <label
                  key={item.key}
                  className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 transition hover:border-azota-300"
                >
                  <div>
                    <p className="text-xs font-bold text-slate-800">{item.title}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">{item.desc}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => setPrefs((p) => ({ ...p, [item.key]: e.target.checked }))}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-azota-600 focus:ring-azota-500"
                  />
                </label>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            {prefsSaved ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600">
                <CheckCircle2 className="h-4 w-4" />
                Đã lưu cấu hình mặc định!
              </span>
            ) : (
              <span className="text-xs text-slate-400">
                Cấu hình được áp dụng cho các phiên tạo đề tiếp theo trên trình duyệt này.
              </span>
            )}
            <button
              type="button"
              onClick={handleSavePrefs}
              className="inline-flex items-center gap-2 rounded-xl border border-azota-200 bg-azota-50 px-4 py-2 text-xs font-bold text-azota-700 transition hover:bg-azota-600 hover:text-white"
            >
              <Save className="h-3.5 w-3.5" />
              Lưu cấu hình mặc định
            </button>
          </div>
        </div>
      </section>

      {/* Section 3: Account Security / Password Change */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center gap-2.5 border-b border-slate-100 px-6 py-4">
          <KeyRound className="h-4 w-4 text-azota-600" />
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">
            Bảo mật &amp; Đổi mật khẩu
          </h2>
        </div>

        <div className="p-6">
          {user?.provider === 'google' ? (
            <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-800">
              <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-600" />
              <div>
                <p className="font-bold">Tài khoản đang xác thực qua Google OAuth</p>
                <p className="mt-0.5 text-emerald-700/90">
                  Mật khẩu của bạn được bảo vệ trực tiếp bởi Google nên không cần đổi mật khẩu nội bộ tại đây.
                </p>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSavePassword} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">Mật khẩu hiện tại</label>
                  <input
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Nhập mật khẩu cũ"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-azota-500"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">Mật khẩu mới</label>
                  <input
                    type="password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Ít nhất 6 ký tự"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-azota-500"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">
                    Xác nhận mật khẩu mới
                  </label>
                  <input
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Nhập lại mật khẩu mới"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-azota-500"
                  />
                </div>
              </div>

              {passwordMsg && (
                <div
                  className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold ${
                    passwordMsg.type === 'ok'
                      ? 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border border-rose-200 bg-rose-50 text-rose-700'
                  }`}
                >
                  {passwordMsg.type === 'ok' ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  ) : (
                    <AlertCircle className="h-4 w-4 shrink-0" />
                  )}
                  {passwordMsg.text}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingPassword}
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-60"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  {savingPassword ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
                </button>
              </div>
            </form>
          )}
        </div>
      </section>
    </div>
  );
};
