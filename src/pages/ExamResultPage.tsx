import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  Award,
  CheckCircle2,
  Clock,
  Eye,
  HelpCircle,
  Home,
  Loader2,
  RotateCcw,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import { AzotaLogo } from '../components/AzotaLogo';
import { CelebrationConfetti } from '../components/CelebrationConfetti';
import { ExamLeaderboard } from '../components/ExamLeaderboard';
import { ParsedImageAsset, RichMathText } from '../components/RichMathText';
import { ThemeToggle } from '../components/ThemeToggle';
import { useAuth } from '../context/AuthContext';
import { QuestionReviewItem, ReviewStatus, formatDurationClock } from '../utils/examGrading';
import {
  ExamLeaderboardResponse,
  ExamSubmissionRecord,
  fetchExamById,
  fetchExamLeaderboard,
  fetchRecentSubmissions,
  fetchSubmissionById,
  formatScore,
} from '../utils/examStorage';

const PART_BADGE: Record<1 | 2 | 3, { label: string; cls: string }> = {
  1: { label: 'Phần I • Trắc nghiệm', cls: 'bg-blue-50 text-blue-700' },
  2: { label: 'Phần II • Đúng / Sai', cls: 'bg-purple-50 text-purple-700' },
  3: { label: 'Phần III • Trả lời ngắn', cls: 'bg-emerald-50 text-emerald-700' },
};

