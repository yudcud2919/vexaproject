import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  Award,
  CheckCircle2,
  Copy,
  Cpu,
  Database,
  Download,
  ExternalLink,
  Eye,
  FilePlus2,
  FileText,
  GraduationCap,
  HardDrive,
  Heart,
  History,
  Home,
  KeyRound,
  LayoutDashboard,
  Loader2,
  LogOut,
  RefreshCw,
  Search,
  Server,
  Settings,
  Shield,
  ShieldCheck,
  Table2,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import { AzotaLogo } from '../components/AzotaLogo';
import { DashboardSettingsView } from '../components/DashboardSettingsView';
import { NotificationBell } from '../components/NotificationBell';
import { ThemeToggle } from '../components/ThemeToggle';
import { UserProfileMenu } from '../components/UserProfileMenu';
import { AuthUser, LoginLogEntry, useAuth } from '../context/AuthContext';
import { formatDurationClock } from '../utils/examGrading';
import {
  ExamSubmissionRecord,
  SavedExamRecord,
  deleteExamEverywhere,
  formatScore,
} from '../utils/examStorage';
import { pushNotification } from '../utils/notificationStore';

type AdminTab =
  | 'overview'
  | 'users'
  | 'exams'
  | 'submissions'
  | 'donations'
  | 'logs'
  | 'database'
  | 'settings';

interface AdminOverviewData {
  system: {
    dbPath: string;
    dbSizeBytes: number;
    sqliteVersion: string;
    nodeVersion: string;
    platform: string;
    uptimeSeconds: number;
    memoryRssMb: number;
  };
  counts: {
    usersTotal: number;
    teachers: number;
    students: number;
    admins: number;
    exams: number;
    submissions: number;
    loginLogs: number;
    donations: number;
    donationsTotalAmount: number;
    studentHistory: number;
  };
}

interface AdminUserRow extends AuthUser {
  submissionsCount: number;
  loginsCount: number;
}

interface AdminDonationRow {
  id: number;
  userId: number | null;
  username: string | null;
  donorName: string;
  amount: number;
  tierId: string;
  transferNote: string;
  bankName: string;
  message: string;
  status: string;
  createdAt: string;
}

interface DbTableMeta {
  name: string;
  rowCount: number;
  columns: Array<{ cid: number; name: string; type: string; notnull: boolean; pk: boolean }>;
}

interface DbTableInspect {
  table: string;
  rowCount: number;
  columns: Array<{ cid: number; name: string; type: string; notnull: boolean; pk: boolean }>;
  rows: Array<Record<string, unknown>>;
  limit: number;
  offset: number;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatVnd(amount: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(Math.max(0, Math.round(amount)))}đ`;
}

function formatUptime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}g ${m}p`;
  if (m > 0) return `${m}p ${s}s`;
  return `${s}s`;
}

