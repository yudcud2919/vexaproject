import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Award,
  Bell,
  CheckCheck,
  FilePlus2,
  KeyRound,
  Pencil,
  QrCode,
  Sliders,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  AppNotification,
  NOTIFICATION_EVENT,
  NotificationCategory,
  clearAllNotifications,
  loadNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  removeNotification,
} from '../utils/notificationStore';

interface NotificationBellProps {
  userId?: number | null;
}

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 45) return 'Vừa xong';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} phút trước`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} giờ trước`;
  return new Date(iso).toLocaleDateString('vi-VN');
}

function getCategoryMeta(category: NotificationCategory) {
  switch (category) {
    case 'exam_created':
      return { icon: FilePlus2, cls: 'bg-emerald-50 text-emerald-600' };
    case 'exam_updated':
      return { icon: Pencil, cls: 'bg-blue-50 text-azota-600' };
    case 'exam_deleted':
      return { icon: Trash2, cls: 'bg-rose-50 text-rose-600' };
    case 'exam_submitted':
      return { icon: Award, cls: 'bg-amber-50 text-amber-600' };
    case 'profile_updated':
      return { icon: UserCheck, cls: 'bg-indigo-50 text-indigo-600' };
    case 'password_changed':
      return { icon: KeyRound, cls: 'bg-purple-50 text-purple-600' };
    case 'settings_saved':
      return { icon: Sliders, cls: 'bg-sky-50 text-sky-600' };
    case 'donate_qr_updated':
      return { icon: QrCode, cls: 'bg-pink-50 text-pink-600' };
    default:
      return { icon: Bell, cls: 'bg-slate-100 text-slate-600' };
  }
}

export const NotificationBell: React.FC<NotificationBellProps> = ({ userId }) => {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[]>(() => loadNotifications(userId));
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setItems(loadNotifications(userId));
    const onUpdate = () => setItems(loadNotifications(userId));
    window.addEventListener(NOTIFICATION_EVENT, onUpdate);
    window.addEventListener('storage', onUpdate);
    return () => {
      window.removeEventListener(NOTIFICATION_EVENT, onUpdate);
      window.removeEventListener('storage', onUpdate);
    };
  }, [userId]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const unreadCount = items.filter((n) => !n.read).length;
  const hasUnread = unreadCount > 0;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Hộp thông báo"
        aria-expanded={open}
        title={hasUnread ? `Bạn có ${unreadCount} thông báo chưa đọc` : 'Không có thông báo mới'}
        className={`relative flex h-9 w-9 items-center justify-center rounded-full border transition ${
          hasUnread
            ? 'border-rose-200 bg-rose-50/80 text-rose-600 hover:bg-rose-100/80'
            : open
              ? 'border-azota-300 bg-azota-50/60 text-azota-700'
              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
        }`}
      >
        <Bell className={`h-4 w-4 ${hasUnread ? 'fill-rose-500/20 text-rose-600' : ''}`} />
        {hasUnread && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-extrabold text-white ring-2 ring-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="animate-card-fade absolute right-0 top-full z-50 mt-2.5 w-[min(23rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-4 py-3">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-extrabold text-slate-800">Thông báo</h3>
              {hasUnread && (
                <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                  {unreadCount} mới
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {hasUnread && (
                <button
                  type="button"
                  onClick={() => setItems(markAllNotificationsRead(userId))}
                  title="Đánh dấu tất cả đã đọc"
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-azota-600 hover:bg-azota-50"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Đã đọc hết
                </button>
              )}
              {items.length > 0 && (
                <button
                  type="button"
                  onClick={() => setItems(clearAllNotifications(userId))}
                  title="Xóa toàn bộ thông báo"
                  className="rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                >
                  Xóa hết
                </button>
              )}
            </div>
          </div>

          {/* Notification Items */}
          {items.length === 0 ? (
            <div className="px-6 py-10 text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                <Bell className="h-5 w-5" />
              </div>
              <p className="mt-2.5 text-xs font-bold text-slate-700">Chưa có thông báo nào</p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Các hoạt động như tạo/sửa đề, nộp bài, cập nhật hồ sơ hay cài đặt sẽ xuất hiện tại đây.
              </p>
            </div>
          ) : (
            <div className="max-h-[360px] divide-y divide-slate-100 overflow-y-auto">
              {items.map((item) => {
                const { icon: Icon, cls } = getCategoryMeta(item.category);
                return (
                  <div
                    key={item.id}
                    onClick={() => {
                      setItems(markNotificationRead(item.id, userId));
                      if (item.link) {
                        setOpen(false);
                        navigate(item.link);
                      }
                    }}
                    className={`group flex cursor-pointer items-start gap-3 px-4 py-3 transition ${
                      item.read ? 'bg-white hover:bg-slate-50/70' : 'bg-rose-50/30 hover:bg-rose-50/50'
                    }`}
                  >
                    <div
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${cls}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-xs font-bold text-slate-800">{item.title}</p>
                        {!item.read && (
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" />
                        )}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-slate-600">
                        {item.message}
                      </p>
                      <p className="mt-1 text-[10px] font-medium text-slate-400">
                        {formatRelativeTime(item.createdAt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setItems(removeNotification(item.id, userId));
                      }}
                      title="Xóa thông báo này"
                      className="rounded-md p-1 text-slate-300 opacity-0 transition hover:bg-slate-100 hover:text-slate-600 group-hover:opacity-100"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
