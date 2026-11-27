export type NotificationCategory =
  | 'exam_created'
  | 'exam_updated'
  | 'exam_deleted'
  | 'exam_submitted'
  | 'profile_updated'
  | 'password_changed'
  | 'settings_saved'
  | 'donate_qr_updated'
  | 'info';

export interface AppNotification {
  id: string;
  category: NotificationCategory;
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
  link?: string;
}

const STORAGE_PREFIX = 'wmcp_notifications_v1_';
export const NOTIFICATION_EVENT = 'wmcp-notifications-updated';

function getStorageKey(userId?: number | null): string {
  return `${STORAGE_PREFIX}${userId ?? 'guest'}`;
}

export function loadNotifications(userId?: number | null): AppNotification[] {
  try {
    const raw = localStorage.getItem(getStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveNotifications(list: AppNotification[], userId?: number | null): void {
  try {
    localStorage.setItem(getStorageKey(userId), JSON.stringify(list.slice(0, 60)));
  } catch {
    // Ignore storage quota
  }
  window.dispatchEvent(new CustomEvent(NOTIFICATION_EVENT, { detail: { userId: userId ?? 'guest' } }));
}

export function pushNotification(params: {
  userId?: number | null;
  category: NotificationCategory;
  title: string;
  message: string;
  link?: string;
}): AppNotification {
  const item: AppNotification = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    category: params.category,
    title: params.title,
    message: params.message,
    createdAt: new Date().toISOString(),
    read: false,
    link: params.link,
  };
  const current = loadNotifications(params.userId);
  saveNotifications([item, ...current], params.userId);
  return item;
}

export function markNotificationRead(id: string, userId?: number | null): AppNotification[] {
  const next = loadNotifications(userId).map((n) => (n.id === id ? { ...n, read: true } : n));
  saveNotifications(next, userId);
  return next;
}

export function markAllNotificationsRead(userId?: number | null): AppNotification[] {
  const next = loadNotifications(userId).map((n) => ({ ...n, read: true }));
  saveNotifications(next, userId);
  return next;
}

export function removeNotification(id: string, userId?: number | null): AppNotification[] {
  const next = loadNotifications(userId).filter((n) => n.id !== id);
  saveNotifications(next, userId);
  return next;
}

export function clearAllNotifications(userId?: number | null): AppNotification[] {
  saveNotifications([], userId);
  return [];
}
