import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  BarChart3,
  CheckCircle2,
  Clock,
  Eye,
  Filter,
  Loader2,
  Target,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatDurationClock } from '../utils/examGrading';
import {
  ExamSubmissionRecord,
  fetchRecentSubmissions,
  formatScore,
} from '../utils/examStorage';

export const ScoreStatsView: React.FC = () => {
  const { user } = useAuth();
  const [submissions, setSubmissions] = useState<ExamSubmissionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedExamId, setSelectedExamId] = useState<string>('all');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchRecentSubmissions(undefined, { mine: true, userId: user?.id })
      .then((list) => {
        if (!cancelled) setSubmissions(list);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  // Unique exams taken by this user for filter dropdown
  const examOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of submissions) {
      if (!map.has(s.examId)) map.set(s.examId, s.examTitle || s.examId);
    }
    return Array.from(map.entries()).map(([id, title]) => ({ id, title }));
  }, [submissions]);

  const filtered = useMemo(() => {
    if (selectedExamId === 'all') return submissions;
    return submissions.filter((s) => s.examId === selectedExamId);
  }, [submissions, selectedExamId]);

  const kpis = useMemo(() => {
    if (filtered.length === 0) {
      return { count: 0, avgScore: 0, bestScore: 0, avgAccuracy: 0 };
    }
    const sumScore = filtered.reduce((acc, s) => acc + Number(s.score || 0), 0);
    const bestScore = Math.max(...filtered.map((s) => Number(s.score || 0)));
    const totalCorrect = filtered.reduce((acc, s) => acc + Number(s.correctCount || 0), 0);
    const totalQ = filtered.reduce((acc, s) => acc + Math.max(1, Number(s.totalQuestions || 0)), 0);
    return {
      count: filtered.length,
      avgScore: sumScore / filtered.length,
      bestScore,
      avgAccuracy: Math.round((totalCorrect / Math.max(1, totalQ)) * 100),
    };
  }, [filtered]);

  // Chronological points for trend chart (up to 12 most recent)
  const chartPoints = useMemo(() => {
    return [...filtered].slice(0, 12).reverse();
  }, [filtered]);

  // Distribution bands
  const bands = useMemo(() => {
    const counts = { excellent: 0, good: 0, average: 0, weak: 0 };
    for (const s of filtered) {
      const sc = Number(s.score || 0);
      if (sc >= 8) counts.excellent += 1;
      else if (sc >= 6.5) counts.good += 1;
      else if (sc >= 5) counts.average += 1;
      else counts.weak += 1;
    }
    const total = Math.max(1, filtered.length);
    return [
      {
        label: 'Giỏi (8.0 – 10)',
        count: counts.excellent,
        pct: Math.round((counts.excellent / total) * 100),
        bar: 'from-emerald-500 to-teal-400',
        text: 'text-emerald-700',
      },
      {
        label: 'Khá (6.5 – 7.9)',
        count: counts.good,
        pct: Math.round((counts.good / total) * 100),
        bar: 'from-azota-600 to-sky-400',
        text: 'text-azota-700',
      },
      {
        label: 'Trung bình (5.0 – 6.4)',
        count: counts.average,
        pct: Math.round((counts.average / total) * 100),
        bar: 'from-amber-500 to-yellow-400',
        text: 'text-amber-700',
      },
      {
        label: 'Cần cố gắng (< 5.0)',
        count: counts.weak,
        pct: Math.round((counts.weak / total) * 100),
        bar: 'from-rose-500 to-orange-400',
        text: 'text-rose-700',
      },
    ];
  }, [filtered]);

  // SVG Line Chart geometry
  const svgW = 380;
  const svgH = 190;
  const padL = 32;
  const padR = 16;
  const padT = 18;
  const padB = 28;
  const innerW = svgW - padL - padR;
  const innerH = svgH - padT - padB;

  const coords = chartPoints.map((sub, i) => {
    const x =
      chartPoints.length === 1
        ? padL + innerW / 2
        : padL + (i / (chartPoints.length - 1)) * innerW;
    const clampedScore = Math.max(0, Math.min(10, Number(sub.score || 0)));
    const y = padT + innerH - (clampedScore / 10) * innerH;
    return { x, y, sub };
  });

  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
  const areaPath =
    coords.length > 0
      ? `${linePath} L ${coords[coords.length - 1].x} ${padT + innerH} L ${coords[0].x} ${padT + innerH} Z`
      : '';

  return (
    <div className="space-y-6 pb-8">
      {/* Header + Filter */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Thống kê điểm cá nhân</h1>
          <p className="mt-1 text-sm text-slate-500">
            Theo dõi lịch sử làm bài và xu hướng điểm số của riêng tài khoản{' '}
            <strong className="text-slate-700">{user?.fullName || user?.username}</strong>.
          </p>
        </div>

        {examOptions.length > 1 && (
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-slate-400" />
            <select
              value={selectedExamId}
              onChange={(e) => setSelectedExamId(e.target.value)}
              className="max-w-[240px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 outline-none focus:border-azota-500"
            >
              <option value="all">Tất cả bài kiểm tra ({submissions.length})</option>
              {examOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.title} ({opt.id})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Tổng lượt thi</span>
            <BarChart3 className="h-4 w-4 text-azota-600" />
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">{kpis.count}</p>
          <p className="mt-0.5 text-[11px] text-slate-400">{examOptions.length} đề khác nhau</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Điểm trung bình</span>
            <TrendingUp className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-2 text-2xl font-black text-azota-600">
            {kpis.count > 0 ? formatScore(kpis.avgScore) : '—'}
            <span className="text-xs font-bold text-slate-400">/10</span>
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">Thang điểm 10</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Điểm cao nhất</span>
            <Award className="h-4 w-4 text-amber-500" />
          </div>
          <p className="mt-2 text-2xl font-black text-emerald-600">
            {kpis.count > 0 ? formatScore(kpis.bestScore) : '—'}
            <span className="text-xs font-bold text-slate-400">/10</span>
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">Kỷ lục cá nhân</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Độ chính xác TB</span>
            <Target className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">
            {kpis.count > 0 ? `${kpis.avgAccuracy}%` : '—'}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">Câu đúng trọn vẹn</p>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-14 text-sm font-medium text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin text-azota-600" />
          Đang tải lịch sử điểm thi của bạn...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center shadow-sm">
          <BarChart3 className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm font-bold text-slate-800">Chưa có dữ liệu lịch sử thi</p>
          <p className="mt-1 text-xs text-slate-500">
            Hoàn thành một bài kiểm tra bất kỳ để xem biểu đồ xu hướng điểm và thống kê chi tiết tại đây.
          </p>
        </div>
      ) : (
        /* Side-by-Side: Left = Exam History Table, Right = Visual Charts */
        <div className="grid items-start gap-6 lg:grid-cols-12">
          {/* Left: Personal Exam History */}
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:col-span-7">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">
                Lịch sử thi các bài kiểm tra
              </h2>
              <span className="rounded-full bg-azota-50 px-2.5 py-0.5 text-xs font-bold text-azota-700">
                {filtered.length} lượt nộp
              </span>
            </div>

            <div className="max-h-[460px] divide-y divide-slate-100 overflow-y-auto">
              {filtered.map((sub) => {
                const scoreCls =
                  sub.score >= 8
                    ? 'bg-emerald-50 text-emerald-700 ring-emerald-200/70'
                    : sub.score >= 5
                      ? 'bg-blue-50 text-azota-700 ring-blue-200/70'
                      : 'bg-rose-50 text-rose-700 ring-rose-200/70';

                return (
                  <div
                    key={sub.id}
                    className="flex flex-col justify-between gap-3 px-5 py-3.5 transition hover:bg-slate-50/70 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-bold text-slate-900" title={sub.examTitle}>
                          {sub.examTitle}
                        </p>
                        <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600">
                          {sub.examId}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                          {sub.correctCount}/{sub.totalQuestions} đúng
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Clock className="h-3 w-3 text-slate-400" />
                          {formatDurationClock(sub.durationSeconds)}
                        </span>
                        <span>{new Date(sub.submittedAt).toLocaleString('vi-VN')}</span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2.5">
                      <span
                        className={`rounded-xl px-3 py-1 text-sm font-black ring-1 ${scoreCls}`}
                      >
                        {formatScore(sub.score)}
                        <span className="text-[10px] font-semibold opacity-70">/{sub.maxScore}</span>
                      </span>
                      <Link
                        to={`/exam/result/${sub.id}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 transition hover:border-azota-300 hover:bg-azota-50 hover:text-azota-700"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Xem lại
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Right: Visual Score Charts */}
          <div className="space-y-5 lg:col-span-5">
            {/* Chart 1: Interactive Score Trend Line/Area Chart */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-800">Biểu đồ xu hướng điểm</h2>
                  <p className="text-[11px] text-slate-400">
                    {chartPoints.length} lượt thi gần nhất (theo thời gian)
                  </p>
                </div>
                <span className="rounded-lg bg-azota-50 px-2 py-1 text-[10px] font-bold text-azota-700">
                  Thang 10
                </span>
              </div>

              <div className="relative mt-4">
                <svg
                  viewBox={`0 0 ${svgW} ${svgH}`}
                  className="h-auto w-full overflow-visible"
                  role="img"
                  aria-label="Biểu đồ xu hướng điểm số"
                >
                  <defs>
                    <linearGradient id="scoreAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#1e40af" stopOpacity="0.28" />
                      <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>

                  {/* Y-axis grid lines (0, 2.5, 5, 7.5, 10) */}
                  {[0, 2.5, 5, 7.5, 10].map((tick) => {
                    const y = padT + innerH - (tick / 10) * innerH;
                    return (
                      <g key={tick}>
                        <line
                          x1={padL}
                          y1={y}
                          x2={svgW - padR}
                          y2={y}
                          stroke={tick === 5 ? '#f59e0b' : '#e2e8f0'}
                          strokeDasharray={tick === 5 ? '4 3' : tick === 0 ? undefined : '2 3'}
                          strokeWidth={tick === 5 ? 1.2 : 1}
                        />
                        <text
                          x={padL - 6}
                          y={y + 3.5}
                          textAnchor="end"
                          className="fill-slate-400 text-[9px] font-semibold"
                        >
                          {tick}
                        </text>
                      </g>
                    );
                  })}

                  {/* Gradient Area under line */}
                  {coords.length > 1 && <path d={areaPath} fill="url(#scoreAreaGrad)" />}

                  {/* Trend Line */}
                  {coords.length > 1 && (
                    <path
                      d={linePath}
                      fill="none"
                      stroke="#2563eb"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}

                  {/* Data points + X labels */}
                  {coords.map((pt, idx) => {
                    const isHover = hoveredIdx === idx;
                    const dotColor =
                      pt.sub.score >= 8
                        ? '#10b981'
                        : pt.sub.score >= 5
                          ? '#2563eb'
                          : '#f43f5e';
                    return (
                      <g
                        key={pt.sub.id}
                        onMouseEnter={() => setHoveredIdx(idx)}
                        onMouseLeave={() => setHoveredIdx(null)}
                        className="cursor-pointer"
                      >
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={isHover ? 6.5 : 4.5}
                          fill="#ffffff"
                          stroke={dotColor}
                          strokeWidth={isHover ? 3 : 2.2}
                        />
                        <text
                          x={pt.x}
                          y={svgH - 8}
                          textAnchor="middle"
                          className="fill-slate-400 text-[9px] font-semibold"
                        >
                          #{idx + 1}
                        </text>
                      </g>
                    );
                  })}
                </svg>

                {/* Active Hover Detail Pill */}
                <div className="mt-2 min-h-[38px] rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                  {hoveredIdx !== null && coords[hoveredIdx] ? (
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-bold text-slate-800">
                        Lần #{hoveredIdx + 1}: {coords[hoveredIdx].sub.examTitle}
                      </span>
                      <span className="shrink-0 font-extrabold text-azota-700">
                        {formatScore(coords[hoveredIdx].sub.score)} / {coords[hoveredIdx].sub.maxScore}
                      </span>
                    </div>
                  ) : (
                    <span className="text-slate-400">
                      Di chuột lên từng điểm tròn trên biểu đồ để xem chi tiết bài thi.
                    </span>
                  )}
                </div>
              </div>
            </section>

            {/* Chart 2: Score Band Distribution */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-bold text-slate-800">Phân bố mức điểm</h2>
              <div className="mt-4 space-y-3">
                {bands.map((b) => (
                  <div key={b.label}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-600">{b.label}</span>
                      <span className={`font-extrabold ${b.text}`}>
                        {b.count} bài ({b.pct}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        style={{ width: `${b.pct}%` }}
                        className={`h-full rounded-full bg-gradient-to-r transition-all duration-500 ${b.bar}`}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
};
