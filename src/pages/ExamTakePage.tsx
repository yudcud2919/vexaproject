import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Calculator,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileCheck2,
  Flag,
  LayoutGrid,
  Loader2,
  Moon,
  Play,
  Send,
  ShieldAlert,
  Shuffle,
  Sun,
  X,
} from 'lucide-react';
import { AzotaLogo } from '../components/AzotaLogo';
import { RichMathText } from '../components/RichMathText';
import { ThemeToggle } from '../components/ThemeToggle';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { ParsedQuestion } from '../utils/azotaMarkupParser';
import {
  formatDurationClock,
  gradeExamSubmission,
  prepareExamQuestions,
} from '../utils/examGrading';
import {
  SavedExamRecord,
  fetchExamById,
  formatScore,
  getPointsPerQuestion,
  recordStudentExamAccess,
  submitExamToServer,
} from '../utils/examStorage';
import { pushNotification } from '../utils/notificationStore';

interface StudentRouteState {
  studentName?: string;
  studentClass?: string;
  studentCode?: string;
}

export const ExamTakePage: React.FC = () => {
  const { examId } = useParams<{ examId?: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { isDark: darkMode, toggleTheme } = useTheme();

  const studentState = (location.state as StudentRouteState | null) || {};
  const [phase, setPhase] = useState<'lobby' | 'taking'>('lobby');
  const [studentName, setStudentName] = useState(studentState.studentName || user?.fullName || '');
  const [studentClass, setStudentClass] = useState(studentState.studentClass || '12A1');
  const [studentCode, setStudentCode] = useState(studentState.studentCode || '');
  const [nameError, setNameError] = useState(false);

  const [exam, setExam] = useState<SavedExamRecord | null>(null);
  const [questions, setQuestions] = useState<ParsedQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [fontScale, setFontScale] = useState<'sm' | 'md' | 'lg'>('md');
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [showExitModal, setShowExitModal] = useState(false);
  const [showMobileSheet, setShowMobileSheet] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Real-time countdown state
  const [remainingSeconds, setRemainingSeconds] = useState(90 * 60);
  const totalSecondsRef = useRef(90 * 60);
  const hasSubmittedRef = useRef(false);

  // Student answers
  const [mcqAnswers, setMcqAnswers] = useState<Record<number, string>>({});
  const [tfAnswers, setTfAnswers] = useState<Record<string, 'T' | 'F'>>({});
  const [shortAnswers, setShortAnswers] = useState<Record<number, string>>({});
  const [flagged, setFlagged] = useState<Record<number, boolean>>({});
  const [activeQuestion, setActiveQuestion] = useState<number>(1);

  useEffect(() => {
    if (user?.fullName && !studentName) {
      setStudentName(user.fullName);
    }
  }, [user, studentName]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setNotFound(false);
    setPhase('lobby');
    hasSubmittedRef.current = false;

    fetchExamById(examId)
      .then((loaded) => {
        if (cancelled) return;
        if (!loaded) {
          setNotFound(true);
          return;
        }
        const prepared = prepareExamQuestions(
          loaded.questions || [],
          loaded.shuffleQuestions,
          loaded.shuffleOptions
        );
        const totalSec = Math.max(60, (loaded.durationMinutes || 90) * 60);
        totalSecondsRef.current = totalSec;

        setExam(loaded);
        setQuestions(prepared);
        setRemainingSeconds(totalSec);
        setMcqAnswers({});
        setTfAnswers({});
        setShortAnswers({});
        setFlagged({});
        setActiveQuestion(prepared[0]?.id ?? 1);

        if (user?.role === 'student') {
          recordStudentExamAccess(loaded.id, user.id);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [examId, user?.id, user?.role]);

  const handleStartExam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!exam) return;
    if (!studentName.trim()) {
      setNameError(true);
      return;
    }
    const prepared = prepareExamQuestions(
      exam.questions || [],
      exam.shuffleQuestions,
      exam.shuffleOptions
    );
    const totalSec = Math.max(60, (exam.durationMinutes || 90) * 60);
    totalSecondsRef.current = totalSec;
    hasSubmittedRef.current = false;

    setQuestions(prepared);
    setRemainingSeconds(totalSec);
    setMcqAnswers({});
    setTfAnswers({});
    setShortAnswers({});
    setFlagged({});
    setActiveQuestion(prepared[0]?.id ?? 1);
    setPhase('taking');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFinalizeSubmit = useCallback(async () => {
    if (!exam || hasSubmittedRef.current) return;
    hasSubmittedRef.current = true;
    setSubmitting(true);
    setShowSubmitModal(false);

    const elapsedSeconds = Math.max(1, totalSecondsRef.current - remainingSeconds);
    const graded = gradeExamSubmission({
      questions,
      partScores: exam.partScores,
      mcqAnswers,
      tfAnswers,
      shortAnswers,
      durationSeconds: elapsedSeconds,
    });

    const savedSubmission = await submitExamToServer(exam.id, {
      examId: exam.id,
      examTitle: exam.title,
      userId: user?.id ?? null,
      studentName: studentName.trim() || user?.fullName || 'Thí sinh',
      studentClass: studentClass.trim(),
      studentCode: studentCode.trim(),
      ...graded,
    });

    pushNotification({
      userId: user?.id,
      category: 'exam_submitted',
      title: 'Đã hoàn thành bài thi',
      message: `"${exam.title}" — Điểm số: ${formatScore(savedSubmission.score)}/${savedSubmission.maxScore}.`,
      link: `/exam/result/${savedSubmission.id}`,
    });

    navigate(`/exam/result/${savedSubmission.id}`, {
      replace: true,
      state: {
        submission: savedSubmission,
        images: exam.images || {},
        celebrate: true,
      },
    });
  }, [
    exam,
    remainingSeconds,
    questions,
    mcqAnswers,
    tfAnswers,
    shortAnswers,
    user?.id,
    user?.fullName,
    studentName,
    studentClass,
    studentCode,
    navigate,
  ]);

  // Real-time 1-second countdown timer + auto-submit at 00:00 (only runs once exam starts)
  useEffect(() => {
    if (loading || !exam || submitting || phase !== 'taking') return;
    const interval = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [loading, exam, submitting, phase]);

  useEffect(() => {
    if (!loading && exam && phase === 'taking' && remainingSeconds === 0 && !hasSubmittedRef.current) {
      handleFinalizeSubmit();
    }
  }, [remainingSeconds, loading, exam, phase, handleFinalizeSubmit]);

  // Browser tab close / refresh warning while actively taking the exam
  useEffect(() => {
    if (phase !== 'taking' || hasSubmittedRef.current) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [phase]);

  const part1 = useMemo(() => questions.filter((q) => q.part === 1), [questions]);
  const part2 = useMemo(() => questions.filter((q) => q.part === 2), [questions]);
  const part3 = useMemo(() => questions.filter((q) => q.part === 3), [questions]);

  const byPartCounts = useMemo(
    () => ({ 1: part1.length, 2: part2.length, 3: part3.length }),
    [part1.length, part2.length, part3.length]
  );

  const isQuestionAnswered = (q: ParsedQuestion): boolean => {
    if (q.type === 'mcq') return Boolean(mcqAnswers[q.id]);
    if (q.type === 'true_false') {
      const keys = (q.statements || []).map((s) => s.key);
      return keys.length > 0 && keys.every((k) => Boolean(tfAnswers[`${q.id}-${k}`]));
    }
    return Boolean((shortAnswers[q.id] || '').trim());
  };

  const answeredCount = questions.filter(isQuestionAnswered).length;
  const totalCount = questions.length;
  const unansweredCount = totalCount - answeredCount;
  const progressPct = totalCount > 0 ? Math.round((answeredCount / totalCount) * 100) : 0;

  const fontSizeClass =
    fontScale === 'sm' ? 'text-sm' : fontScale === 'lg' ? 'text-lg' : 'text-[15px]';

  const scrollToQuestion = (id: number) => {
    setActiveQuestion(id);
    setShowMobileSheet(false);
    const el = document.getElementById(`question-${id}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const jumpRelativeQuestion = (delta: -1 | 1) => {
    if (questions.length === 0) return;
    const curIdx = Math.max(0, questions.findIndex((q) => q.id === activeQuestion));
    const nextIdx = Math.min(questions.length - 1, Math.max(0, curIdx + delta));
    scrollToQuestion(questions[nextIdx].id);
  };

  const cycleFontScale = () => {
    setFontScale((prev) => (prev === 'sm' ? 'md' : prev === 'md' ? 'lg' : 'sm'));
  };

  const toggleFlag = (id: number) => {
    setFlagged((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const isLowTime = remainingSeconds <= 300 && remainingSeconds > 60;
  const isCriticalTime = remainingSeconds <= 60;
  const backPath =
    user?.role === 'admin' ? '/admin' : user?.role === 'student' ? '/student' : '/dashboard';

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f3f6fa] text-slate-600">
        <div className="flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-bold shadow-sm">
          <Loader2 className="h-4 w-4 animate-spin text-azota-600" />
          Đang chuẩn bị phòng thi...
        </div>
      </div>
    );
  }

  if (notFound || !exam) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#f3f6fa] px-4 text-center">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <AlertCircle className="mx-auto h-10 w-10 text-amber-500" />
          <h1 className="mt-3 text-lg font-extrabold text-slate-900">Không tìm thấy bài thi</h1>
          <p className="mt-1 text-sm text-slate-500">Đề thi không tồn tại hoặc đã bị xóa.</p>
          <Link
            to={backPath}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-azota-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-azota-700"
          >
            <ArrowLeft className="h-4 w-4" />
            Quay lại
          </Link>
        </div>
      </div>
    );
  }

  // Merged Waiting Room (Phòng chờ) right before the exam begins
  if (phase === 'lobby') {
    return (
      <div className="min-h-screen bg-[#f3f6fa] text-slate-800">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
            <Link to="/">
              <AzotaLogo size="sm" />
            </Link>
            <div className="flex items-center gap-3">
              <ThemeToggle />
              <Link
                to={backPath}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-azota-600"
              >
                <ArrowLeft className="h-4 w-4" />
                Quay lại
              </Link>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            {/* Top Blue Accent Banner */}
            <div className="bg-gradient-to-r from-azota-700 via-azota-600 to-blue-500 px-6 py-7 text-white sm:px-8">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 font-mono text-xs font-bold">
                  ID: {exam.id}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
                  <FileCheck2 className="h-3.5 w-3.5" />
                  {exam.grade} • {exam.subject}
                </span>
                {exam.purpose && (
                  <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">{exam.purpose}</span>
                )}
              </div>
              <h1 className="mt-3 break-words text-2xl font-extrabold leading-snug sm:text-3xl">{exam.title}</h1>
              {exam.description && <p className="mt-2 text-sm text-blue-100">{exam.description}</p>}
            </div>

            <div className="p-6 sm:p-8">
              {/* Exam Config Summary Grid */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3.5">
                  <Clock className="h-4 w-4 text-azota-600" />
                  <p className="mt-2 text-xs text-slate-500">Thời gian làm bài</p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900">{exam.durationMinutes} phút</p>
                </div>
                <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3.5">
                  <BookOpen className="h-4 w-4 text-azota-600" />
                  <p className="mt-2 text-xs text-slate-500">Số lượng câu hỏi</p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900">{exam.totalQuestions} câu</p>
                </div>
                <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3.5">
                  <FileCheck2 className="h-4 w-4 text-azota-600" />
                  <p className="mt-2 text-xs text-slate-500">Số lần làm bài</p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900">
                    {exam.attemptsAllowed === 0 ? 'Không giới hạn' : `${exam.attemptsAllowed} lần`}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3.5">
                  <Shuffle className="h-4 w-4 text-azota-600" />
                  <p className="mt-2 text-xs text-slate-500">Chế độ trộn đề</p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900">
                    {exam.shuffleQuestions && exam.shuffleOptions
                      ? 'Đảo câu & ĐA'
                      : exam.shuffleQuestions
                        ? 'Đảo câu hỏi'
                        : exam.shuffleOptions
                          ? 'Đảo đáp án'
                          : 'Giữ nguyên'}
                  </p>
                </div>
              </div>

              {/* 10-Point Scoring Structure */}
              <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-blue-100 bg-blue-50/50 px-4 py-2.5 text-xs text-slate-700">
                <Calculator className="h-4 w-4 shrink-0 text-azota-600" />
                <span className="font-bold">Thang điểm 10:</span>
                {exam.byPart[1] > 0 && (
                  <span className="rounded bg-white px-2 py-0.5 font-semibold text-blue-700">
                    Phần I ({exam.byPart[1]} câu): {exam.partScores[1]}đ
                  </span>
                )}
                {exam.byPart[2] > 0 && (
                  <span className="rounded bg-white px-2 py-0.5 font-semibold text-purple-700">
                    Phần II ({exam.byPart[2]} câu): {exam.partScores[2]}đ
                  </span>
                )}
                {exam.byPart[3] > 0 && (
                  <span className="rounded bg-white px-2 py-0.5 font-semibold text-emerald-700">
                    Phần III ({exam.byPart[3]} câu): {exam.partScores[3]}đ
                  </span>
                )}
              </div>

              {/* Student Identification Form */}
              <form className="mt-6 space-y-4" onSubmit={handleStartExam}>
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">Thông tin thí sinh</h2>
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Họ và tên <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={studentName}
                      onChange={(e) => {
                        setStudentName(e.target.value);
                        if (nameError) setNameError(false);
                      }}
                      placeholder="Nhập họ và tên đầy đủ"
                      className={`w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition ${
                        nameError
                          ? 'border-rose-400 focus:border-rose-500'
                          : 'border-slate-200 focus:border-azota-500 focus:ring-2 focus:ring-azota-500/15'
                      }`}
                    />
                    {nameError && <p className="mt-1 text-xs font-medium text-rose-600">Vui lòng nhập họ và tên</p>}
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">Lớp</label>
                    <input
                      type="text"
                      value={studentClass}
                      onChange={(e) => setStudentClass(e.target.value)}
                      placeholder="Ví dụ: 12A1"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none transition focus:border-azota-500 focus:ring-2 focus:ring-azota-500/15"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">Số báo danh</label>
                    <input
                      type="text"
                      value={studentCode}
                      onChange={(e) => setStudentCode(e.target.value)}
                      placeholder="Không bắt buộc"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none transition focus:border-azota-500 focus:ring-2 focus:ring-azota-500/15"
                    />
                  </div>
                </div>

                {/* Anti-cheat Notice */}
                <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-xs leading-relaxed text-amber-900">
                  <div className="flex items-center gap-2 font-bold text-amber-800">
                    <ShieldAlert className="h-4 w-4 text-amber-600" />
                    Lưu ý quy chế phòng thi trực tuyến
                  </div>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-amber-800/90">
                    <li>
                      Đồng hồ đếm ngược <strong>{exam.durationMinutes} phút</strong> chỉ bắt đầu chạy khi bạn nhấn{' '}
                      <strong>Bắt đầu làm bài</strong>.
                    </li>
                    <li>Khi hết giờ, bài thi sẽ được hệ thống tự động chấm điểm và lưu kết quả vào hệ thống.</li>
                  </ul>
                </div>

                <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-xs text-slate-500">
                    Điểm số & bài làm được lưu tự động vào cơ sở dữ liệu.
                  </span>
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-azota-600 px-7 py-3 text-sm font-bold text-white shadow-md shadow-azota-600/20 transition hover:bg-azota-700"
                  >
                    <Play className="h-4 w-4 fill-white" />
                    Bắt đầu làm bài
                  </button>
                </div>
              </form>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div
      className={`min-h-screen transition-colors ${
        darkMode ? 'dark bg-[#0f172a] text-slate-100' : 'bg-[#f3f6fa] text-slate-800'
      }`}
    >
      {/* Sticky Exam Header */}
      <header
        className={`sticky top-0 z-40 border-b backdrop-blur-md ${
          darkMode ? 'border-slate-800 bg-slate-900/95' : 'border-slate-200 bg-white/95'
        }`}
      >
        <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between gap-3 px-3 sm:px-6">
          {/* Left: Back & Exam Info */}
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setShowExitModal(true)}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition ${
                darkMode
                  ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
              title="Thoát khỏi bài thi"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-sm font-bold sm:text-base">{exam.title}</h1>
                <span
                  className={`hidden shrink-0 rounded-md px-2 py-0.5 font-mono text-[11px] font-bold sm:inline-block ${
                    darkMode ? 'bg-azota-500/20 text-azota-300' : 'bg-azota-50 text-azota-700'
                  }`}
                >
                  ID: {exam.id}
                </span>
              </div>
              <p className={`truncate text-xs ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                Thí sinh: <span className="font-semibold">{studentName}</span>
                {studentClass ? ` (${studentClass})` : ''} • {exam.subject}
                {(exam.shuffleQuestions || exam.shuffleOptions) && (
                  <span className="ml-2 inline-flex items-center gap-1 text-indigo-500">
                    <Shuffle className="h-3 w-3" /> Đã trộn đề
                  </span>
                )}
              </p>
            </div>
          </div>

          {/* Center: Sleek Horizontal Real-Time Countdown Timer */}
          <div
            className={`flex shrink-0 items-center gap-2.5 rounded-full border px-4 py-1.5 transition ${
              isCriticalTime
                ? 'animate-pulse border-rose-400 bg-rose-50 text-rose-700'
                : isLowTime
                  ? 'border-amber-300 bg-amber-50 text-amber-800'
                  : darkMode
                    ? 'border-azota-500/30 bg-azota-950/60 text-azota-200'
                    : 'border-azota-200 bg-azota-50/90 text-azota-800'
            }`}
          >
            <Clock className="h-4 w-4 shrink-0" />
            <span className="hidden text-[11px] font-bold uppercase tracking-wider sm:inline">
              Thời gian còn lại
            </span>
            <span className="hidden h-3.5 w-px bg-current opacity-25 sm:inline-block" />
            <span className="font-mono text-base font-extrabold tracking-tight sm:text-lg">
              {formatDurationClock(remainingSeconds)}
            </span>
          </div>

          {/* Right: Display Controls + Submit */}
          <div className="flex shrink-0 items-center gap-2">
            <div
              className={`hidden items-center rounded-lg border p-0.5 text-xs font-bold md:flex ${
                darkMode ? 'border-slate-700 bg-slate-800' : 'border-slate-200 bg-slate-50'
              }`}
            >
              {(['sm', 'md', 'lg'] as const).map((sz, i) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setFontScale(sz)}
                  className={`rounded-md px-2 py-1 transition ${
                    fontScale === sz
                      ? darkMode
                        ? 'bg-slate-700 text-white'
                        : 'bg-white text-azota-700 shadow-xs'
                      : darkMode
                        ? 'text-slate-400'
                        : 'text-slate-500'
                  }`}
                >
                  {i === 0 ? 'A-' : i === 1 ? 'A' : 'A+'}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={cycleFontScale}
              title="Đổi cỡ chữ"
              className={`flex h-9 items-center justify-center rounded-lg border px-2 text-xs font-extrabold transition md:hidden ${
                darkMode
                  ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {fontScale === 'sm' ? 'A-' : fontScale === 'lg' ? 'A+' : 'Aa'}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              title="Chuyển chế độ Sáng / Tối"
              className={`flex h-9 w-9 items-center justify-center rounded-lg border transition ${
                darkMode
                  ? 'border-slate-700 bg-slate-800 text-amber-300 hover:bg-slate-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => setShowSubmitModal(true)}
              disabled={submitting}
              className="hidden items-center gap-1.5 rounded-xl bg-azota-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-azota-700 disabled:opacity-60 sm:text-sm lg:inline-flex"
            >
              <Send className="h-3.5 w-3.5" />
              {submitting ? 'Đang chấm...' : 'Nộp bài'}
            </button>
          </div>
        </div>
        {/* Slim Live Progress Strip under Header (especially helpful on mobile) */}
        <div className="h-0.5 w-full bg-slate-100 dark:bg-slate-800 lg:hidden">
          <div
            style={{ width: `${progressPct}%` }}
            className="h-full bg-gradient-to-r from-azota-600 to-emerald-500 transition-all duration-300"
          />
        </div>
      </header>

      {/* Main Layout */}
      <div className="mx-auto grid max-w-[1600px] gap-5 px-3 pb-24 pt-3 sm:p-6 lg:grid-cols-12 lg:pb-8">
        {/* Left: Question Cards */}
        <div className="space-y-6 lg:col-span-8 xl:col-span-9">
          {/* PART 1: MCQ */}
          {part1.length > 0 && (
            <section className="space-y-4">
              <div
                className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 ${
                  darkMode ? 'border-slate-800 bg-slate-900' : 'border-blue-100 bg-blue-50/70'
                }`}
              >
                <div>
                  <h2 className="text-sm font-extrabold uppercase tracking-wide text-azota-700 dark:text-azota-300">
                    PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn ({part1.length} câu)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Mỗi câu đúng đạt{' '}
                    <strong>{formatScore(getPointsPerQuestion(1, exam.partScores, byPartCounts))} điểm</strong> (Tổng
                    phần: {exam.partScores[1]}đ)
                  </p>
                </div>
              </div>

              {part1.map((q) => {
                const selected = mcqAnswers[q.id];
                return (
                  <article
                    key={q.id}
                    id={`question-${q.id}`}
                    onClick={() => setActiveQuestion(q.id)}
                    className={`rounded-2xl border p-5 shadow-sm transition ${
                      activeQuestion === q.id
                        ? darkMode
                          ? 'border-azota-500/70 bg-slate-900 ring-1 ring-azota-500/40'
                          : 'border-azota-300 bg-white ring-2 ring-azota-500/15'
                        : darkMode
                          ? 'border-slate-800 bg-slate-900'
                          : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex h-7 items-center rounded-lg bg-azota-600 px-2.5 text-xs font-extrabold text-white">
                          Câu {q.partIndex ?? q.id}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {formatScore(getPointsPerQuestion(1, exam.partScores, byPartCounts))} đ
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFlag(q.id);
                        }}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                          flagged[q.id]
                            ? 'bg-amber-100 text-amber-800'
                            : darkMode
                              ? 'text-slate-400 hover:bg-slate-800'
                              : 'text-slate-500 hover:bg-slate-100'
                        }`}
                      >
                        <Flag className={`h-3.5 w-3.5 ${flagged[q.id] ? 'fill-amber-500 text-amber-500' : ''}`} />
                        {flagged[q.id] ? 'Đã đánh dấu' : 'Đánh dấu'}
                      </button>
                    </div>

                    <div className={`mt-3 leading-relaxed ${fontSizeClass}`}>
                      <RichMathText text={q.prompt} images={exam.images} />
                    </div>

                    <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                      {(q.options || []).map((opt) => {
                        const isPicked = selected === opt.key;
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => setMcqAnswers((prev) => ({ ...prev, [q.id]: opt.key }))}
                            className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                              isPicked
                                ? 'border-azota-600 bg-azota-50/80 font-semibold text-azota-900 dark:border-azota-500 dark:bg-azota-950/60 dark:text-azota-100'
                                : darkMode
                                  ? 'border-slate-700 bg-slate-800/50 text-slate-200 hover:border-slate-600'
                                  : 'border-slate-200 bg-slate-50/40 text-slate-700 hover:border-azota-300 hover:bg-white'
                            }`}
                          >
                            <span
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold transition ${
                                isPicked
                                  ? 'bg-azota-600 text-white'
                                  : darkMode
                                    ? 'border border-slate-600 bg-slate-800 text-slate-300'
                                    : 'border border-slate-300 bg-white text-slate-600'
                              }`}
                            >
                              {opt.key}
                            </span>
                            <span className={`flex-1 pt-0.5 ${fontSizeClass}`}>
                              <RichMathText text={opt.content} images={exam.images} />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </article>
                );
              })}
            </section>
          )}

          {/* PART 2: TRUE/FALSE */}
          {part2.length > 0 && (
            <section className="space-y-4">
              <div
                className={`rounded-xl border px-4 py-3 ${
                  darkMode ? 'border-slate-800 bg-slate-900' : 'border-purple-100 bg-purple-50/70'
                }`}
              >
                <h2 className="text-sm font-extrabold uppercase tracking-wide text-purple-700 dark:text-purple-300">
                  PHẦN II. Câu trắc nghiệm đúng sai ({part2.length} câu)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Trong mỗi ý a), b), c), d) ở mỗi câu, chọn Đúng hoặc Sai • Tối đa{' '}
                  <strong>{formatScore(getPointsPerQuestion(2, exam.partScores, byPartCounts))} đ/câu</strong> (Tổng
                  phần: {exam.partScores[2]}đ)
                </p>
              </div>

              {part2.map((q) => (
                <article
                  key={q.id}
                  id={`question-${q.id}`}
                  onClick={() => setActiveQuestion(q.id)}
                  className={`rounded-2xl border p-5 shadow-sm transition ${
                    activeQuestion === q.id
                      ? darkMode
                        ? 'border-purple-500/70 bg-slate-900 ring-1 ring-purple-500/40'
                        : 'border-purple-300 bg-white ring-2 ring-purple-500/15'
                      : darkMode
                        ? 'border-slate-800 bg-slate-900'
                        : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-7 items-center rounded-lg bg-purple-600 px-2.5 text-xs font-extrabold text-white">
                        Câu {q.partIndex ?? q.id}
                      </span>
                      <span className="rounded-full bg-purple-50 px-2 py-0.5 text-[11px] font-bold text-purple-700 dark:bg-purple-950/60 dark:text-purple-200">
                        {formatScore(getPointsPerQuestion(2, exam.partScores, byPartCounts))} đ
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleFlag(q.id);
                      }}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                        flagged[q.id]
                          ? 'bg-amber-100 text-amber-800'
                          : darkMode
                            ? 'text-slate-400 hover:bg-slate-800'
                            : 'text-slate-500 hover:bg-slate-100'
                      }`}
                    >
                      <Flag className={`h-3.5 w-3.5 ${flagged[q.id] ? 'fill-amber-500 text-amber-500' : ''}`} />
                      {flagged[q.id] ? 'Đã đánh dấu' : 'Đánh dấu'}
                    </button>
                  </div>

                  <div className={`mt-3 leading-relaxed ${fontSizeClass}`}>
                    <RichMathText text={q.prompt} images={exam.images} />
                  </div>

                  <div className="mt-4 space-y-2.5">
                    {(q.statements || []).map((st) => {
                      const k = `${q.id}-${st.key}`;
                      const picked = tfAnswers[k];
                      return (
                        <div
                          key={st.key}
                          className={`flex flex-col justify-between gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center ${
                            darkMode ? 'border-slate-700 bg-slate-800/50' : 'border-slate-200 bg-slate-50/50'
                          }`}
                        >
                          <div className={`flex-1 ${fontSizeClass}`}>
                            <span className="mr-1.5 font-extrabold text-purple-700 dark:text-purple-300">
                              {st.key})
                            </span>
                            <RichMathText text={st.content} images={exam.images} />
                          </div>
                          <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto">
                            <button
                              type="button"
                              onClick={() => setTfAnswers((prev) => ({ ...prev, [k]: 'T' }))}
                              className={`flex-1 rounded-xl px-3 py-2.5 text-xs font-bold transition sm:flex-none sm:min-w-[72px] sm:rounded-lg sm:py-1.5 ${
                                picked === 'T'
                                  ? 'bg-emerald-600 text-white shadow-sm'
                                  : darkMode
                                    ? 'border border-slate-600 bg-slate-800 text-slate-300 hover:bg-slate-700'
                                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                              }`}
                            >
                              Đúng
                            </button>
                            <button
                              type="button"
                              onClick={() => setTfAnswers((prev) => ({ ...prev, [k]: 'F' }))}
                              className={`flex-1 rounded-xl px-3 py-2.5 text-xs font-bold transition sm:flex-none sm:min-w-[72px] sm:rounded-lg sm:py-1.5 ${
                                picked === 'F'
                                  ? 'bg-rose-600 text-white shadow-sm'
                                  : darkMode
                                    ? 'border border-slate-600 bg-slate-800 text-slate-300 hover:bg-slate-700'
                                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                              }`}
                            >
                              Sai
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </article>
              ))}
            </section>
          )}

          {/* PART 3: SHORT ANSWER */}
          {part3.length > 0 && (
            <section className="space-y-4">
              <div
                className={`rounded-xl border px-4 py-3 ${
                  darkMode ? 'border-slate-800 bg-slate-900' : 'border-emerald-100 bg-emerald-50/70'
                }`}
              >
                <h2 className="text-sm font-extrabold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                  PHẦN III. Câu trắc nghiệm trả lời ngắn ({part3.length} câu)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Nhập kết quả chính xác vào ô trống • Mỗi câu đúng đạt{' '}
                  <strong>{formatScore(getPointsPerQuestion(3, exam.partScores, byPartCounts))} điểm</strong> (Tổng
                  phần: {exam.partScores[3]}đ)
                </p>
              </div>

              {part3.map((q) => (
                <article
                  key={q.id}
                  id={`question-${q.id}`}
                  onClick={() => setActiveQuestion(q.id)}
                  className={`rounded-2xl border p-5 shadow-sm transition ${
                    activeQuestion === q.id
                      ? darkMode
                        ? 'border-emerald-500/70 bg-slate-900 ring-1 ring-emerald-500/40'
                        : 'border-emerald-300 bg-white ring-2 ring-emerald-500/15'
                      : darkMode
                        ? 'border-slate-800 bg-slate-900'
                        : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-7 items-center rounded-lg bg-emerald-600 px-2.5 text-xs font-extrabold text-white">
                        Câu {q.partIndex ?? q.id}
                      </span>
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-200">
                        {formatScore(getPointsPerQuestion(3, exam.partScores, byPartCounts))} đ
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleFlag(q.id);
                      }}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                        flagged[q.id]
                          ? 'bg-amber-100 text-amber-800'
                          : darkMode
                            ? 'text-slate-400 hover:bg-slate-800'
                            : 'text-slate-500 hover:bg-slate-100'
                      }`}
                    >
                      <Flag className={`h-3.5 w-3.5 ${flagged[q.id] ? 'fill-amber-500 text-amber-500' : ''}`} />
                      {flagged[q.id] ? 'Đã đánh dấu' : 'Đánh dấu'}
                    </button>
                  </div>

                  <div className={`mt-3 leading-relaxed ${fontSizeClass}`}>
                    <RichMathText text={q.prompt} images={exam.images} />
                  </div>

                  <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
                    <label className="text-xs font-bold text-slate-500">Đáp án của bạn:</label>
                    <input
                      type="text"
                      value={shortAnswers[q.id] || ''}
                      onChange={(e) => setShortAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                      placeholder="Nhập đáp án (VD: 8 hoặc 0.67)"
                      className={`w-full rounded-xl border px-3.5 py-2.5 text-base font-bold outline-none transition sm:w-64 sm:py-2 sm:text-sm ${
                        darkMode
                          ? 'border-slate-700 bg-slate-800 text-white focus:border-emerald-500'
                          : 'border-slate-300 bg-white text-slate-900 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15'
                      }`}
                    />
                  </div>
                </article>
              ))}
            </section>
          )}
        </div>

        {/* Right: Sticky Answer Sheet Sidebar (Desktop) */}
        <aside className="hidden lg:col-span-4 lg:block xl:col-span-3">
          <div
            className={`sticky top-20 rounded-2xl border p-5 shadow-sm ${
              darkMode ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'
            }`}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold">Phiếu trả lời</h3>
              <span className="text-xs font-bold text-azota-600">
                {answeredCount}/{totalCount} câu ({progressPct}%)
              </span>
            </div>

            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                style={{ width: `${progressPct}%` }}
                className="h-full rounded-full bg-gradient-to-r from-azota-600 to-emerald-500 transition-all duration-300"
              />
            </div>

            <div className="mt-4 max-h-[calc(100vh-330px)] space-y-4 overflow-y-auto p-1.5">
              {[
                { label: 'Phần I • Trắc nghiệm', items: part1 },
                { label: 'Phần II • Đúng / Sai', items: part2 },
                { label: 'Phần III • Trả lời ngắn', items: part3 },
              ]
                .filter((g) => g.items.length > 0)
                .map((group) => (
                  <div key={group.label}>
                    <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      {group.label}
                    </p>
                    <div className="grid grid-cols-5 gap-1.5">
                      {group.items.map((q) => {
                        const done = isQuestionAnswered(q);
                        const isFlg = flagged[q.id];
                        const isCur = activeQuestion === q.id;
                        return (
                          <button
                            key={q.id}
                            type="button"
                            onClick={() => scrollToQuestion(q.id)}
                            className={`relative flex h-10 w-full flex-col items-center justify-center rounded-lg border text-xs font-bold transition ${
                              isCur ? 'ring-2 ring-azota-600 ring-offset-1 dark:ring-offset-slate-900 ' : ''
                            }${
                              done
                                ? 'border-azota-600 bg-azota-600 text-white'
                                : darkMode
                                  ? 'border-slate-700 bg-slate-800 text-slate-300 hover:border-slate-500'
                                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-azota-300'
                            }`}
                          >
                            <span>{q.partIndex ?? q.id}</span>
                            {isFlg && (
                              <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-amber-400 ring-2 ring-white dark:ring-slate-900" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-[11px] text-slate-500 dark:border-slate-800">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded bg-azota-600" /> Đã làm
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded border border-slate-300 bg-slate-50" /> Chưa làm
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> Đánh dấu
              </span>
            </div>

            <button
              type="button"
              onClick={() => setShowSubmitModal(true)}
              disabled={submitting}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-azota-600 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-azota-700 disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              Nộp bài & Chấm điểm
            </button>
          </div>
        </aside>
      </div>

      {/* Submit Confirmation Modal */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div
            className={`w-full max-w-md rounded-2xl border p-6 shadow-2xl ${
              darkMode ? 'border-slate-700 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-800'
            }`}
          >
            <div className="flex items-start justify-between">
              <h3 className="text-lg font-extrabold">Xác nhận nộp bài thi?</h3>
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2 rounded-xl bg-slate-50 p-4 text-sm dark:bg-slate-800/70">
              <div className="flex justify-between">
                <span className="text-slate-500">Đã hoàn thành:</span>
                <strong className="text-emerald-600">
                  {answeredCount}/{totalCount} câu
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Chưa làm:</span>
                <strong className={unansweredCount > 0 ? 'text-amber-600' : 'text-slate-700'}>
                  {unansweredCount} câu
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Thời gian còn lại:</span>
                <strong className="font-mono text-azota-600">{formatDurationClock(remainingSeconds)}</strong>
              </div>
            </div>

            {unansweredCount > 0 && (
              <p className="mt-3 text-xs font-medium text-amber-600">
                Bạn vẫn còn {unansweredCount} câu chưa hoàn thành. Bạn chắc chắn muốn nộp bài ngay bây giờ?
              </p>
            )}

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                Làm tiếp
              </button>
              <button
                type="button"
                onClick={handleFinalizeSubmit}
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-azota-600 px-5 py-2 text-sm font-bold text-white shadow-sm hover:bg-azota-700 disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                {submitting ? 'Đang chấm điểm...' : 'Nộp bài ngay'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Exit Exam Warning Modal */}
      {showExitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs">
          <div
            className={`w-full max-w-md rounded-2xl border p-6 shadow-2xl ${
              darkMode ? 'border-slate-700 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-800'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400">
                  <ShieldAlert className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-extrabold">Cảnh báo thoát bài thi!</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowExitModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Bài làm của bạn hiện <strong>chưa được nộp</strong> (đã trả lời{' '}
              <strong>
                {answeredCount}/{totalCount} câu
              </strong>
              ). Nếu thoát ngay bây giờ, toàn bộ câu trả lời hiện tại sẽ bị hủy và kết quả sẽ không được ghi nhận.
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowExitModal(false)}
                className="rounded-xl bg-azota-600 px-5 py-2 text-sm font-bold text-white shadow-sm hover:bg-azota-700"
              >
                Tiếp tục làm bài
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowExitModal(false);
                  setPhase('lobby');
                }}
                className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-bold text-rose-600 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
              >
                Xác nhận thoát
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Sticky Bottom Exam Action Bar (< lg) */}
      <div
        className={`fixed inset-x-0 bottom-0 z-40 border-t px-3 py-2.5 backdrop-blur-md lg:hidden ${
          darkMode
            ? 'border-slate-800 bg-slate-900/95 text-slate-100'
            : 'border-slate-200 bg-white/95 text-slate-800 shadow-[0_-4px_20px_rgba(15,23,42,0.06)]'
        }`}
      >
        <div className="mx-auto flex max-w-xl items-center justify-between gap-2">
          {/* Open Answer Sheet Drawer */}
          <button
            type="button"
            onClick={() => setShowMobileSheet(true)}
            className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-extrabold transition active:scale-95 ${
              darkMode
                ? 'border-slate-700 bg-slate-800 text-slate-100'
                : 'border-slate-200 bg-slate-50 text-slate-800'
            }`}
          >
            <LayoutGrid className="h-4 w-4 text-azota-600" />
            <span>
              {answeredCount}/{totalCount}
            </span>
          </button>

          {/* Quick Prev / Next Question Thumb Buttons */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => jumpRelativeQuestion(-1)}
              aria-label="Câu trước"
              className={`flex h-9 w-9 items-center justify-center rounded-xl border transition active:scale-95 ${
                darkMode
                  ? 'border-slate-700 bg-slate-800 text-slate-200'
                  : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => jumpRelativeQuestion(1)}
              aria-label="Câu tiếp theo"
              className={`flex h-9 w-9 items-center justify-center rounded-xl border transition active:scale-95 ${
                darkMode
                  ? 'border-slate-700 bg-slate-800 text-slate-200'
                  : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Primary Submit Button */}
          <button
            type="button"
            onClick={() => setShowSubmitModal(true)}
            disabled={submitting}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-azota-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition active:scale-[0.98] hover:bg-azota-700 disabled:opacity-60"
          >
            <Send className="h-3.5 w-3.5" />
            {submitting ? 'Đang chấm...' : 'Nộp bài'}
          </button>
        </div>
      </div>

      {/* Mobile Slide-Up Answer Sheet Drawer */}
      {showMobileSheet && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-slate-900/55 backdrop-blur-xs lg:hidden"
          onClick={() => setShowMobileSheet(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`animate-card-fade flex max-h-[82vh] w-full flex-col rounded-t-3xl border-t p-5 shadow-2xl ${
              darkMode
                ? 'border-slate-700 bg-slate-900 text-slate-100'
                : 'border-slate-200 bg-white text-slate-800'
            }`}
          >
            <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-slate-300 dark:bg-slate-700" />
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold">Phiếu trả lời</h3>
                <p className="text-xs font-semibold text-azota-600">
                  Đã làm {answeredCount}/{totalCount} câu ({progressPct}%)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowMobileSheet(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500 dark:border-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                style={{ width: `${progressPct}%` }}
                className="h-full rounded-full bg-gradient-to-r from-azota-600 to-emerald-500 transition-all duration-300"
              />
            </div>

            <div className="mt-4 flex-1 space-y-4 overflow-y-auto p-1.5">
              {[
                { label: 'Phần I • Trắc nghiệm', items: part1 },
                { label: 'Phần II • Đúng / Sai', items: part2 },
                { label: 'Phần III • Trả lời ngắn', items: part3 },
              ]
                .filter((g) => g.items.length > 0)
                .map((group) => (
                  <div key={group.label}>
                    <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      {group.label}
                    </p>
                    <div className="grid grid-cols-6 gap-2">
                      {group.items.map((q) => {
                        const done = isQuestionAnswered(q);
                        const isFlg = flagged[q.id];
                        const isCur = activeQuestion === q.id;
                        return (
                          <button
                            key={q.id}
                            type="button"
                            onClick={() => scrollToQuestion(q.id)}
                            className={`relative flex h-11 w-full items-center justify-center rounded-xl border text-xs font-extrabold transition active:scale-95 ${
                              isCur ? 'ring-2 ring-azota-600 ring-offset-1 dark:ring-offset-slate-900 ' : ''
                            }${
                              done
                                ? 'border-azota-600 bg-azota-600 text-white'
                                : darkMode
                                  ? 'border-slate-700 bg-slate-800 text-slate-300'
                                  : 'border-slate-200 bg-slate-50 text-slate-700'
                            }`}
                          >
                            <span>{q.partIndex ?? q.id}</span>
                            {isFlg && (
                              <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-amber-400 ring-2 ring-white dark:ring-slate-900" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-[11px] text-slate-500 dark:border-slate-800">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded bg-azota-600" /> Đã làm
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded border border-slate-300 bg-slate-50" /> Chưa làm
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> Đánh dấu
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setShowMobileSheet(false);
                setShowSubmitModal(true);
              }}
              disabled={submitting}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-azota-600 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-azota-700"
            >
              <Send className="h-4 w-4" />
              Nộp bài &amp; Chấm điểm
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
