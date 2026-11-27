import React, { useEffect, useRef, useState } from 'react';
import {
  Building2,
  Calendar,
  ChevronDown,
  FileText,
  GraduationCap,
  Heart,
  LogOut,
  Mail,
  Phone,
  Settings,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { AuthUser } from '../context/AuthContext';

interface UserProfileMenuProps {
  user: AuthUser;
  stats?: Array<{ label: string; value: string | number }>;
  onOpenSettings?: () => void;
  onOpenDonate?: () => void;
  onLogout: () => void;
}

export const UserProfileMenu: React.FC<UserProfileMenuProps> = ({
  user,
  stats = [],
  onOpenSettings,
  onOpenDonate,
  onLogout,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const initials = (user.fullName || user.username || 'U')
    .split(' ')
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

  const isAdmin = user.role === 'admin';
  const isTeacher = user.role === 'teacher';
  const roleLabel = isAdmin ? 'Quản trị viên' : isTeacher ? 'Giáo viên' : 'Học sinh';
  const joinedDate = user.createdAt
    ? new Date(user.createdAt).toLocaleDateString('vi-VN')
    : 'Chưa rõ';

  return (
    <div ref={containerRef} className="relative">
      {/* Interactive Profile Pill */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`flex items-center gap-2.5 rounded-full border py-1 pl-1 pr-2.5 text-left transition ${
          open
            ? 'border-azota-400 bg-azota-50/50 ring-2 ring-azota-500/15'
            : 'border-slate-200 bg-white hover:border-azota-300 hover:bg-slate-50/80'
        }`}
      >
        {user.avatarUrl ? (
          <img
            src={user.avatarUrl}
            alt={user.fullName}
            className="h-7 w-7 rounded-full object-cover ring-1 ring-slate-200"
          />
        ) : (
          <div
            className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold text-white ${
              isAdmin ? 'bg-amber-600' : isTeacher ? 'bg-azota-600' : 'bg-emerald-600'
            }`}
          >
            {initials}
          </div>
        )}
        <div className="hidden leading-tight sm:block">
          <p className="max-w-[130px] truncate text-xs font-bold text-slate-800">{user.fullName}</p>
          <p className="max-w-[130px] truncate text-[10px] text-slate-500">
            {roleLabel} • {user.provider === 'google' ? 'Google' : user.username}
          </p>
        </div>
        <ChevronDown
          className={`hidden h-3.5 w-3.5 text-slate-400 transition-transform sm:block ${
            open ? 'rotate-180 text-azota-600' : ''
          }`}
        />
      </button>

      {/* Rich Profile Dropdown Card */}
      {open && (
        <div
          role="menu"
          className="animate-card-fade absolute right-0 top-full z-50 mt-2.5 w-[min(21.5rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
        >
          {/* Top Gradient Banner */}
          <div
            className={`relative px-5 pb-5 pt-5 text-white ${
              isAdmin
                ? 'bg-gradient-to-r from-amber-600 via-orange-600 to-rose-600'
                : isTeacher
                  ? 'bg-gradient-to-r from-azota-700 via-azota-600 to-sky-500'
                  : 'bg-gradient-to-r from-emerald-700 via-emerald-600 to-teal-500'
            }`}
          >
            <div className="flex items-center gap-3.5">
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.fullName}
                  className="h-14 w-14 shrink-0 rounded-2xl object-cover ring-2 ring-white/40"
                />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/20 text-lg font-extrabold text-white ring-2 ring-white/30 backdrop-blur-xs">
                  {initials}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-base font-extrabold leading-tight">{user.fullName}</p>
                <p className="mt-0.5 truncate font-mono text-xs text-blue-100">@{user.username}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold">
                    {isAdmin ? (
                      <ShieldCheck className="h-3 w-3" />
                    ) : isTeacher ? (
                      <FileText className="h-3 w-3" />
                    ) : (
                      <GraduationCap className="h-3 w-3" />
                    )}
                    {roleLabel}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-semibold">
                    <ShieldCheck className="h-3 w-3" />
                    {user.provider === 'google' ? 'Google' : 'Tài khoản nội bộ'}
                  </span>
                </div>
              </div>
            </div>
            {user.bio && (
              <p className="mt-3 line-clamp-2 rounded-xl bg-white/10 px-3 py-1.5 text-xs text-blue-50">
                {user.bio}
              </p>
            )}
          </div>

          {/* Quick Stats Row */}
          {stats.length > 0 && (
            <div className="grid grid-cols-2 divide-x divide-slate-100 border-b border-slate-100 bg-slate-50/70">
              {stats.slice(0, 2).map((st) => (
                <div key={st.label} className="px-4 py-2.5 text-center">
                  <p className="text-base font-extrabold text-slate-900">{st.value}</p>
                  <p className="text-[11px] font-medium text-slate-500">{st.label}</p>
                </div>
              ))}
            </div>
          )}

          {/* Profile Info Details */}
          <div className="space-y-2 border-b border-slate-100 px-5 py-3.5 text-xs">
            <div className="flex items-center gap-2.5 text-slate-600">
              <UserIcon className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="text-slate-400">ID tài khoản:</span>
              <span className="ml-auto font-mono font-bold text-slate-700">#{user.id}</span>
            </div>
            <div className="flex items-center gap-2.5 text-slate-600">
              <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="text-slate-400">Email:</span>
              <span className="ml-auto truncate font-semibold text-slate-700">
                {user.email || 'Chưa cập nhật'}
              </span>
            </div>
            <div className="flex items-center gap-2.5 text-slate-600">
              <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="text-slate-400">Trường / Đơn vị:</span>
              <span className="ml-auto truncate font-semibold text-slate-700">
                {user.school || 'Chưa cập nhật'}
              </span>
            </div>
            {user.phone && (
              <div className="flex items-center gap-2.5 text-slate-600">
                <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span className="text-slate-400">Điện thoại:</span>
                <span className="ml-auto font-semibold text-slate-700">{user.phone}</span>
              </div>
            )}
            <div className="flex items-center gap-2.5 text-slate-600">
              <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="text-slate-400">Ngày tham gia:</span>
              <span className="ml-auto font-semibold text-slate-700">{joinedDate}</span>
            </div>
          </div>

          {/* Quick Actions */}
          <div className="space-y-1 p-2">
            {onOpenSettings && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenSettings();
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-azota-50 hover:text-azota-700"
              >
                <Settings className="h-4 w-4 text-azota-600" />
                Chỉnh sửa hồ sơ &amp; Cài đặt
              </button>
            )}
            {onOpenDonate && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenDonate();
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-rose-50 hover:text-rose-700"
              >
                <Heart className="h-4 w-4 text-rose-500" />
                Ủng hộ dự án (Donate)
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onLogout();
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-rose-600 transition hover:bg-rose-50"
            >
              <LogOut className="h-4 w-4" />
              Đăng xuất
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
