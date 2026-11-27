import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  CheckCircle2,
  Clock,
  Copy,
  FilePlus2,
  FileText,
  Folder,
  Heart,
  History,
  Home,
  LogOut,
  Pencil,
  Play,
  Search,
  Settings,
  ShieldCheck,
  Shuffle,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { AzotaLogo } from '../components/AzotaLogo';
import { DashboardSettingsView } from '../components/DashboardSettingsView';
import { DonateView } from '../components/DonateView';
import { NotificationBell } from '../components/NotificationBell';
import { ScoreStatsView } from '../components/ScoreStatsView';
import { ThemeToggle } from '../components/ThemeToggle';
import { UserProfileMenu } from '../components/UserProfileMenu';
import { LoginLogEntry, useAuth } from '../context/AuthContext';
import {
  SavedExamRecord,
  deleteExamEverywhere,
  fetchExamsFromServer,
  loadCreatedExams,
} from '../utils/examStorage';
import { pushNotification } from '../utils/notificationStore';

type DashboardTab = 'exams' | 'stats' | 'settings' | 'donate';

export const DashboardPage: React.FC = () => {
  const { user, logout, fetchLoginLogs } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [activeTab, setActiveTab] = useState<DashboardTab>('exams');
  const [logs, setLogs] = useState<LoginLogEntry[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [createdExams, setCreatedExams] = useState<SavedExamRecord[]>(() => loadCreatedExams());
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState<{
    id: string;
    title: string;
    isEdit: boolean;
  } | null>(null);

  useEffect(() => {
    fetchExamsFromServer().then((exams) => setCreatedExams(exams));
  }, []);

  useEffect(() => {
    const state = location.state as { savedToast?: { id: string; title: string; isEdit: boolean } } | null;
    if (state?.savedToast) {
      setSavedToast(state.savedToast);
      fetchExamsFromServer().then((exams) => setCreatedExams(exams));
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.state, location.pathname, navigate]);

  useEffect(() => {
    if (!savedToast) return;
    const timer = window.setTimeout(() => setSavedToast(null), 3800);
    return () => window.clearTimeout(timer);
  }, [savedToast]);

  function copyExamId(id: string) {
    navigator.clipboard.writeText(id).catch(() => { });
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
  }

  useEffect(() => {
    if (!user) {
      setLogs([]);
      return;
    }
    setLoadingLogs(true);
    fetchLoginLogs()
      .then((data) => setLogs(data))
      .catch(() => setLogs([]))
      .finally(() => setLoadingLogs(false));
  }, [user, fetchLoginLogs]);

  const totalTeacherSubmissions = createdExams.reduce(
    (sum, ex) => sum + Number(ex.submissionsCount || 0),
    0
  );

  const filteredExams = createdExams.filter((exam) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      exam.title.toLowerCase().includes(q) ||
      exam.id.toLowerCase().includes(q) ||
      exam.subject.toLowerCase().includes(q) ||
      exam.grade.toLowerCase().includes(q)
    );
  });

  return (
    <div className="flex min-h-screen bg-[#f3f6fa] text-slate-800 lg:h-screen lg:overflow-hidden">
      {/* Azota Left Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-16 items-center border-b border-slate-100 px-6">
          <Link to="/">
            <AzotaLogo />
          </Link>
        </div>

        <nav className="flex-1 space-y-1 p-4">
          <Link
            to="/"
            className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
          >
            <Home className="h-4 w-4 text-slate-400" />
            Màn hình chính
          </Link>

          <button
            type="button"
            onClick={() => setActiveTab('exams')}
            className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${activeTab === 'exams'
                ? 'bg-azota-50 text-azota-700'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
          >
            <FileText className={`h-4 w-4 ${activeTab === 'exams' ? 'text-azota-600' : 'text-slate-400'}`} />
            Đề thi
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('stats')}
            className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
              activeTab === 'stats'
                ? 'bg-azota-50 text-azota-700'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <BarChart3 className={`h-4 w-4 ${activeTab === 'stats' ? 'text-azota-600' : 'text-slate-400'}`} />
            Thống kê điểm
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${activeTab === 'settings'
                ? 'bg-azota-50 text-azota-700'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
          >
            <Settings className={`h-4 w-4 ${activeTab === 'settings' ? 'text-azota-600' : 'text-slate-400'}`} />
            Cài đặt
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('donate')}
            className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${activeTab === 'donate'
                ? 'bg-rose-50 text-rose-700'
                : 'text-slate-600 hover:bg-rose-50/60 hover:text-rose-700'
              }`}
          >
            <Heart
              className={`h-4 w-4 ${activeTab === 'donate' ? 'fill-rose-500 text-rose-500' : 'text-rose-400'
                }`}
            />
            Ủng hộ
          </button>
        </nav>

        <div className="m-4 rounded-xl bg-gradient-to-br from-azota-600 to-azota-700 p-4 text-white">
          <p className="text-xs font-bold uppercase tracking-wider text-blue-100">Tạo đề nhanh</p>
          <p className="mt-1 text-sm font-semibold">Tải lên file Word hoặc PDF để tạo đề trong 1 phút</p>
          <Link
            to="/dashboard/upload-docx"
            className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-white px-3 py-2 text-xs font-bold text-azota-700 transition hover:bg-blue-50"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            Tạo đề thi mới
          </Link>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col lg:overflow-hidden">
        {/* Topbar */}
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-8">
          <div className="flex items-center gap-3">
            <Link to="/" className="lg:hidden">
              <AzotaLogo size="sm" />
            </Link>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-azota-50 px-3 py-1 text-xs font-bold text-azota-700">
              Cổng Giáo viên
            </span>
            <div className="relative hidden w-72 sm:block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm theo tên đề, mã ID, môn học..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-4 text-sm outline-none transition focus:border-azota-500 focus:bg-white"
              />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <ThemeToggle />
            <NotificationBell userId={user?.id} />

            {user ? (
              <div className="flex items-center gap-2">
                <UserProfileMenu
                  user={user}
                  stats={[
                    { label: 'Đề đã tạo', value: createdExams.length },
                    { label: 'Lượt nộp bài', value: totalTeacherSubmissions },
                  ]}
                  onOpenSettings={() => setActiveTab('settings')}
                  onOpenDonate={() => setActiveTab('donate')}
                  onLogout={() => {
                    logout();
                    navigate('/login');
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    navigate('/login');
                  }}
                  title="Đăng xuất"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Đăng xuất</span>
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                className="rounded-lg bg-azota-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-azota-700"
              >
                Đăng nhập
              </Link>
            )}
          </div>
        </header>

        {/* Mobile Tab Switcher (hidden on desktop where Sidebar is visible) */}
        <div className="flex items-center gap-2 overflow-x-auto border-b border-slate-200 bg-white px-4 py-2 lg:hidden">
          {[
            { id: 'exams' as const, label: 'Đề thi', icon: FileText },
            { id: 'stats' as const, label: 'Thống kê điểm', icon: BarChart3 },
            { id: 'settings' as const, label: 'Cài đặt', icon: Settings },
            { id: 'donate' as const, label: 'Ủng hộ', icon: Heart },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${active
                    ? tab.id === 'donate'
                      ? 'bg-rose-50 text-rose-700'
                      : 'bg-azota-50 text-azota-700'
                    : 'text-slate-600 hover:bg-slate-100'
                  }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {activeTab === 'stats' ? (
          <main className="mx-auto w-full max-w-6xl flex-1 overflow-y-auto p-4 sm:px-8 sm:py-6">
            <ScoreStatsView />
          </main>
        ) : activeTab === 'settings' ? (
          <main className="mx-auto w-full max-w-5xl flex-1 overflow-y-auto p-4 sm:px-8 sm:py-6">
            <DashboardSettingsView />
          </main>
        ) : activeTab === 'donate' ? (
          <main className="mx-auto w-full max-w-5xl flex-1 overflow-y-auto p-4 sm:px-8 sm:py-6">
            <DonateView />
          </main>
        ) : (
          <main className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col gap-5 p-4 sm:px-8 sm:py-5 lg:overflow-hidden">
            {/* Action header */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-extrabold text-slate-900">Danh sách đề thi</h1>
                <p className="mt-1 text-sm text-slate-500">
                  Quản lý đề thi trắc nghiệm, tự luận và theo dõi lượt nộp bài của học sinh
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <Link
                  to="/dashboard/upload-docx"
                  className="inline-flex items-center gap-2 rounded-xl bg-azota-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-azota-700"
                >
                  <FilePlus2 className="h-4 w-4" />
                  Tạo đề từ Word / PDF
                </Link>
              </div>
            </div>

            {/* Mobile Search Box (< sm) */}
            <div className="relative sm:hidden">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm theo tên đề, mã ID, môn học..."
                className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-4 text-base outline-none focus:border-azota-500"
              />
            </div>

            {/* Real-time Overview Stats Row */}
            <div className="grid shrink-0 gap-3 sm:grid-cols-3">
              {[
                { name: 'Tổng số đề đã tạo', value: `${createdExams.length} đề thi` },
                { name: 'Tổng lượt học sinh nộp bài', value: `${totalTeacherSubmissions} lượt nộp` },
                {
                  name: 'Đề đang mở thi',
                  value: `${createdExams.filter((e) => e.status === 'active').length} đề thi`,
                },
              ].map((stat) => (
                <div
                  key={stat.name}
                  className="flex items-center gap-3.5 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 text-amber-500">
                    <Folder className="h-5 w-5 fill-amber-400/30" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-slate-800">{stat.name}</p>
                    <p className="text-xs text-slate-500">{stat.value}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* Exam Cards List — Scoped Internal Scrollbar */}
            <div className="flex min-h-[240px] flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-6 py-3.5">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
                  Đề thi của bạn
                </h2>
                <span className="text-xs font-medium text-slate-400">
                  {filteredExams.length} đề thi
                </span>
              </div>

              <div className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto">
                {filteredExams.length === 0 ? (
                  <div className="px-6 py-12 text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-azota-50 text-azota-600">
                      <FileText className="h-6 w-6" />
                    </div>
                    <p className="mt-3 text-sm font-bold text-slate-800">
                      {searchQuery.trim()
                        ? `Không tìm thấy đề thi phù hợp với "${searchQuery.trim()}"`
                        : 'Bạn chưa tạo đề thi nào'}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {searchQuery.trim()
                        ? 'Thử nhập từ khóa hoặc mã ID khác.'
                        : 'Nhấn "Tạo đề từ Word / PDF" để bắt đầu số hóa đề thi đầu tiên của bạn.'}
                    </p>
                  </div>
                ) : (
                  filteredExams.map((exam) => (
                  <div
                    key={exam.id}
                    className="flex flex-col justify-between gap-4 bg-blue-50/20 px-6 py-4 transition hover:bg-slate-50/80 sm:flex-row sm:items-center"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-4">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                        <FileText className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            to={`/exam/intro/${exam.id}`}
                            className="break-all text-base font-bold text-slate-900 hover:text-azota-600 sm:break-words"
                          >
                            {exam.title}
                          </Link>
                          <button
                            type="button"
                            onClick={() => copyExamId(exam.id)}
                            title="Nhấp để sao chép ID đề thi"
                            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700 hover:border-azota-300 hover:text-azota-700"
                          >
                            <Copy className="h-3 w-3" />
                            {copiedId === exam.id ? 'Đã chép' : exam.id}
                          </button>
                          <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                            {exam.sourceType.toUpperCase()}
                          </span>
                          <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                            {exam.grade} • {exam.subject}
                          </span>
                          {(exam.shuffleQuestions || exam.shuffleOptions) && (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                              <Shuffle className="h-3 w-3" />
                              {exam.shuffleQuestions && exam.shuffleOptions
                                ? 'Đảo câu & đáp án'
                                : exam.shuffleQuestions
                                  ? 'Đảo câu hỏi'
                                  : 'Đảo đáp án'}
                            </span>
                          )}
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" />
                            {exam.durationMinutes} phút
                          </span>
                          <span>
                            {exam.totalQuestions} câu (P1: {exam.partScores[1]}đ • P2: {exam.partScores[2]}đ • P3:{' '}
                            {exam.partScores[3]}đ)
                          </span>
                          <span>{exam.purpose}</span>
                          <span>{exam.submissionsCount} lượt nộp</span>
                          <span>Ngày tạo: {exam.createdAt}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                      <Link
                        to={`/dashboard/upload-docx?edit=${encodeURIComponent(exam.id)}`}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:border-azota-300 hover:bg-azota-50 hover:text-azota-700"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Chỉnh sửa
                      </Link>
                      <Link
                        to={`/exam/intro/${exam.id}`}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-azota-50 px-3.5 py-2 text-xs font-bold text-azota-700 transition hover:bg-azota-600 hover:text-white"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Làm thử
                      </Link>
                      <button
                        type="button"
                        title="Xóa đề thi này"
                        onClick={() => {
                          deleteExamEverywhere(exam.id).then(() => {
                            setCreatedExams((prev) => prev.filter((item) => item.id !== exam.id));
                            pushNotification({
                              userId: user?.id,
                              category: 'exam_deleted',
                              title: 'Đã xóa đề thi',
                              message: `Đề "${exam.title}" (ID: ${exam.id}) đã được xóa khỏi hệ thống.`,
                            });
                          });
                        }}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))
                )}
              </div>
            </div>

            {/* Login Logs Section — Scoped Internal Scrollbar */}
            <div className="flex shrink-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-6 py-3.5">
                <div className="flex items-center gap-2">
                  <History className="h-4 w-4 text-azota-600" />
                  <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">
                    Lịch sử đăng nhập của bạn
                  </h2>
                </div>
                {user && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-azota-50 px-2.5 py-0.5 text-xs font-semibold text-azota-700">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {logs.length} bản ghi
                  </span>
                )}
              </div>

              {!user ? (
                <div className="px-6 py-6 text-center">
                  <p className="text-sm text-slate-500">
                    Bạn chưa đăng nhập. Hãy đăng nhập hoặc đăng ký tài khoản để xem lịch sử đăng nhập
                    được lưu trong cơ sở dữ liệu.
                  </p>
                  <Link
                    to="/login"
                    className="mt-3 inline-flex items-center gap-2 rounded-xl bg-azota-600 px-4 py-2 text-xs font-bold text-white hover:bg-azota-700"
                  >
                    Đi tới trang Đăng nhập / Đăng ký
                  </Link>
                </div>
              ) : loadingLogs ? (
                <div className="px-6 py-5 text-sm text-slate-500">Đang tải lịch sử đăng nhập...</div>
              ) : logs.length === 0 ? (
                <div className="px-6 py-5 text-sm text-slate-500">Chưa có bản ghi đăng nhập nào.</div>
              ) : (
                <>
                  {/* Mobile Stacked Login Cards */}
                  <div className="max-h-[220px] divide-y divide-slate-100 overflow-y-auto md:hidden">
                    {logs.map((entry) => (
                      <div key={entry.id} className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate font-bold text-slate-800">{entry.username}</span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                entry.provider === 'google'
                                  ? 'bg-rose-50 text-rose-700'
                                  : 'bg-azota-50 text-azota-700'
                              }`}
                            >
                              {entry.provider === 'google' ? 'Google' : 'Tài khoản'}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-slate-500">
                            {new Date(entry.loggedInAt).toLocaleString('vi-VN')} •{' '}
                            <span className="font-mono">{entry.ipAddress}</span>
                          </p>
                        </div>
                        {entry.status === 'success' ? (
                          <span className="inline-flex shrink-0 items-center gap-1 font-bold text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            OK
                          </span>
                        ) : (
                          <span className="inline-flex shrink-0 items-center gap-1 font-bold text-rose-600">
                            <XCircle className="h-3.5 w-3.5" />
                            Lỗi
                          </span>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Desktop Table */}
                  <div className="hidden max-h-[185px] overflow-auto md:block">
                    <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 z-10 bg-slate-50 text-[11px] uppercase text-slate-500">
                      <tr>
                        <th className="px-6 py-3">Thời gian</th>
                        <th className="px-4 py-3">Tài khoản</th>
                        <th className="px-4 py-3">Phương thức</th>
                        <th className="px-4 py-3">Trạng thái</th>
                        <th className="px-4 py-3">IP</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {logs.map((entry) => (
                        <tr key={entry.id} className="hover:bg-slate-50/70">
                          <td className="whitespace-nowrap px-6 py-3 font-medium text-slate-700">
                            {new Date(entry.loggedInAt).toLocaleString('vi-VN')}
                          </td>
                          <td className="px-4 py-3 font-semibold text-slate-800">{entry.username}</td>
                          <td className="px-4 py-3">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${entry.provider === 'google'
                                  ? 'bg-rose-50 text-rose-700'
                                  : 'bg-azota-50 text-azota-700'
                                }`}
                            >
                              {entry.provider === 'google' ? 'Google' : 'Tài khoản'}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            {entry.status === 'success' ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Thành công
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 font-semibold text-rose-600">
                                <XCircle className="h-3.5 w-3.5" />
                                Thất bại
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-500">{entry.ipAddress}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                </>
              )}
            </div>
          </main>
        )}
      </div>

      {/* Saved Exam Confirmation Toast (Top-right below Navbar) */}
      {savedToast && (
        <div
          role="status"
          aria-live="polite"
          className="animate-card-fade fixed right-5 top-20 z-50 flex max-w-sm items-start gap-2.5 rounded-xl border border-emerald-200 bg-white/95 px-4 py-3 text-xs shadow-xl backdrop-blur"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <div className="min-w-0 flex-1">
            <p className="font-extrabold text-emerald-800">
              {savedToast.isEdit ? 'Đã lưu thay đổi đề thi!' : 'Đã lưu & xuất bản đề thi thành công!'}
            </p>
            <p className="mt-0.5 truncate text-slate-600" title={savedToast.title}>
              {savedToast.title}
            </p>
            <span className="mt-1 inline-block rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-700">
              ID: {savedToast.id}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSavedToast(null)}
            className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
