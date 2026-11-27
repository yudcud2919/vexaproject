import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  BarChart3,
  BookOpenCheck,
  CheckCircle2,
  Clock,
  Eye,
  GraduationCap,
  Heart,
  History,
  KeyRound,
  Loader2,
  LogOut,
  Play,
  RotateCcw,
  ShieldCheck,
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
  ExamSubmissionRecord,
  SavedExamRecord,
  fetchExamById,
  fetchRecentSubmissions,
  fetchStudentAccessedExams,
  formatScore,
  recordStudentExamAccess,
} from '../utils/examStorage';
import { formatDurationClock } from '../utils/examGrading';

export const StudentPortalPage: React.FC = () => {
  const { user, logout, fetchLoginLogs } = useAuth();
  const navigate = useNavigate();
  const [logs, setLogs] = useState<LoginLogEntry[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [myExams, setMyExams] = useState<SavedExamRecord[]>([]);
  const [loadingExams, setLoadingExams] = useState(true);
  const [submissions, setSubmissions] = useState<ExamSubmissionRecord[]>([]);

  const [joinId, setJoinId] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [activeView, setActiveView] = useState<'portal' | 'stats' | 'settings' | 'donate'>('portal');

  useEffect(() => {
    let cancelled = false;
    setLoadingExams(true);

    Promise.all([
      fetchStudentAccessedExams(user?.id),
      fetchRecentSubmissions(undefined, { mine: true, userId: user?.id }),
    ])
      .then(([accessedExams, mySubs]) => {
        if (cancelled) return;
        setMyExams(accessedExams);
        setSubmissions(mySubs);
      })
      .finally(() => {
        if (!cancelled) setLoadingExams(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  useEffect(() => {
    if (!user) return;
    setLoadingLogs(true);
    fetchLoginLogs()
      .then((data) => setLogs(data))
      .catch(() => setLogs([]))
      .finally(() => setLoadingLogs(false));
  }, [user, fetchLoginLogs]);

  // Map examId -> latest submission & attempt count for quick status badges
  const submissionStatsByExam = useMemo(() => {
    const map = new Map<string, { count: number; latest: ExamSubmissionRecord }>();
    for (const sub of submissions) {
      const key = sub.examId.toLowerCase();
      const prev = map.get(key);
      if (!prev) {
        map.set(key, { count: 1, latest: sub });
      } else {
        map.set(key, { count: prev.count + 1, latest: prev.latest });
      }
    }
    return map;
  }, [submissions]);

  async function handleJoinById(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = joinId.trim().toLowerCase();
    if (!cleaned) {
      setJoinError('Vui lòng nhập mã ID bài thi (VD: a4k9-m2x7).');
      return;
    }
    setJoinError(null);
    setJoining(true);
    try {
      const found = await fetchExamById(cleaned);
      if (!found) {
        setJoinError(`Không tìm thấy đề thi có mã ID "${cleaned}".`);
        return;
      }
      await recordStudentExamAccess(found.id, user?.id);
      navigate(`/exam/${found.id}`);
    } finally {
      setJoining(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f3f6fa] text-slate-800">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-4">
            <Link to="/">
              <AzotaLogo size="sm" />
            </Link>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
              <GraduationCap className="h-3.5 w-3.5" />
              Cổng Học sinh
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setActiveView((v) => (v === 'stats' ? 'portal' : 'stats'))}
              className={`hidden items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition sm:inline-flex ${
                activeView === 'stats'
                  ? 'border-azota-300 bg-azota-50 text-azota-700'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5 text-azota-600" />
              Thống kê điểm
            </button>
            <button
              type="button"
              onClick={() => setActiveView((v) => (v === 'donate' ? 'portal' : 'donate'))}
              className={`hidden items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition sm:inline-flex ${
                activeView === 'donate'
                  ? 'border-rose-300 bg-rose-50 text-rose-700'
                  : 'border-rose-200 bg-white text-rose-600 hover:bg-rose-50'
              }`}
            >
              <Heart className="h-3.5 w-3.5 fill-rose-500 text-rose-500" />
              Ủng hộ
            </button>
            <ThemeToggle />
            <NotificationBell userId={user?.id} />
            {user && (
              <UserProfileMenu
                user={user}
                stats={[
                  { label: 'Bài đã tham gia', value: myExams.length },
                  { label: 'Bài đã nộp', value: submissions.length },
                ]}
                onOpenSettings={() => setActiveView('settings')}
                onOpenDonate={() => setActiveView('donate')}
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
              title="Đăng xuất"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 sm:px-3"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Đăng xuất</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Bar (< sm) */}
      <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-200 bg-white px-3 py-2 sm:hidden">
        {[
          { id: 'portal' as const, label: 'Phòng thi', icon: BookOpenCheck },
          { id: 'stats' as const, label: 'Thống kê', icon: BarChart3 },
          { id: 'donate' as const, label: 'Ủng hộ', icon: Heart },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeView === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveView(tab.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                active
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

      {activeView !== 'portal' ? (
        <main className="mx-auto max-w-6xl space-y-5 px-4 py-7 sm:px-6">
          <button
            type="button"
            onClick={() => setActiveView('portal')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 shadow-xs transition hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Quay lại Cổng Học sinh
          </button>
          {activeView === 'stats' ? (
            <ScoreStatsView />
          ) : activeView === 'settings' ? (
            <DashboardSettingsView />
          ) : (
            <DonateView />
          )}
        </main>
      ) : (
        <main className="mx-auto max-w-6xl space-y-6 px-4 py-7 sm:px-6">
        {/* Welcome Banner + Direct Join by xxxx-xxxx Exam ID */}
        <section className="rounded-2xl bg-gradient-to-r from-azota-700 via-azota-600 to-sky-500 p-6 text-white shadow-sm sm:p-8">
          <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-blue-100">
                Khu vực Học sinh Vexa
              </p>
              <h1 className="mt-1 text-2xl font-extrabold sm:text-3xl">
                Xin chào, {user?.fullName || 'Học sinh'}!
              </h1>
              <p className="mt-1.5 text-sm text-blue-100">
                Nhập mã ID bài thi (<code className="rounded bg-white/15 px-1.5 py-0.5 font-mono">xxxx-xxxx</code>)
                do giáo viên cấp để vào phòng thi. Các bài thi bạn đã nhập mã hoặc đã làm sẽ tự động lưu bên dưới.
              </p>
            </div>

            <form onSubmit={handleJoinById} className="w-full max-w-md space-y-2">
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative flex-1">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={joinId}
                    onChange={(e) => {
                      setJoinId(e.target.value);
                      if (joinError) setJoinError(null);
                    }}
                    placeholder="Nhập ID bài thi (VD: ab12-cd34)"
                    className="w-full rounded-xl border border-white/20 bg-white py-2.5 pl-9 pr-3 font-mono text-base font-bold text-slate-900 outline-none placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 sm:text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={joining}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-60"
                >
                  <Play className="h-3.5 w-3.5 fill-white" />
                  {joining ? 'Đang tìm...' : 'Vào phòng thi'}
                </button>
              </div>
              {joinError && (
                <p className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500/90 px-2.5 py-1 text-xs font-semibold text-white">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  {joinError}
                </p>
              )}
            </form>
          </div>
        </section>

        {/* ONLY Exams this student has joined by ID or previously taken */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
            <div className="flex items-center gap-2">
              <BookOpenCheck className="h-4 w-4 text-azota-600" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">
                Bài thi đã tham gia / đã nhập mã
              </h2>
            </div>
            <span className="text-xs font-semibold text-slate-400">{myExams.length} bài thi</span>
          </div>

          {loadingExams ? (
            <div className="flex items-center gap-2 px-6 py-8 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-azota-600" />
              Đang tải danh sách bài thi của bạn...
            </div>
          ) : myExams.length === 0 ? (
            <div className="px-6 py-10 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-azota-50 text-azota-600">
                <KeyRound className="h-6 w-6" />
              </div>
              <p className="mt-3 text-sm font-bold text-slate-800">Bạn chưa có bài thi nào trong danh sách</p>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                Hãy nhập mã ID bài thi (<code className="rounded bg-slate-100 px-1 py-0.5 font-mono">xxxx-xxxx</code>)
                từ giáo viên ở khung phía trên. Những bài thi bạn đã nhập mã hoặc từng làm sẽ hiển thị lại tại đây.
              </p>
            </div>
          ) : (
            <div className="max-h-[340px] divide-y divide-slate-100 overflow-y-auto">
              {myExams.map((exam) => {
                const stat = submissionStatsByExam.get(exam.id.toLowerCase());
                return (
                  <div
                    key={exam.id}
                    className="flex flex-col justify-between gap-4 px-6 py-4 transition hover:bg-slate-50/70 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="break-words text-base font-bold text-slate-900">{exam.title}</h3>
                        <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700">
                          ID: {exam.id}
                        </span>
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                          {exam.grade} • {exam.subject}
                        </span>
                        {stat && (
                          <span className="rounded-full bg-azota-50 px-2 py-0.5 text-[11px] font-bold text-azota-700">
                            Đã làm {stat.count} lần • Gần nhất: {formatScore(stat.latest.score)}đ
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-4 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          {exam.durationMinutes} phút
                        </span>
                        <span>{exam.totalQuestions} câu hỏi</span>
                        {exam.purpose && <span>{exam.purpose}</span>}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {stat && (
                        <Link
                          to={`/exam/result/${stat.latest.id}`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Xem kết quả
                        </Link>
                      )}
                      <Link
                        to={`/exam/${exam.id}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-azota-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-azota-700"
                      >
                        {stat ? <RotateCcw className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                        {stat ? 'Làm lại' : 'Làm bài'}
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Saved Exam Submissions History */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-emerald-600" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">
                Kết quả bài thi đã nộp
              </h2>
            </div>
            <span className="text-xs font-semibold text-slate-500">{submissions.length} bài đã nộp</span>
          </div>

          {submissions.length === 0 ? (
            <div className="px-6 py-6 text-sm text-slate-500">
              Bạn chưa nộp bài thi nào. Hãy nhập mã ID bài thi ở trên để bắt đầu làm bài.
            </div>
          ) : (
            <>
              {/* Mobile Stacked Cards (No Horizontal Scroll) */}
              <div className="max-h-[340px] divide-y divide-slate-100 overflow-y-auto md:hidden">
                {submissions.map((sub) => (
                  <div key={sub.id} className="space-y-2.5 px-4 py-3.5">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-sm font-bold text-slate-900">{sub.examTitle}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                          <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono font-bold text-slate-600">
                            {sub.examId}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono">
                            <Clock className="h-3 w-3" />
                            {formatDurationClock(sub.durationSeconds)}
                          </span>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-xl bg-emerald-50 px-2.5 py-1 text-xs font-black text-emerald-700">
                        {formatScore(sub.score)} / {sub.maxScore}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="truncate text-[11px] text-slate-500">
                        Thí sinh: <strong className="text-slate-700">{sub.studentName}</strong>
                      </span>
                      <Link
                        to={`/exam/result/${sub.id}`}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-azota-50 px-3 py-1.5 text-xs font-bold text-azota-700 hover:bg-azota-600 hover:text-white"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Xem lại
                      </Link>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden max-h-[240px] overflow-auto md:block">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-50 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="px-6 py-3">Đề thi</th>
                      <th className="px-4 py-3">ID</th>
                      <th className="px-4 py-3">Thí sinh</th>
                      <th className="px-4 py-3">Điểm số</th>
                      <th className="px-4 py-3">Thời gian</th>
                      <th className="px-4 py-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {submissions.map((sub) => (
                      <tr key={sub.id} className="hover:bg-slate-50/70">
                        <td className="max-w-xs truncate px-6 py-3 font-bold text-slate-800">{sub.examTitle}</td>
                        <td className="px-4 py-3 font-mono text-slate-600">{sub.examId}</td>
                        <td className="px-4 py-3 text-slate-700">{sub.studentName}</td>
                        <td className="px-4 py-3">
                          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-extrabold text-emerald-700">
                            {formatScore(sub.score)} / {sub.maxScore}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-slate-500">
                          {formatDurationClock(sub.durationSeconds)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Link
                            to={`/exam/result/${sub.id}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-azota-50 px-3 py-1 font-bold text-azota-700 hover:bg-azota-600 hover:text-white"
                          >
                            Xem lại
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>

        {/* Student Login Logs */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-azota-600" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">
                Lịch sử đăng nhập của bạn
              </h2>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-azota-50 px-2.5 py-0.5 text-xs font-semibold text-azota-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              {logs.length} bản ghi
            </span>
          </div>

          {loadingLogs ? (
            <div className="px-6 py-6 text-sm text-slate-500">Đang tải lịch sử đăng nhập...</div>
          ) : logs.length === 0 ? (
            <div className="px-6 py-6 text-sm text-slate-500">Chưa có bản ghi đăng nhập nào.</div>
          ) : (
            <>
              {/* Mobile Stacked Login Cards */}
              <div className="max-h-[260px] divide-y divide-slate-100 overflow-y-auto md:hidden">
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
              <div className="hidden max-h-[200px] overflow-auto md:block">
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
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            entry.provider === 'google'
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
        </section>
      </main>
      )}
    </div>
  );
};
