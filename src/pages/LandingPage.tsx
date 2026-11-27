import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  KeyRound,
  LayoutDashboard,
  Loader2,
  LogOut,
  Mail,
  MousePointer2,
  Play,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { AzotaLogo } from '../components/AzotaLogo';
import { ThemeToggle } from '../components/ThemeToggle';
import { SITE_CONFIG } from '../config/siteConfig';
import { useAuth } from '../context/AuthContext';
import { fetchExamById, recordStudentExamAccess } from '../utils/examStorage';

type TargetKey = 'opt-B' | 'palette-6' | 'opt-A' | 'submit-btn';

interface GuideStep {
  id: number;
  label: string;
  hint: string;
  target: TargetKey;
  questionIndex: 0 | 1;
  beforeClickOption: string | null;
  afterClickOption: string | null;
  beforeDoneNumbers: number[];
  afterDoneNumbers: number[];
  beforeFlagged: number | null;
  afterFlagged: number | null;
  activePaletteNumber: number;
  highlightSubmit?: boolean;
  showSubmittedToast?: boolean;
}

const DEMO_QUESTIONS = [
  {
    number: 1,
    meta: 'Phần I • 0.25đ',
    text: "Cho hàm số y = f(x) có đạo hàm f'(x) = x² - 4x + 3. Hàm số nghịch biến trên khoảng nào dưới đây?",
    options: [
      { k: 'A', t: '(-∞; 1)' },
      { k: 'B', t: '(1; 3)' },
      { k: 'C', t: '(3; +∞)' },
      { k: 'D', t: '(0; 2)' },
    ],
  },
  {
    number: 6,
    meta: 'Phần I • 0.25đ',
    text: 'Tập nghiệm của bất phương trình 2^(x - 1) > 8 là khoảng nào dưới đây?',
    options: [
      { k: 'A', t: '(4; +∞)' },
      { k: 'B', t: '(3; +∞)' },
      { k: 'C', t: '(-∞; 4)' },
      { k: 'D', t: '[4; +∞)' },
    ],
  },
];

const GUIDE_STEPS: GuideStep[] = [
  {
    id: 0,
    label: 'Chọn đáp án',
    hint: 'Bước 1: Nhấn chọn trực tiếp đáp án đúng B (1; 3)',
    target: 'opt-B',
    questionIndex: 0,
    beforeClickOption: null,
    afterClickOption: 'B',
    beforeDoneNumbers: [2, 3, 4, 5, 7, 8],
    afterDoneNumbers: [1, 2, 3, 4, 5, 7, 8],
    beforeFlagged: 6,
    afterFlagged: 6,
    activePaletteNumber: 1,
  },
  {
    id: 1,
    label: 'Chuyển câu nhanh',
    hint: 'Bước 2: Nhấn ô số 6 trên Phiếu câu hỏi để nhảy tới câu đánh dấu',
    target: 'palette-6',
    questionIndex: 0,
    beforeClickOption: 'B',
    afterClickOption: null,
    beforeDoneNumbers: [1, 2, 3, 4, 5, 7, 8],
    afterDoneNumbers: [1, 2, 3, 4, 5, 7, 8],
    beforeFlagged: 6,
    afterFlagged: 6,
    activePaletteNumber: 6,
  },
  {
    id: 2,
    label: 'Tự động lưu',
    hint: 'Bước 3: Chọn đáp án A (4; +∞) — ô số 6 lập tức chuyển xanh đã làm',
    target: 'opt-A',
    questionIndex: 1,
    beforeClickOption: null,
    afterClickOption: 'A',
    beforeDoneNumbers: [1, 2, 3, 4, 5, 7, 8],
    afterDoneNumbers: [1, 2, 3, 4, 5, 6, 7, 8],
    beforeFlagged: 6,
    afterFlagged: null,
    activePaletteNumber: 6,
  },
  {
    id: 3,
    label: 'Nộp bài tức thì',
    hint: 'Bước 4: Nhấn Nộp bài để chấm điểm & xem kết quả tự động',
    target: 'submit-btn',
    questionIndex: 1,
    beforeClickOption: 'A',
    afterClickOption: 'A',
    beforeDoneNumbers: [1, 2, 3, 4, 5, 6, 7, 8],
    afterDoneNumbers: [1, 2, 3, 4, 5, 6, 7, 8],
    beforeFlagged: null,
    afterFlagged: null,
    activePaletteNumber: 6,
    highlightSubmit: true,
    showSubmittedToast: true,
  },
];