export const AdminDashboardPage: React.FC = () => {
  const { user, token, logout } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [exams, setExams] = useState<SavedExamRecord[]>([]);
  const [submissions, setSubmissions] = useState<ExamSubmissionRecord[]>([]);
  const [donations, setDonations] = useState<AdminDonationRow[]>([]);
  const [donationsTotal, setDonationsTotal] = useState(0);
  const [logs, setLogs] = useState<LoginLogEntry[]>([]);

  // Database Explorer state
  const [dbTables, setDbTables] = useState<DbTableMeta[]>([]);
  const [selectedTable, setSelectedTable] = useState<string>('users');
  const [tableInspect, setTableInspect] = useState<DbTableInspect | null>(null);
  const [loadingTable, setLoadingTable] = useState(false);
  const [dbRowSearch, setDbRowSearch] = useState('');

  // Filters
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | 'teacher' | 'student' | 'admin'>('all');
  const [examSearch, setExamSearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const adminFetch = useCallback(
    async (path: string, init?: RequestInit) => {
      const res = await fetch(path, {
        ...init,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(init?.headers || {}),
        },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Yêu cầu quản trị thất bại.');
      }
      return data;
    },
    [token]
  );

  const loadTabData = useCallback(
    async (tab: AdminTab) => {
      if (!token) return;
      setLoading(true);
      setError(null);
      try {
        if (tab === 'overview') {
          const [ov, latestLogs, latestSubs] = await Promise.all([
            adminFetch('/api/admin/overview'),
            adminFetch('/api/admin/logs'),
            adminFetch('/api/admin/submissions'),
          ]);
          setOverview(ov);
          setLogs((latestLogs.logs || []).slice(0, 8));
          setSubmissions((latestSubs.submissions || []).slice(0, 8));
        } else if (tab === 'users') {
          const data = await adminFetch('/api/admin/users');
          setUsers(data.users || []);
        } else if (tab === 'exams') {
          const data = await adminFetch('/api/admin/exams');
          setExams(data.exams || []);
        } else if (tab === 'submissions') {
          const data = await adminFetch('/api/admin/submissions');
          setSubmissions(data.submissions || []);
        } else if (tab === 'donations') {
          const data = await adminFetch('/api/admin/donations');
          setDonations(data.donations || []);
          setDonationsTotal(Number(data.totalAmount || 0));
        } else if (tab === 'logs') {
          const data = await adminFetch('/api/admin/logs');
          setLogs(data.logs || []);
        } else if (tab === 'database') {
          const data = await adminFetch('/api/admin/database/tables');
          const list: DbTableMeta[] = data.tables || [];
          setDbTables(list);
          if (list.length > 0 && !list.some((t) => t.name === selectedTable)) {
            setSelectedTable(list[0].name);
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu quản trị.');
      } finally {
        setLoading(false);
      }
    },
    [adminFetch, token, selectedTable]
  );

  useEffect(() => {
    if (activeTab !== 'settings') {
      loadTabData(activeTab);
    }
  }, [activeTab, loadTabData]);

  // Fetch selected SQLite table rows when in Database Explorer tab
  const loadInspectedTable = useCallback(
    async (tableName: string) => {
      if (!token || !tableName) return;
      setLoadingTable(true);
      try {
        const data = await adminFetch(`/api/admin/database/table/${encodeURIComponent(tableName)}?limit=120`);
        setTableInspect(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Không thể đọc bảng dữ liệu.');
      } finally {
        setLoadingTable(false);
      }
    },
    [adminFetch, token]
  );

  useEffect(() => {
    if (activeTab === 'database' && selectedTable) {
      loadInspectedTable(selectedTable);
    }
  }, [activeTab, selectedTable, loadInspectedTable]);

  const handleChangeUserRole = async (target: AdminUserRow, nextRole: 'student' | 'teacher') => {
    try {
      await adminFetch(`/api/admin/users/${target.id}/role`, {
        method: 'PUT',
        body: JSON.stringify({ role: nextRole }),
      });
      setUsers((prev) => prev.map((u) => (u.id === target.id ? { ...u, role: nextRole } : u)));
      pushNotification({
        userId: user?.id,
        category: 'profile_updated',
        title: 'Đã cập nhật vai trò tài khoản',
        message: `@${target.username} đã chuyển sang vai trò ${nextRole === 'teacher' ? 'Giáo viên' : 'Học sinh'}.`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đổi vai trò.');
    }
  };

  const handleDeleteUser = async (target: AdminUserRow) => {
    if (!window.confirm(`Xác nhận xóa vĩnh viễn tài khoản @${target.username}?`)) return;
    try {
      await adminFetch(`/api/admin/users/${target.id}`, { method: 'DELETE' });
      setUsers((prev) => prev.filter((u) => u.id !== target.id));
      pushNotification({
        userId: user?.id,
        category: 'exam_deleted',
        title: 'Đã xóa tài khoản người dùng',
        message: `Tài khoản @${target.username} đã bị xóa khỏi hệ thống.`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa tài khoản.');
    }
  };

  const handleDeleteExam = async (exam: SavedExamRecord) => {
    if (!window.confirm(`Xác nhận xóa đề thi "${exam.title}" (ID: ${exam.id})?`)) return;
    await deleteExamEverywhere(exam.id);
    setExams((prev) => prev.filter((e) => e.id !== exam.id));
    pushNotification({
      userId: user?.id,
      category: 'exam_deleted',
      title: 'Admin đã xóa đề thi',
      message: `Đề "${exam.title}" (ID: ${exam.id}) đã được xóa.`,
    });
  };

  const handleDeleteSubmission = async (sub: ExamSubmissionRecord) => {
    if (!window.confirm(`Xóa lượt nộp bài #${sub.id} của ${sub.studentName}?`)) return;
    try {
      await adminFetch(`/api/admin/submissions/${sub.id}`, { method: 'DELETE' });
      setSubmissions((prev) => prev.filter((s) => s.id !== sub.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa lượt nộp bài.');
    }
  };

  const handleExportTableJson = () => {
    if (!tableInspect) return;
    const blob = new Blob([JSON.stringify(tableInspect.rows, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vexa-${tableInspect.table}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const copyId = (id: string) => {
    navigator.clipboard.writeText(id).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1400);
  };

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userRoleFilter !== 'all' && u.role !== userRoleFilter) return false;
      if (!q) return true;
      return (
        u.username.toLowerCase().includes(q) ||
        u.fullName.toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q)
      );
    });
  }, [users, userSearch, userRoleFilter]);

  const filteredExams = useMemo(() => {
    const q = examSearch.trim().toLowerCase();
    if (!q) return exams;
    return exams.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        e.id.toLowerCase().includes(q) ||
        e.subject.toLowerCase().includes(q)
    );
  }, [exams, examSearch]);

  const filteredDbRows = useMemo(() => {
    if (!tableInspect) return [];
    const q = dbRowSearch.trim().toLowerCase();
    if (!q) return tableInspect.rows;
    return tableInspect.rows.filter((row) =>
      Object.values(row).some((v) => String(v ?? '').toLowerCase().includes(q))
    );
  }, [tableInspect, dbRowSearch]);

  const NAV_ITEMS: Array<{ id: AdminTab; label: string; icon: React.ElementType }> = [
    { id: 'overview', label: 'Tổng quan hệ thống', icon: LayoutDashboard },
    { id: 'users', label: 'Quản lý tài khoản', icon: Users },
    { id: 'exams', label: 'Quản lý đề thi', icon: FileText },
    { id: 'submissions', label: 'Lượt nộp bài', icon: Award },
    { id: 'donations', label: 'Lịch sử ủng hộ', icon: Heart },
    { id: 'logs', label: 'Nhật ký đăng nhập', icon: History },
    { id: 'database', label: 'Database SQLite', icon: Database },
    { id: 'settings', label: 'Cài đặt', icon: Settings },
  ];

  return (
    <div className="flex min-h-screen bg-[#f3f6fa] text-slate-800 lg:h-screen lg:overflow-hidden">
      {/* Admin Left Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-16 items-center justify-between border-b border-slate-100 px-5">
          <Link to="/">
            <AzotaLogo size="sm" />
          </Link>
          <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-800">
            <Shield className="h-3 w-3" />
            Admin
          </span>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition ${
                  active
                    ? item.id === 'database'
                      ? 'bg-indigo-50 text-indigo-700'
                      : item.id === 'donations'
                        ? 'bg-rose-50 text-rose-700'
                        : 'bg-azota-50 text-azota-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`h-4 w-4 ${
                    active
                      ? item.id === 'database'
                        ? 'text-indigo-600'
                        : item.id === 'donations'
                          ? 'text-rose-500'
                          : 'text-azota-600'
                      : 'text-slate-400'
                  }`}
                />
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Quick Portal Switcher for Admin */}
        <div className="border-t border-slate-100 p-3.5">
          <p className="mb-2 px-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Truy cập nhanh cổng
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            <Link
              to="/dashboard"
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] font-bold text-slate-700 transition hover:border-azota-300 hover:text-azota-700"
            >
              <FileText className="h-3 w-3" />
              Giáo viên
            </Link>
            <Link
              to="/student"
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] font-bold text-slate-700 transition hover:border-emerald-300 hover:text-emerald-700"
            >
              <GraduationCap className="h-3 w-3" />
              Học sinh
            </Link>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col lg:overflow-hidden">
        {/* Topbar */}
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-8">
          <div className="flex items-center gap-3">
            <Link to="/" className="lg:hidden">
              <AzotaLogo size="sm" />
            </Link>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-extrabold text-amber-800">
              <ShieldCheck className="h-3.5 w-3.5" />
              Trung tâm Quản trị Vexa
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            {activeTab !== 'settings' && (
              <button
                type="button"
                onClick={() => {
                  loadTabData(activeTab);
                  if (activeTab === 'database' && selectedTable) {
                    loadInspectedTable(selectedTable);
                  }
                }}
                disabled={loading}
                title="Làm mới dữ liệu"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-600 transition hover:bg-slate-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-azota-600' : ''}`} />
                <span className="hidden sm:inline">Làm mới</span>
              </button>
            )}
            <ThemeToggle />
            <NotificationBell userId={user?.id} />
            {user && (
              <UserProfileMenu
                user={user}
                stats={[
                  { label: 'Người dùng', value: overview?.counts.usersTotal ?? users.length },
                  { label: 'Đề thi', value: overview?.counts.exams ?? exams.length },
                ]}
                onOpenSettings={() => setActiveTab('settings')}
                onLogout={() => {
                  logout();
                  navigate('/login');
                }}
              />
            )}
            <button
              type="button"
              onClick={() => {
                logout();
                navigate('/login');
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Đăng xuất</span>
            </button>
          </div>
        </header>

        {/* Mobile Tab Switcher */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-200 bg-white px-4 py-2 lg:hidden">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${
                  active ? 'bg-azota-50 text-azota-700' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Content Viewport */}
        <main className="mx-auto w-full max-w-7xl flex-1 overflow-y-auto p-4 sm:px-8 sm:py-6">
          {error && (
            <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700">
              <span>{error}</span>
              <button type="button" onClick={() => setError(null)} className="underline">
                Đóng
              </button>
            </div>
          )}

          {/* TAB 1: SYSTEM OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6 pb-8">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-extrabold text-slate-900">Tổng quan hệ thống Vexa</h1>
                  <p className="mt-1 text-sm text-slate-500">
                    Giám sát tài nguyên máy chủ, cơ sở dữ liệu SQLite và hoạt động toàn nền tảng.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    to="/dashboard/upload-docx"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-azota-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-azota-700"
                  >
                    <FilePlus2 className="h-4 w-4" />
                    Tạo đề mới
                  </Link>
                  <button
                    type="button"
                    onClick={() => setActiveTab('database')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
                  >
                    <Database className="h-4 w-4" />
                    Mở Database SQLite
                  </button>
                </div>
              </div>

              {/* 6 Live KPI Cards */}
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
                <button
                  type="button"
                  onClick={() => setActiveTab('users')}
                  className="rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-azota-300"
                >
                  <Users className="h-5 w-5 text-azota-600" />
                  <p className="mt-2.5 text-2xl font-black text-slate-900">
                    {overview?.counts.usersTotal ?? '—'}
                  </p>
                  <p className="text-xs font-semibold text-slate-500">Tài khoản</p>
                  <p className="mt-0.5 text-[10px] text-slate-400">
                    {overview?.counts.teachers ?? 0} GV • {overview?.counts.students ?? 0} HS
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('exams')}
                  className="rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-azota-300"
                >
                  <FileText className="h-5 w-5 text-emerald-600" />
                  <p className="mt-2.5 text-2xl font-black text-slate-900">
                    {overview?.counts.exams ?? '—'}
                  </p>
                  <p className="text-xs font-semibold text-slate-500">Đề thi</p>
                  <p className="mt-0.5 text-[10px] text-slate-400">Đang lưu trong DB</p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('submissions')}
                  className="rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-azota-300"
                >
                  <Award className="h-5 w-5 text-amber-500" />
                  <p className="mt-2.5 text-2xl font-black text-slate-900">
                    {overview?.counts.submissions ?? '—'}
                  </p>
                  <p className="text-xs font-semibold text-slate-500">Lượt nộp bài</p>
                  <p className="mt-0.5 text-[10px] text-slate-400">Đã chấm tự động</p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('donations')}
                  className="rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-rose-300"
                >
                  <Heart className="h-5 w-5 text-rose-500" />
                  <p className="mt-2.5 text-lg font-black text-rose-600">
                    {overview ? formatVnd(overview.counts.donationsTotalAmount) : '—'}
                  </p>
                  <p className="text-xs font-semibold text-slate-500">Ủng hộ (Nội bộ)</p>
                  <p className="mt-0.5 text-[10px] text-slate-400">
                    {overview?.counts.donations ?? 0} lượt ghi nhận
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('logs')}
                  className="rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-azota-300"
                >
                  <History className="h-5 w-5 text-sky-600" />
                  <p className="mt-2.5 text-2xl font-black text-slate-900">
                    {overview?.counts.loginLogs ?? '—'}
                  </p>
                  <p className="text-xs font-semibold text-slate-500">Lượt đăng nhập</p>
                  <p className="mt-0.5 text-[10px] text-slate-400">Nhật ký bảo mật</p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('database')}
                  className="rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-indigo-300"
                >
                  <HardDrive className="h-5 w-5 text-indigo-600" />
                  <p className="mt-2.5 text-xl font-black text-indigo-600">
                    {overview ? formatBytes(overview.system.dbSizeBytes) : '—'}
                  </p>
                  <p className="text-xs font-semibold text-slate-500">Dung lượng DB</p>
                  <p className="mt-0.5 text-[10px] text-slate-400">
                    SQLite {overview?.system.sqliteVersion || ''}
                  </p>
                </button>
              </div>

              {/* System Runtime Card + Quick Links */}
              <div className="grid gap-5 lg:grid-cols-12">
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
                  <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                    <Server className="h-4 w-4 text-azota-600" />
                    <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">
                      Thông số máy chủ &amp; Cơ sở dữ liệu
                    </h2>
                  </div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 text-xs">
                      <span className="text-slate-400">Đường dẫn SQLite</span>
                      <p className="mt-1 truncate font-mono font-bold text-slate-800" title={overview?.system.dbPath}>
                        {overview?.system.dbPath || 'data/azota.db'}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 text-xs">
                      <span className="text-slate-400">Phiên bản Runtime</span>
                      <p className="mt-1 font-mono font-bold text-slate-800">
                        Node {overview?.system.nodeVersion || '—'} • SQLite {overview?.system.sqliteVersion || '—'}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 text-xs">
                      <span className="flex items-center gap-1 text-slate-400">
                        <Cpu className="h-3.5 w-3.5" /> Bộ nhớ tiến trình (RSS)
                      </span>
                      <p className="mt-1 font-mono font-bold text-slate-800">
                        {overview?.system.memoryRssMb ?? 0} MB ({overview?.system.platform || 'win32'})
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 text-xs">
                      <span className="flex items-center gap-1 text-slate-400">
                        <Activity className="h-3.5 w-3.5" /> Thời gian hoạt động
                      </span>
                      <p className="mt-1 font-mono font-bold text-emerald-600">
                        Đang chạy • {formatUptime(overview?.system.uptimeSeconds || 0)}
                      </p>
                    </div>
                  </div>
                </section>

                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
                  <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                    <KeyRound className="h-4 w-4 text-amber-500" />
                    <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">
                      Chuyển nhanh giao diện cổng
                    </h2>
                  </div>
                  <div className="mt-4 space-y-2.5">
                    <Link
                      to="/dashboard"
                      className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs font-bold text-slate-800 transition hover:border-azota-300 hover:bg-azota-50"
                    >
                      <span className="inline-flex items-center gap-2">
                        <FileText className="h-4 w-4 text-azota-600" />
                        Cổng Giáo viên (Quản lý đề thi)
                      </span>
                      <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                    </Link>
                    <Link
                      to="/student"
                      className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs font-bold text-slate-800 transition hover:border-emerald-300 hover:bg-emerald-50"
                    >
                      <span className="inline-flex items-center gap-2">
                        <GraduationCap className="h-4 w-4 text-emerald-600" />
                        Cổng Học sinh (Vào thi bằng ID)
                      </span>
                      <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                    </Link>
                    <Link
                      to="/"
                      className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs font-bold text-slate-800 transition hover:border-slate-300"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Home className="h-4 w-4 text-slate-500" />
                        Trang chủ Vexa
                      </span>
                      <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                    </Link>
                  </div>
                </section>
              </div>

              {/* Recent Activity Row */}
              <div className="grid gap-5 lg:grid-cols-2">
                <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                      Lượt nộp bài gần nhất
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('submissions')}
                      className="text-xs font-bold text-azota-600 hover:underline"
                    >
                      Xem tất cả
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {submissions.length === 0 ? (
                      <p className="px-5 py-6 text-xs text-slate-500">Chưa có bài nộp nào.</p>
                    ) : (
                      submissions.slice(0, 5).map((sub) => (
                        <div key={sub.id} className="flex items-center justify-between gap-3 px-5 py-3 text-xs">
                          <div className="min-w-0">
                            <p className="truncate font-bold text-slate-800">{sub.studentName}</p>
                            <p className="truncate text-[11px] text-slate-500">{sub.examTitle}</p>
                          </div>
                          <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-0.5 font-extrabold text-emerald-700">
                            {formatScore(sub.score)}/{sub.maxScore}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </section>

                <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                      Đăng nhập gần nhất
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('logs')}
                      className="text-xs font-bold text-azota-600 hover:underline"
                    >
                      Xem tất cả
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {logs.length === 0 ? (
                      <p className="px-5 py-6 text-xs text-slate-500">Chưa có nhật ký đăng nhập.</p>
                    ) : (
                      logs.slice(0, 5).map((entry) => (
                        <div key={entry.id} className="flex items-center justify-between gap-3 px-5 py-3 text-xs">
                          <div className="min-w-0">
                            <p className="truncate font-bold text-slate-800">{entry.username}</p>
                            <p className="text-[11px] text-slate-500">
                              {new Date(entry.loggedInAt).toLocaleString('vi-VN')} • {entry.ipAddress}
                            </p>
                          </div>
                          {entry.status === 'success' ? (
                            <span className="inline-flex shrink-0 items-center gap-1 font-bold text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Thành công
                            </span>
                          ) : (
                            <span className="inline-flex shrink-0 items-center gap-1 font-bold text-rose-600">
                              <XCircle className="h-3.5 w-3.5" /> Thất bại
                            </span>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </section>
              </div>
            </div>
          )}

          {/* TAB 2: USERS MANAGEMENT */}
          {activeTab === 'users' && (
            <div className="space-y-5 pb-8">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-extrabold text-slate-900">Quản lý tài khoản</h1>
                  <p className="mt-1 text-sm text-slate-500">
                    Quản lý người dùng toàn hệ thống, phân quyền Giáo viên / Học sinh và kiểm soát tài khoản.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Tìm username, họ tên..."
                      className="rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs outline-none focus:border-azota-500"
                    />
                  </div>
                  <select
                    value={userRoleFilter}
                    onChange={(e) => setUserRoleFilter(e.target.value as typeof userRoleFilter)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold outline-none focus:border-azota-500"
                  >
                    <option value="all">Tất cả vai trò ({users.length})</option>
                    <option value="teacher">Giáo viên</option>
                    <option value="student">Học sinh</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
              </div>

              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3">ID</th>
                        <th className="px-4 py-3">Tài khoản</th>
                        <th className="px-4 py-3">Vai trò</th>
                        <th className="px-4 py-3">Phương thức</th>
                        <th className="px-4 py-3">Bài nộp</th>
                        <th className="px-4 py-3">Đăng nhập</th>
                        <th className="px-4 py-3">Ngày tạo</th>
                        <th className="px-4 py-3 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredUsers.map((u) => {
                        const isRootAdmin = u.role === 'admin' || u.username.toLowerCase() === 'admin';
                        return (
                          <tr key={u.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3 font-mono font-bold text-slate-500">#{u.id}</td>
                            <td className="px-4 py-3">
                              <p className="font-bold text-slate-900">{u.fullName}</p>
                              <p className="font-mono text-[11px] text-slate-500">
                                @{u.username} {u.email ? `• ${u.email}` : ''}
                              </p>
                            </td>
                            <td className="px-4 py-3">
                              {isRootAdmin ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-800">
                                  <Shield className="h-3 w-3" /> Admin
                                </span>
                              ) : (
                                <select
                                  value={u.role}
                                  onChange={(e) =>
                                    handleChangeUserRole(u, e.target.value as 'student' | 'teacher')
                                  }
                                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold outline-none focus:border-azota-500"
                                >
                                  <option value="student">Học sinh</option>
                                  <option value="teacher">Giáo viên</option>
                                </select>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                  u.provider === 'google'
                                    ? 'bg-rose-50 text-rose-700'
                                    : 'bg-azota-50 text-azota-700'
                                }`}
                              >
                                {u.provider === 'google' ? 'Google' : 'Nội bộ'}
                              </span>
                            </td>
                            <td className="px-4 py-3 font-bold text-slate-700">{u.submissionsCount}</td>
                            <td className="px-4 py-3 text-slate-600">{u.loginsCount}</td>
                            <td className="whitespace-nowrap px-4 py-3 text-slate-500">
                              {new Date(u.createdAt).toLocaleDateString('vi-VN')}
                            </td>
                            <td className="px-4 py-3 text-right">
                              {!isRootAdmin && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteUser(u)}
                                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold text-rose-600 hover:bg-rose-50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Xóa
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: EXAMS MANAGEMENT */}
          {activeTab === 'exams' && (
            <div className="space-y-5 pb-8">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-extrabold text-slate-900">Quản lý đề thi toàn hệ thống</h1>
                  <p className="mt-1 text-sm text-slate-500">
                    Xem, kiểm tra và quản lý tất cả các đề thi đang lưu trong SQLite.
                  </p>
                </div>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={examSearch}
                    onChange={(e) => setExamSearch(e.target.value)}
                    placeholder="Tìm tên đề, ID, môn..."
                    className="rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs outline-none focus:border-azota-500"
                  />
                </div>
              </div>

              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                {filteredExams.length === 0 ? (
                  <div className="px-6 py-10 text-center text-sm text-slate-500">
                    Chưa có đề thi nào trong hệ thống.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Đề thi</th>
                          <th className="px-4 py-3">ID</th>
                          <th className="px-4 py-3">Khối / Môn</th>
                          <th className="px-4 py-3">Số câu / Thời gian</th>
                          <th className="px-4 py-3">Lượt nộp</th>
                          <th className="px-4 py-3 text-right">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredExams.map((ex) => (
                          <tr key={ex.id} className="hover:bg-slate-50/70">
                            <td className="max-w-xs truncate px-4 py-3 font-bold text-slate-900">
                              {ex.title}
                            </td>
                            <td className="px-4 py-3">
                              <button
                                type="button"
                                onClick={() => copyId(ex.id)}
                                className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700"
                              >
                                <Copy className="h-3 w-3" />
                                {copiedId === ex.id ? 'Đã chép' : ex.id}
                              </button>
                            </td>
                            <td className="px-4 py-3 text-slate-600">
                              {ex.grade} • {ex.subject}
                            </td>
                            <td className="px-4 py-3 text-slate-600">
                              {ex.totalQuestions} câu • {ex.durationMinutes} phút
                            </td>
                            <td className="px-4 py-3 font-bold text-azota-700">{ex.submissionsCount}</td>
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex items-center gap-2">
                                <Link
                                  to={`/exam/${ex.id}`}
                                  className="inline-flex items-center gap-1 rounded-lg bg-azota-50 px-2.5 py-1 font-bold text-azota-700 hover:bg-azota-600 hover:text-white"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  Mở
                                </Link>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteExam(ex)}
                                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold text-rose-600 hover:bg-rose-50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Xóa
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: SUBMISSIONS */}
          {activeTab === 'submissions' && (
            <div className="space-y-5 pb-8">
              <div>
                <h1 className="text-2xl font-extrabold text-slate-900">Tất cả lượt nộp bài thi</h1>
                <p className="mt-1 text-sm text-slate-500">
                  Theo dõi kết quả chấm điểm tự động của toàn bộ thí sinh trên hệ thống.
                </p>
              </div>

              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3">#ID</th>
                        <th className="px-4 py-3">Thí sinh</th>
                        <th className="px-4 py-3">Đề thi</th>
                        <th className="px-4 py-3">Điểm số</th>
                        <th className="px-4 py-3">Thời gian làm</th>
                        <th className="px-4 py-3">Nộp lúc</th>
                        <th className="px-4 py-3 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {submissions.map((sub) => (
                        <tr key={sub.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-mono text-slate-500">#{sub.id}</td>
                          <td className="px-4 py-3 font-bold text-slate-800">
                            {sub.studentName}
                            {sub.studentClass ? ` (${sub.studentClass})` : ''}
                          </td>
                          <td className="max-w-xs truncate px-4 py-3 text-slate-700">
                            {sub.examTitle}{' '}
                            <span className="font-mono text-[10px] text-slate-400">({sub.examId})</span>
                          </td>
                          <td className="px-4 py-3">
                            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-extrabold text-emerald-700">
                              {formatScore(sub.score)} / {sub.maxScore}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-500">
                            {formatDurationClock(sub.durationSeconds)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-slate-500">
                            {new Date(sub.submittedAt).toLocaleString('vi-VN')}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-2">
                              <Link
                                to={`/exam/result/${sub.id}`}
                                className="rounded-lg bg-azota-50 px-2.5 py-1 font-bold text-azota-700 hover:bg-azota-600 hover:text-white"
                              >
                                Xem bài
                              </Link>
                              <button
                                type="button"
                                onClick={() => handleDeleteSubmission(sub)}
                                className="rounded-lg px-2 py-1 text-rose-600 hover:bg-rose-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: PRIVATE DONATIONS HISTORY */}
          {activeTab === 'donations' && (
            <div className="space-y-5 pb-8">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-extrabold text-slate-900">Lịch sử ủng hộ (Nội bộ)</h1>
                  <p className="mt-1 text-sm text-slate-500">
                    Dữ liệu lưu riêng trong SQLite, chỉ quản trị viên nhìn thấy và không công khai trên website.
                  </p>
                </div>
                <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3 text-right">
                  <p className="text-[11px] font-bold uppercase text-rose-600">Tổng số tiền ghi nhận</p>
                  <p className="text-xl font-black text-rose-700">{formatVnd(donationsTotal)}</p>
                </div>
              </div>

              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                {donations.length === 0 ? (
                  <div className="px-6 py-10 text-center text-sm text-slate-500">
                    Chưa có lượt ủng hộ nào được ghi nhận.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-3">#ID</th>
                          <th className="px-4 py-3">Người ủng hộ</th>
                          <th className="px-4 py-3">Số tiền</th>
                          <th className="px-4 py-3">Nội dung CK</th>
                          <th className="px-4 py-3">Lời nhắn</th>
                          <th className="px-4 py-3">Thời gian</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {donations.map((d) => (
                          <tr key={d.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3 font-mono text-slate-500">#{d.id}</td>
                            <td className="px-4 py-3">
                              <p className="font-bold text-slate-900">{d.donorName}</p>
                              {d.username && (
                                <p className="font-mono text-[10px] text-slate-400">@{d.username}</p>
                              )}
                            </td>
                            <td className="px-4 py-3 font-mono font-extrabold text-rose-600">
                              {formatVnd(d.amount)}
                            </td>
                            <td className="px-4 py-3 font-mono text-slate-600">{d.transferNote}</td>
                            <td className="max-w-xs truncate px-4 py-3 text-slate-600">
                              {d.message || '—'}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-slate-500">
                              {new Date(d.createdAt).toLocaleString('vi-VN')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 6: SYSTEM LOGIN LOGS */}
          {activeTab === 'logs' && (
            <div className="space-y-5 pb-8">
              <div>
                <h1 className="text-2xl font-extrabold text-slate-900">Nhật ký đăng nhập hệ thống</h1>
                <p className="mt-1 text-sm text-slate-500">
                  Theo dõi toàn bộ lượt đăng nhập thành công &amp; thất bại của mọi tài khoản.
                </p>
              </div>

              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Thời gian</th>
                        <th className="px-4 py-3">Tài khoản</th>
                        <th className="px-4 py-3">Phương thức</th>
                        <th className="px-4 py-3">Trạng thái</th>
                        <th className="px-4 py-3">Địa chỉ IP</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {logs.map((entry) => (
                        <tr key={entry.id} className="hover:bg-slate-50/70">
                          <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                            {new Date(entry.loggedInAt).toLocaleString('vi-VN')}
                          </td>
                          <td className="px-4 py-3 font-bold text-slate-900">{entry.username}</td>
                          <td className="px-4 py-3">{entry.provider === 'google' ? 'Google' : 'Nội bộ'}</td>
                          <td className="px-4 py-3">
                            {entry.status === 'success' ? (
                              <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                                <CheckCircle2 className="h-3.5 w-3.5" /> Thành công
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 font-bold text-rose-600">
                                <XCircle className="h-3.5 w-3.5" /> Thất bại
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-500">{entry.ipAddress}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 7: LIVE SQLITE DATABASE EXPLORER */}
          {activeTab === 'database' && (
            <div className="space-y-5 pb-8">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-extrabold text-slate-900">Trình duyệt Database SQLite</h1>
                  <p className="mt-1 text-sm text-slate-500">
                    Xem cấu trúc bảng và dữ liệu thực tế trực tiếp từ <code className="font-mono">data/azota.db</code>.
                  </p>
                </div>
                {tableInspect && (
                  <button
                    type="button"
                    onClick={handleExportTableJson}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-700"
                  >
                    <Download className="h-4 w-4" />
                    Xuất JSON ({tableInspect.table})
                  </button>
                )}
              </div>

              {/* Table Selector Pills */}
              <div className="flex flex-wrap gap-2">
                {dbTables.map((t) => {
                  const active = selectedTable === t.name;
                  return (
                    <button
                      key={t.name}
                      type="button"
                      onClick={() => {
                        setSelectedTable(t.name);
                        setDbRowSearch('');
                      }}
                      className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 font-mono text-xs font-bold transition ${
                        active
                          ? 'border-indigo-500 bg-indigo-50 text-indigo-700 ring-2 ring-indigo-500/20'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300'
                      }`}
                    >
                      <Table2 className="h-3.5 w-3.5" />
                      <span>{t.name}</span>
                      <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                        {t.rowCount}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Schema & Rows Viewer */}
              {loadingTable || !tableInspect ? (
                <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-14 text-sm text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                  Đang tải dữ liệu bảng...
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Column Schema Strip */}
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Cấu trúc cột — <span className="font-mono text-indigo-600">{tableInspect.table}</span> (
                        {tableInspect.rowCount} bản ghi)
                      </p>
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={dbRowSearch}
                          onChange={(e) => setDbRowSearch(e.target.value)}
                          placeholder="Lọc dòng trong bảng..."
                          className="rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs outline-none focus:border-indigo-500"
                        />
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {tableInspect.columns.map((col) => (
                        <span
                          key={col.name}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px]"
                        >
                          <strong className="text-slate-800">{col.name}</strong>
                          <span className="text-slate-400">{col.type}</span>
                          {col.pk && (
                            <span className="rounded bg-amber-100 px-1 text-[9px] font-extrabold text-amber-800">
                              PK
                            </span>
                          )}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Raw Data Table */}
                  <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    {filteredDbRows.length === 0 ? (
                      <div className="px-6 py-10 text-center text-xs text-slate-500">
                        Bảng không có bản ghi nào khớp điều kiện lọc.
                      </div>
                    ) : (
                      <div className="max-h-[480px] overflow-auto">
                        <table className="w-full text-left font-mono text-[11px]">
                          <thead className="sticky top-0 z-10 bg-slate-50 text-slate-600">
                            <tr>
                              {tableInspect.columns.map((col) => (
                                <th key={col.name} className="whitespace-nowrap border-b border-slate-200 px-3 py-2.5">
                                  {col.name}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {filteredDbRows.map((row, idx) => (
                              <tr key={idx} className="hover:bg-slate-50/70">
                                {tableInspect.columns.map((col) => {
                                  const val = row[col.name];
                                  return (
                                    <td
                                      key={col.name}
                                      className="max-w-[260px] truncate whitespace-nowrap px-3 py-2 text-slate-700"
                                      title={val == null ? 'NULL' : String(val)}
                                    >
                                      {val == null ? (
                                        <span className="italic text-slate-400">NULL</span>
                                      ) : (
                                        String(val)
                                      )}
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 8: SETTINGS */}
          {activeTab === 'settings' && <DashboardSettingsView />}
        </main>
      </div>
    </div>
  );
};