export const ExamResultPage: React.FC = () => {
  const { submissionId } = useParams<{ submissionId?: string }>();
  const location = useLocation();
  const { user } = useAuth();

  const routeState = (location.state as {
    submission?: ExamSubmissionRecord;
    images?: Record<string, ParsedImageAsset>;
    celebrate?: boolean;
  } | null) || null;

  const [submission, setSubmission] = useState<ExamSubmissionRecord | null>(routeState?.submission || null);
  const [images, setImages] = useState<Record<string, ParsedImageAsset>>(routeState?.images || {});
  const [loading, setLoading] = useState(!routeState?.submission);
  const [showReview, setShowReview] = useState(true);
  const [reviewFilter, setReviewFilter] = useState<'all' | ReviewStatus>('all');
  const [celebrate, setCelebrate] = useState(Boolean(routeState?.celebrate));
  const [leaderboardData, setLeaderboardData] = useState<ExamLeaderboardResponse>({
    leaderboard: [],
    totalParticipants: 0,
    totalSubmissions: 0,
  });
  const [loadingLeaderboard, setLoadingLeaderboard] = useState(false);
  const scoreSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (routeState?.submission) {
        setSubmission(routeState.submission);
        if (routeState.images) setImages(routeState.images);
        setLoading(false);
        return;
      }

      setLoading(true);
      let loaded: ExamSubmissionRecord | null = null;
      if (submissionId) {
        loaded = await fetchSubmissionById(submissionId);
      } else {
        const recent = await fetchRecentSubmissions();
        if (recent.length > 0) {
          loaded = await fetchSubmissionById(recent[0].id);
        }
      }
      if (cancelled) return;
      setSubmission(loaded);
      if (loaded?.examId) {
        const exam = await fetchExamById(loaded.examId);
        if (!cancelled && exam?.images) {
          setImages(exam.images);
        }
      }
      setLoading(false);
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [submissionId, routeState]);

  useEffect(() => {
    if (!celebrate) return;
    const t = window.setTimeout(() => setCelebrate(false), 4000);
    return () => window.clearTimeout(t);
  }, [celebrate]);

  // Tự động cuộn lên phần hiện điểm khi hoàn thành bài thi / mở trang kết quả
  useEffect(() => {
    if (loading || !submission) return;
    const rafId = window.requestAnimationFrame(() => {
      if (scoreSectionRef.current) {
        scoreSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [loading, submission?.id]);

  // Tải bảng xếp hạng điểm cao nhất của từng thí sinh cho bài thi này
  useEffect(() => {
    if (!submission?.examId) return;
    let cancelled = false;
    setLoadingLeaderboard(true);
    fetchExamLeaderboard(submission.examId)
      .then((data) => {
        if (!cancelled) setLeaderboardData(data);
      })
      .finally(() => {
        if (!cancelled) setLoadingLeaderboard(false);
      });
    return () => {
      cancelled = true;
    };
  }, [submission?.examId, submission?.id]);

  const homePath =
    user?.role === 'admin'
      ? '/admin'
      : user?.role === 'teacher'
        ? '/dashboard'
        : user?.role === 'student'
          ? '/student'
          : '/';

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f3f6fa] text-slate-600">
        <div className="flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-bold shadow-sm">
          <Loader2 className="h-4 w-4 animate-spin text-azota-600" />
          Đang tải kết quả bài thi...
        </div>
      </div>
    );
  }

  if (!submission) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#f3f6fa] px-4 text-center">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <Award className="mx-auto h-10 w-10 text-azota-500" />
          <h1 className="mt-3 text-lg font-extrabold text-slate-900">Chưa có kết quả bài thi</h1>
          <p className="mt-1.5 text-sm text-slate-500">
            Hãy làm một bài thi và bấm nộp bài để xem điểm số thực tế cùng bảng chấm chi tiết.
          </p>
          <div className="mt-5 flex justify-center gap-2.5">
            <Link
              to={homePath}
              className="inline-flex items-center gap-1.5 rounded-xl bg-azota-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-azota-700"
            >
              <Home className="h-4 w-4" />
              Về trang chủ
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const reviewItems: QuestionReviewItem[] = Array.isArray(submission.review) ? submission.review : [];
  const filteredReview =
    reviewFilter === 'all' ? reviewItems : reviewItems.filter((item) => item.status === reviewFilter);

  const scoreTone =
    submission.score >= 8
      ? 'text-emerald-600'
      : submission.score >= 5
        ? 'text-azota-600'
        : 'text-rose-600';

  const scoreComment =
    submission.score >= 8.5
      ? 'Xuất sắc! Phong độ tuyệt vời!'
      : submission.score >= 6.5
        ? 'Làm bài tốt! Cố gắng đạt điểm tuyệt đối nhé!'
        : 'Đã hoàn thành bài thi! Hãy xem lại các câu sai bên dưới.';

  return (
    <div className="min-h-screen bg-[#f3f6fa] text-slate-800">
      <CelebrationConfetti active={celebrate} />

      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link to="/">
            <AzotaLogo size="sm" />
          </Link>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <span className="hidden rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs font-bold text-slate-600 sm:inline-block">
              ID: {submission.examId}
            </span>
            <Link
              to={homePath}
              className="inline-flex items-center gap-1.5 rounded-xl bg-azota-600 px-4 py-2 text-xs font-bold text-white shadow-sm shadow-azota-600/20 transition hover:-translate-y-0.5 hover:bg-azota-700 sm:text-sm"
            >
              <Home className="h-4 w-4" />
              Trang chủ
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        {/* Hero Celebration Score Card */}
        <div
          ref={scoreSectionRef}
          id="score-section"
          className="scroll-mt-20 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
        >
          <div className="bg-gradient-to-r from-azota-700 via-azota-600 to-blue-500 px-6 py-8 text-center text-white">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white/15 ring-4 ring-white/10">
              <Award className="h-8 w-8 text-amber-300" />
            </div>
            <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-blue-50">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              {scoreComment}
            </div>
            <h1 className="mt-2 text-2xl font-extrabold sm:text-3xl">Chúc mừng bạn đã hoàn thành bài thi!</h1>
            <p className="mt-1 text-sm text-blue-100">{submission.examTitle}</p>
            <p className="mt-1 text-xs text-blue-100/90">
              Thí sinh: <strong>{submission.studentName}</strong>
              {submission.studentClass ? ` • Lớp ${submission.studentClass}` : ''} • Mã đề ID:{' '}
              <span className="font-mono font-bold">{submission.examId}</span>
            </p>

            {/* Real Calculated Score Card */}
            <div className="mx-auto mt-6 inline-flex flex-col items-center justify-center rounded-2xl bg-white px-10 py-4 text-slate-900 shadow-lg">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Điểm số chính thức
              </span>
              <span className={`mt-1 text-5xl font-extrabold ${scoreTone}`}>{formatScore(submission.score)}</span>
              <span className="mt-0.5 text-xs font-semibold text-slate-500">
                Thang điểm {submission.maxScore} • Kết quả đã được ghi nhận
              </span>
            </div>
          </div>

          <div className="p-6 sm:p-8">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-4 text-center">
                <CheckCircle2 className="mx-auto h-5 w-5 text-emerald-600" />
                <p className="mt-2 text-2xl font-extrabold text-emerald-700">{submission.correctCount}</p>
                <p className="text-xs font-medium text-emerald-700/80">Câu đúng trọn vẹn</p>
              </div>
              <div className="rounded-xl border border-rose-100 bg-rose-50/70 p-4 text-center">
                <XCircle className="mx-auto h-5 w-5 text-rose-600" />
                <p className="mt-2 text-2xl font-extrabold text-rose-700">{submission.wrongCount}</p>
                <p className="text-xs font-medium text-rose-700/80">Câu sai / Đúng 1 phần</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center">
                <HelpCircle className="mx-auto h-5 w-5 text-slate-500" />
                <p className="mt-2 text-2xl font-extrabold text-slate-700">{submission.unansweredCount}</p>
                <p className="text-xs font-medium text-slate-500">Chưa làm</p>
              </div>
              <div className="rounded-xl border border-azota-100 bg-azota-50/70 p-4 text-center">
                <Clock className="mx-auto h-5 w-5 text-azota-600" />
                <p className="mt-2 font-mono text-2xl font-extrabold text-azota-700">
                  {formatDurationClock(submission.durationSeconds)}
                </p>
                <p className="text-xs font-medium text-azota-700/80">Thời gian làm thực tế</p>
              </div>
            </div>

            {/* Action Buttons: Xem lại đáp án, Bảng xếp hạng, Thi lại, Về trang chủ */}
            <div className="mt-7 grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap sm:items-center sm:justify-center sm:gap-3">
              <button
                type="button"
                onClick={() => {
                  setShowReview(true);
                  requestAnimationFrame(() => {
                    document.getElementById('answer-review-section')?.scrollIntoView({ behavior: 'smooth' });
                  });
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700 sm:gap-2 sm:px-5 sm:text-sm"
              >
                <Eye className="h-4 w-4 shrink-0" />
                Xem lại đáp án
              </button>

              <button
                type="button"
                onClick={() => {
                  document.getElementById('exam-leaderboard-section')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-amber-600 sm:gap-2 sm:px-5 sm:text-sm"
              >
                <Trophy className="h-4 w-4 shrink-0" />
                Bảng xếp hạng
              </button>

              <Link
                to={`/exam/${submission.examId}`}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-azota-600 px-3.5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-azota-700 sm:gap-2 sm:px-5 sm:text-sm"
              >
                <RotateCcw className="h-4 w-4 shrink-0" />
                Thi lại
              </Link>

              <Link
                to={homePath}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50 sm:gap-2 sm:px-5 sm:text-sm"
              >
                <Home className="h-4 w-4 shrink-0" />
                Về trang chủ
              </Link>
            </div>
          </div>
        </div>

        {/* Vibrant Exam Leaderboard (Highest Score per User) */}
        <ExamLeaderboard
          examId={submission.examId}
          entries={leaderboardData.leaderboard}
          totalParticipants={leaderboardData.totalParticipants}
          totalSubmissions={leaderboardData.totalSubmissions}
          loading={loadingLeaderboard}
          currentUserId={user?.id ?? submission.userId}
          currentSubmissionId={submission.id}
          currentStudentName={submission.studentName}
          currentStudentClass={submission.studentClass}
        />

        {/* Detailed Answer Review Section */}
        {showReview && reviewItems.length > 0 && (
          <section id="answer-review-section" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">Chi tiết đáp án Đúng / Sai</h2>
                <p className="text-xs text-slate-500">
                  Đối chiếu bài làm của bạn với đáp án chính thức theo từng phần
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5 text-xs">
                {(
                  [
                    { id: 'all', label: `Tất cả (${reviewItems.length})` },
                    {
                      id: 'correct',
                      label: `Đúng (${reviewItems.filter((r) => r.status === 'correct').length})`,
                    },
                    {
                      id: 'partial',
                      label: `Đúng 1 phần (${reviewItems.filter((r) => r.status === 'partial').length})`,
                    },
                    {
                      id: 'wrong',
                      label: `Sai (${reviewItems.filter((r) => r.status === 'wrong').length})`,
                    },
                    {
                      id: 'unanswered',
                      label: `Chưa làm (${reviewItems.filter((r) => r.status === 'unanswered').length})`,
                    },
                  ] as Array<{ id: 'all' | ReviewStatus; label: string }>
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setReviewFilter(tab.id)}
                    className={`rounded-lg px-2.5 py-1 font-bold transition ${
                      reviewFilter === tab.id
                        ? 'bg-azota-600 text-white'
                        : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredReview.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                Không có câu hỏi nào thuộc mục lọc này.
              </div>
            ) : (
              filteredReview.map((item) => {
                const badge = PART_BADGE[item.part];
                const borderTone =
                  item.status === 'correct'
                    ? 'border-emerald-200'
                    : item.status === 'partial'
                      ? 'border-amber-200'
                      : item.status === 'wrong'
                        ? 'border-rose-200'
                        : 'border-slate-200';

                return (
                  <article
                    key={item.questionId}
                    className={`rounded-2xl border bg-white p-5 shadow-sm ${borderTone}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex h-6 items-center rounded-lg bg-slate-800 px-2.5 text-xs font-extrabold text-white">
                          Câu {item.partIndex}
                        </span>
                        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            item.status === 'correct'
                              ? 'bg-emerald-50 text-emerald-700'
                              : item.status === 'partial'
                                ? 'bg-amber-50 text-amber-800'
                                : item.status === 'wrong'
                                  ? 'bg-rose-50 text-rose-700'
                                  : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {item.status === 'correct' && <CheckCircle2 className="h-3.5 w-3.5" />}
                          {item.status === 'wrong' && <XCircle className="h-3.5 w-3.5" />}
                          {item.status === 'unanswered' && <HelpCircle className="h-3.5 w-3.5" />}
                          {item.status === 'correct'
                            ? 'Đúng'
                            : item.status === 'partial'
                              ? `Đúng ${item.tfMatchedCount}/4 ý`
                              : item.status === 'wrong'
                                ? 'Sai'
                                : 'Chưa làm'}
                        </span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-extrabold text-slate-700">
                          +{formatScore(item.earnedScore)} / {formatScore(item.maxScore)} đ
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 text-sm leading-relaxed text-slate-800">
                      <RichMathText text={item.prompt} images={images} />
                    </div>

                    {/* MCQ Review */}
                    {item.type === 'mcq' && item.options && (
                      <div className="mt-3 grid gap-2 sm:grid-cols-2">
                        {item.options.map((opt) => {
                          const isCorrect = item.correctAnswer === opt.key;
                          const isStudent = item.studentAnswer === opt.key;
                          const cls = isCorrect
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-900 font-semibold'
                            : isStudent && !isCorrect
                              ? 'border-rose-400 bg-rose-50 text-rose-900 font-semibold'
                              : 'border-slate-200 bg-slate-50/50 text-slate-600';
                          return (
                            <div key={opt.key} className={`flex items-start gap-2.5 rounded-xl border p-3 text-sm ${cls}`}>
                              <span
                                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                                  isCorrect
                                    ? 'bg-emerald-600 text-white'
                                    : isStudent
                                      ? 'bg-rose-600 text-white'
                                      : 'border border-slate-300 bg-white text-slate-600'
                                }`}
                              >
                                {opt.key}
                              </span>
                              <span className="flex-1 pt-0.5">
                                <RichMathText text={opt.content} images={images} />
                              </span>
                              {isCorrect && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />}
                              {isStudent && !isCorrect && <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* True/False Review */}
                    {item.type === 'true_false' && item.statements && (
                      <div className="mt-3 space-y-2">
                        {item.statements.map((st) => {
                          const studentMap = (
                            item.studentAnswer && typeof item.studentAnswer === 'object' ? item.studentAnswer : {}
                          ) as Record<string, boolean>;
                          const correctMap = (
                            item.correctAnswer && typeof item.correctAnswer === 'object' ? item.correctAnswer : {}
                          ) as Record<string, boolean>;
                          const stuVal = studentMap[st.key];
                          const corVal = Boolean(correctMap[st.key]);
                          const isRight = stuVal !== undefined && stuVal === corVal;

                          return (
                            <div
                              key={st.key}
                              className={`flex flex-col justify-between gap-2 rounded-xl border p-3 text-sm sm:flex-row sm:items-center ${
                                isRight
                                  ? 'border-emerald-200 bg-emerald-50/40'
                                  : stuVal === undefined
                                    ? 'border-slate-200 bg-slate-50/50'
                                    : 'border-rose-200 bg-rose-50/40'
                              }`}
                            >
                              <div className="flex-1">
                                <span className="mr-1.5 font-bold text-purple-700">{st.key})</span>
                                <RichMathText text={st.content} images={images} />
                              </div>
                              <div className="flex shrink-0 items-center gap-2 text-xs">
                                <span
                                  className={`rounded-md px-2 py-0.5 font-bold ${
                                    stuVal === undefined
                                      ? 'bg-slate-200 text-slate-600'
                                      : isRight
                                        ? 'bg-emerald-600 text-white'
                                        : 'bg-rose-600 text-white'
                                  }`}
                                >
                                  Bạn chọn: {stuVal === undefined ? '—' : stuVal ? 'Đúng' : 'Sai'}
                                </span>
                                <span className="rounded-md bg-emerald-100 px-2 py-0.5 font-bold text-emerald-800">
                                  Đáp án: {corVal ? 'Đúng' : 'Sai'}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Short Answer Review */}
                    {item.type === 'short_answer' && (
                      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
                        <span
                          className={`rounded-lg px-3 py-1.5 font-bold ${
                            item.status === 'correct'
                              ? 'bg-emerald-50 text-emerald-800'
                              : item.status === 'wrong'
                                ? 'bg-rose-50 text-rose-800'
                                : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          Bài làm của bạn: {typeof item.studentAnswer === 'string' ? item.studentAnswer : '(Chưa nhập)'}
                        </span>
                        <span className="rounded-lg bg-emerald-100 px-3 py-1.5 font-bold text-emerald-800">
                          Đáp án đúng: {typeof item.correctAnswer === 'string' ? item.correctAnswer : '(Chưa có)'}
                        </span>
                      </div>
                    )}

                    {item.explanation && (
                      <div className="mt-3 rounded-xl border border-blue-100 bg-blue-50/50 p-3 text-xs leading-relaxed text-slate-700">
                        <span className="font-bold text-azota-700">Lời giải: </span>
                        <RichMathText text={item.explanation} images={images} />
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </section>
        )}
      </main>
    </div>
  );
};