const FLOATING_SYMBOLS = [
  { text: '∑', top: '12%', left: '6%', delay: '0s', reverse: false },
  { text: 'A', top: '22%', left: '44%', delay: '1.2s', reverse: true },
  { text: 'π', top: '76%', left: '8%', delay: '2.1s', reverse: true },
  { text: '∫', top: '16%', left: '91%', delay: '0.7s', reverse: false },
  { text: '✓', top: '80%', left: '92%', delay: '1.8s', reverse: false },
  { text: 'B', top: '82%', left: '46%', delay: '2.6s', reverse: true },
];

const STEP_DURATION_MS = 2800;
const CLICK_DELAY_MS = 750;

export const LandingPage: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [joinExamId, setJoinExamId] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joiningExam, setJoiningExam] = useState(false);

  const [stepIdx, setStepIdx] = useState(0);
  const [cycleKey, setCycleKey] = useState(0);
  const [clicked, setClicked] = useState(false);
  const [pressing, setPressing] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(44 * 60 + 52);
  const [cursorCoords, setCursorCoords] = useState<{ x: number; y: number } | null>(null);

  const cardRef = useRef<HTMLDivElement | null>(null);
  const targetRefs = useRef<Record<TargetKey, HTMLElement | null>>({
    'opt-B': null,
    'palette-6': null,
    'opt-A': null,
    'submit-btn': null,
  });

  const currentStep = GUIDE_STEPS[stepIdx];

  // For step 1 (clicking palette-6), switch question content right when clicked!
  const displayedQuestionIndex: 0 | 1 =
    stepIdx === 1 ? (clicked ? 1 : 0) : currentStep.questionIndex;
  const currentQ = DEMO_QUESTIONS[displayedQuestionIndex];

  const selectedOption = clicked ? currentStep.afterClickOption : currentStep.beforeClickOption;
  const doneNumbers = clicked ? currentStep.afterDoneNumbers : currentStep.beforeDoneNumbers;
  const flaggedNumber = clicked ? currentStep.afterFlagged : currentStep.beforeFlagged;
  const showToast = Boolean(currentStep.showSubmittedToast && clicked);
  const highlightSubmit = Boolean(currentStep.highlightSubmit && clicked);

  // Measure exact target element center inside cardRef so cursor lands precisely on the button
  const updateCursorPosition = useCallback((targetKey: TargetKey) => {
    const cardEl = cardRef.current;
    const targetEl = targetRefs.current[targetKey];
    if (!cardEl || !targetEl) return;

    const cardRect = cardEl.getBoundingClientRect();
    const targetRect = targetEl.getBoundingClientRect();

    setCursorCoords({
      x: targetRect.left - cardRect.left + targetRect.width * 0.56,
      y: targetRect.top - cardRect.top + targetRect.height * 0.55,
    });
  }, []);

  // Re-measure when step changes or window resizes
  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      updateCursorPosition(currentStep.target);
    });
    const onResize = () => updateCursorPosition(currentStep.target);
    window.addEventListener('resize', onResize);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
    };
  }, [currentStep.target, displayedQuestionIndex, updateCursorPosition]);

  // Continuous, unstoppable auto-loop across all 4 steps
  useEffect(() => {
    setClicked(false);
    setPressing(false);

    const clickTimer = window.setTimeout(() => {
      setPressing(true);
      setClicked(true);
    }, CLICK_DELAY_MS);

    const releaseTimer = window.setTimeout(() => {
      setPressing(false);
    }, CLICK_DELAY_MS + 220);

    const nextStepTimer = window.setTimeout(() => {
      setStepIdx((prev) => (prev + 1) % GUIDE_STEPS.length);
      setCycleKey((k) => k + 1);
    }, STEP_DURATION_MS);

    return () => {
      window.clearTimeout(clickTimer);
      window.clearTimeout(releaseTimer);
      window.clearTimeout(nextStepTimer);
    };
  }, [stepIdx, cycleKey]);

  // Live ticking countdown in the exam mockup
  useEffect(() => {
    const tick = window.setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 44 * 60 + 52));
    }, 1000);
    return () => window.clearInterval(tick);
  }, []);

  const minutes = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const seconds = String(secondsLeft % 60).padStart(2, '0');
  const dashboardPath =
    user?.role === 'admin' ? '/admin' : user?.role === 'student' ? '/student' : '/dashboard';

  const handleJoinExamById = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinExamId.trim().toLowerCase();
    if (!cleaned) {
      setJoinError('Vui lòng nhập mã ID bài thi (VD: a4k9-m2x7).');
      return;
    }
    setJoinError(null);
    setJoiningExam(true);
    try {
      const found = await fetchExamById(cleaned);
      if (!found) {
        setJoinError(`Không tìm thấy đề thi có mã ID "${cleaned}".`);
        return;
      }
      if (user?.role === 'student') {
        await recordStudentExamAccess(found.id, user.id);
      }
      navigate(`/exam/${found.id}`);
    } finally {
      setJoiningExam(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-800">
      {/* Header / Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-100/90 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-10">
            <Link to="/">
              <AzotaLogo />
            </Link>
            <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex">
              <Link to={dashboardPath} className="transition hover:text-azota-600">
                {user?.role === 'admin'
                  ? 'Quản trị hệ thống'
                  : user?.role === 'student'
                    ? 'Cổng Học sinh'
                    : 'Cổng Giáo viên'}
              </Link>
              <Link to="/exam/result" className="transition hover:text-azota-600">
                Kết quả thi
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-3">
            <ThemeToggle />
            {user ? (
              <>
                <Link
                  to={dashboardPath}
                  className="hidden items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 sm:inline-flex"
                >
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold text-white ${
                      user.role === 'admin'
                        ? 'bg-amber-600'
                        : user.role === 'teacher'
                          ? 'bg-azota-600'
                          : 'bg-emerald-600'
                    }`}
                  >
                    {user.fullName.slice(0, 2).toUpperCase()}
                  </span>
                  <span>
                    {user.fullName} ({user.role === 'admin' ? 'Admin' : user.role === 'teacher' ? 'GV' : 'HS'})
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  title="Đăng xuất"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-100"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Đăng xuất</span>
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-lg px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  Đăng nhập
                </Link>
                <Link
                  to="/register"
                  className="hidden rounded-lg border border-azota-200 bg-azota-50 px-4 py-2 text-sm font-semibold text-azota-700 transition hover:bg-azota-100 sm:inline-flex"
                >
                  Đăng ký
                </Link>
              </>
            )}
            <Link
              to={dashboardPath}
              className="inline-flex items-center gap-1 rounded-lg bg-azota-600 px-3 py-2 text-xs font-semibold text-white shadow-sm shadow-azota-600/20 transition hover:-translate-y-0.5 hover:bg-azota-700 sm:gap-1.5 sm:px-4 sm:text-sm"
            >
              <span>Bắt đầu</span>
              <span className="hidden sm:inline">ngay</span>
              <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section (Only section in Home, with lively animated background) */}
      <main className="relative flex flex-1 items-center overflow-hidden bg-gradient-to-br from-[#f5f9ff] via-white to-[#eef5ff] py-16 dark:from-[#0b1120] dark:via-[#0f172a] dark:to-[#0b1529] lg:py-20">
        {/* Animated Background Layer */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          {/* Drifting subtle dot grid */}
          <div
            className="animate-grid-bg absolute inset-0 opacity-70 dark:opacity-35"
            style={{
              maskImage: 'radial-gradient(ellipse 80% 75% at 50% 45%, black 45%, transparent 100%)',
              WebkitMaskImage:
                'radial-gradient(ellipse 80% 75% at 50% 45%, black 45%, transparent 100%)',
            }}
          />

          {/* Soft animated gradient aurora blobs */}
          <div className="animate-blob absolute -left-24 -top-24 h-96 w-96 rounded-full bg-blue-300/25 blur-3xl dark:bg-blue-600/15" />
          <div className="animate-blob-delay-2 absolute -right-24 top-1/4 h-[26rem] w-[26rem] rounded-full bg-sky-300/25 blur-3xl dark:bg-sky-600/15" />
          <div className="animate-blob-delay-4 absolute -bottom-28 left-1/3 h-80 w-80 rounded-full bg-indigo-300/20 blur-3xl dark:bg-indigo-600/15" />

          {/* Floating EdTech / Exam Symbols */}
          {FLOATING_SYMBOLS.map((sym, i) => (
            <div
              key={i}
              style={{ top: sym.top, left: sym.left, animationDelay: sym.delay }}
              className={`absolute hidden select-none items-center justify-center rounded-2xl border border-azota-200/40 bg-white/55 px-3.5 py-2 text-lg font-extrabold text-azota-500/35 shadow-sm backdrop-blur-xs dark:border-slate-700/60 dark:bg-slate-800/60 dark:text-sky-400/45 md:flex ${sym.reverse ? 'animate-float-reverse' : 'animate-float-slow'
                }`}
            >
              {sym.text}
            </div>
          ))}
        </div>

        {/* Hero Foreground Grid */}
        <div className="relative z-10 mx-auto grid w-full max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8">
          {/* Left Column */}
          <div className="min-w-0 lg:col-span-6">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-azota-200/90 bg-white/90 px-4 py-1.5 text-xs font-semibold text-azota-700 shadow-sm backdrop-blur">
              <Sparkles className="h-3.5 w-3.5 animate-pulse text-azota-600" />
              Nền tảng EdTech số 1 cho Giáo viên &amp; Học sinh Việt Nam
            </div>

            <h1 className="text-4xl font-extrabold leading-[1.14] tracking-tight text-slate-900 sm:text-5xl">
              Tạo đề thi, giao bài tập và{' '}
              <span className="bg-gradient-to-r from-azota-700 via-azota-600 to-sky-500 bg-clip-text text-transparent">
                chấm điểm thông minh
              </span>{' '}
              chỉ trong 1 phút
            </h1>

            <p className="mt-5 text-base leading-relaxed text-slate-600 sm:text-lg">
              Vexa hỗ trợ số hóa đề thi Word/PDF thành bài thi trắc nghiệm trực tuyến chuẩn cấu
              trúc THPT mới, đi kèm phiếu tô đáp án, đồng hồ đếm ngược và thống kê phổ điểm tự động.
            </p>

            <div className="mt-8 space-y-3.5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <Link
                  to={dashboardPath}
                  className="group inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-azota-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-azota-600/25 transition duration-200 hover:-translate-y-0.5 hover:bg-azota-700 hover:shadow-xl hover:shadow-azota-600/30"
                >
                  <LayoutDashboard className="h-4 w-4 transition-transform group-hover:scale-110" />
                  Mở trang Dashboard
                </Link>

                <form
                  onSubmit={handleJoinExamById}
                  className="flex min-w-0 flex-1 flex-col gap-2 rounded-xl border border-slate-200/90 bg-white/95 p-2 shadow-sm backdrop-blur transition focus-within:border-azota-400 focus-within:ring-2 focus-within:ring-azota-500/15 sm:flex-row sm:items-center sm:gap-1.5 sm:p-1.5"
                >
                  <div className="relative min-w-0 flex-1">
                    <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={joinExamId}
                      onChange={(e) => {
                        setJoinExamId(e.target.value);
                        if (joinError) setJoinError(null);
                      }}
                      placeholder="Nhập ID phòng thi (xxxx-xxxx)"
                      className="w-full min-w-0 bg-transparent py-2 pl-9 pr-2 font-mono text-base font-bold text-slate-800 outline-none placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 sm:text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={joiningExam}
                    className="inline-flex w-full shrink-0 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-azota-600 disabled:opacity-60 sm:w-auto sm:py-2"
                  >
                    {joiningExam ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Play className="h-3.5 w-3.5 fill-white" />
                    )}
                    {joiningExam ? 'Đang tìm...' : 'Vào phòng thi'}
                  </button>
                </form>
              </div>

              {joinError && (
                <p className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-600">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  {joinError}
                </p>
              )}
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-6 text-sm text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                Trắc nghiệm ABCD, Đúng/Sai, Trả lời ngắn
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                Chế độ Đề PDF + Phiếu tô
              </span>
            </div>
          </div>

          {/* Right Column: lg:col-span-6 with Continuous Auto-Looping Guided Animation */}
          <div className="relative min-w-0 lg:col-span-6">
            {/* Animated Instructional Banner with Step Progress Bar */}
            <div className="relative mb-3 overflow-hidden rounded-xl border border-azota-200/80 bg-white/90 px-3.5 py-2.5 shadow-sm backdrop-blur">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="relative flex h-2.5 w-2.5 shrink-0">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-azota-500 opacity-75" />
                    <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-azota-600" />
                  </span>
                  <p
                    key={`${stepIdx}-${cycleKey}`}
                    className="animate-card-fade truncate text-xs font-semibold text-azota-800"
                  >
                    {currentStep.hint}
                  </p>
                </div>
                <span className="shrink-0 rounded-md bg-azota-50 px-2 py-0.5 text-[10px] font-bold text-azota-600">
                  {stepIdx + 1}/{GUIDE_STEPS.length}
                </span>
              </div>
              {/* Smooth continuous step progress bar */}
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-azota-100">
                <div
                  key={`bar-${stepIdx}-${cycleKey}`}
                  className="animate-step-progress h-full w-full bg-gradient-to-r from-azota-500 to-sky-400"
                />
              </div>
            </div>

            {/* Interactive Exam Preview Card */}
            <div
              ref={cardRef}
              className="relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 p-3.5 shadow-2xl shadow-azota-900/10 backdrop-blur sm:p-5"
            >
              {/* Soft outer glow accent */}
              <div
                className="pointer-events-none absolute -inset-1 -z-10 rounded-3xl bg-gradient-to-tr from-azota-500/15 via-sky-400/10 to-indigo-500/15 blur-xl"
                aria-hidden="true"
              />

              {/* Browser Window Top Bar */}
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-rose-400" />
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-amber-400" />
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-400" />
                  <span className="ml-1 truncate text-[11px] font-semibold text-slate-600 sm:ml-2 sm:text-xs">
                    vexa.edu.vn/de-thi/thpt-toan-2026
                  </span>
                </div>
                <div className="inline-flex shrink-0 items-center gap-1 rounded-full bg-azota-50 px-2.5 py-1 text-[11px] font-bold text-azota-700 ring-1 ring-azota-200/70 sm:gap-1.5 sm:px-3 sm:text-xs">
                  <Clock className="h-3.5 w-3.5 animate-pulse" />
                  <span className="font-mono">
                    {minutes}:{seconds}
                  </span>
                </div>
              </div>

              {/* Exam Content + Question Palette */}
              <div className="mt-4 grid grid-cols-12 gap-4">
                {/* Question Box */}
                <div
                  key={currentQ.number}
                  className="animate-card-fade col-span-12 space-y-3 rounded-xl bg-slate-50/90 p-4 sm:col-span-8"
                >
                  <div className="flex items-center justify-between">
                    <span className="rounded-md bg-azota-600 px-2.5 py-0.5 text-xs font-bold text-white shadow-xs">
                      Câu {currentQ.number}
                    </span>
                    <span className="text-[11px] font-medium text-slate-400">{currentQ.meta}</span>
                  </div>

                  <p className="min-h-[42px] text-xs font-medium leading-relaxed text-slate-700">
                    {currentQ.text}
                  </p>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    {currentQ.options.map((opt) => {
                      const active = selectedOption === opt.k;
                      return (
                        <div
                          key={opt.k}
                          ref={(el) => {
                            if (opt.k === 'B') targetRefs.current['opt-B'] = el;
                            if (opt.k === 'A') targetRefs.current['opt-A'] = el;
                          }}
                          className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-all duration-300 ${active
                            ? 'scale-[1.02] border-azota-600 bg-azota-50 text-azota-700 shadow-sm ring-2 ring-azota-500/20'
                            : 'border-slate-200 bg-white text-slate-600'
                            }`}
                        >
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] transition-colors duration-300 ${active ? 'bg-azota-600 text-white' : 'bg-slate-100 text-slate-600'
                              }`}
                          >
                            {opt.k}
                          </span>
                          <span className="truncate">{opt.t}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Palette Box */}
                <div className="col-span-12 flex flex-col justify-between rounded-xl border border-slate-100 bg-white p-3 sm:col-span-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Phiếu câu hỏi
                    </p>
                    <div className="mt-2.5 grid grid-cols-4 gap-1.5">
                      {Array.from({ length: 16 }, (_, idx) => {
                        const n = idx + 1;
                        const done = doneNumbers.includes(n);
                        const flagged = flaggedNumber === n;
                        const isFocused = currentStep.activePaletteNumber === n;
                        return (
                          <div
                            key={n}
                            ref={(el) => {
                              if (n === 6) targetRefs.current['palette-6'] = el;
                            }}
                            className={`flex h-6 items-center justify-center rounded text-[10px] font-bold transition-all duration-300 ${done
                              ? 'bg-azota-600 text-white'
                              : flagged
                                ? 'border border-amber-400 bg-amber-50 text-amber-700'
                                : 'border border-slate-200 text-slate-500'
                              } ${isFocused ? 'scale-110 ring-2 ring-azota-400 ring-offset-1' : ''}`}
                          >
                            {n}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <Link
                    to="/exam"
                    ref={(el) => {
                      targetRefs.current['submit-btn'] = el;
                    }}
                    className={`mt-3 block w-full rounded-lg bg-azota-600 py-2 text-center text-xs font-bold text-white transition-all duration-300 hover:bg-azota-700 ${highlightSubmit
                      ? 'scale-[1.03] shadow-md shadow-azota-600/30 ring-4 ring-azota-500/30'
                      : ''
                      }`}
                  >
                    Nộp bài
                  </Link>
                </div>
              </div>

              {/* Precision-Tracked Guided Cursor + Click Ripple Overlay */}
              {cursorCoords && (
                <div
                  className="pointer-events-none absolute z-30 transition-all duration-700 ease-in-out"
                  style={{
                    left: `${cursorCoords.x}px`,
                    top: `${cursorCoords.y}px`,
                  }}
                >
                  {/* Click Ripple exactly at the cursor tip when clicked */}
                  {clicked && (
                    <span
                      key={`ripple-${stepIdx}-${cycleKey}`}
                      className="animate-click-ripple absolute left-0.5 top-0.5 h-7 w-7 rounded-full border-2 border-azota-500 bg-azota-400/25"
                    />
                  )}
                  <MousePointer2
                    className={`h-5 w-5 -rotate-6 fill-slate-900 text-white drop-shadow-md transition-transform duration-150 ${pressing ? 'scale-75' : 'scale-100'
                      }`}
                  />
                </div>
              )}

              {/* Celebratory Result Toast on Step 4 */}
              {showToast && (
                <div className="animate-card-fade pointer-events-none absolute -bottom-4 right-5 z-30 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800 shadow-lg">
                  <Trophy className="h-4 w-4 text-amber-500" />
                  Đã nộp bài • Điểm tự động: 9.5/10
                </div>
              )}

              {/* Guided Step Controls Footer */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {GUIDE_STEPS.map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setStepIdx(idx);
                        setCycleKey((k) => k + 1);
                      }}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${idx === stepIdx
                        ? 'bg-azota-600 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-azota-50 hover:text-azota-700'
                        }`}
                    >
                      {idx + 1}. {s.label}
                    </button>
                  ))}
                </div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-azota-600">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-azota-600" />
                  Tự động lặp
                </span>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-100 bg-white py-6">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 text-sm text-slate-500 sm:flex-row sm:px-6 lg:px-8">
          <AzotaLogo size="sm" />
          <div className="flex flex-col items-center gap-1 text-center sm:items-end sm:text-right">
            <p className="font-semibold text-slate-700">{SITE_CONFIG.authorName}</p>
            <a
              href={`mailto:${SITE_CONFIG.contactEmail}`}
              className="inline-flex items-center gap-1.5 text-xs text-slate-500 transition hover:text-azota-600"
            >
              <Mail className="h-3.5 w-3.5" />
              <span>Email: {SITE_CONFIG.contactEmail}</span>
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};
