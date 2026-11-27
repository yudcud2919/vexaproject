import React from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Crown,
  Flame,
  Loader2,
  Medal,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { formatDurationClock } from '../utils/examGrading';
import { LeaderboardEntry, formatScore } from '../utils/examStorage';

interface ExamLeaderboardProps {
  examId: string;
  entries: LeaderboardEntry[];
  totalParticipants: number;
  totalSubmissions: number;
  loading?: boolean;
  currentUserId?: number | null;
  currentSubmissionId?: number | null;
  currentStudentName?: string;
  currentStudentClass?: string;
}

const AVATAR_GRADIENTS = [
  'from-blue-500 to-indigo-600',
  'from-emerald-500 to-teal-600',
  'from-violet-500 to-purple-600',
  'from-rose-500 to-pink-600',
  'from-amber-500 to-orange-600',
  'from-cyan-500 to-sky-600',
];

function getInitials(name: string): string {
  const parts = String(name || 'TS')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'TS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getAvatarGradient(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_GRADIENTS[hash % AVATAR_GRADIENTS.length];
}

export const ExamLeaderboard: React.FC<ExamLeaderboardProps> = ({
  examId,
  entries,
  totalParticipants,
  totalSubmissions,
  loading = false,
  currentUserId,
  currentSubmissionId,
  currentStudentName = '',
  currentStudentClass = '',
}) => {
  const isCurrentUser = (entry: LeaderboardEntry): boolean => {
    if (currentUserId != null && entry.userId != null) {
      return entry.userId === currentUserId;
    }
    if (currentSubmissionId != null && entry.submissionId === currentSubmissionId) {
      return true;
    }
    if (currentUserId == null && entry.userId == null && currentStudentName.trim()) {
      return (
        entry.studentName.trim().toLowerCase() === currentStudentName.trim().toLowerCase() &&
        (entry.studentClass || '').trim().toLowerCase() === currentStudentClass.trim().toLowerCase()
      );
    }
    return false;
  };

  const myEntry = entries.find(isCurrentUser) || null;
  const topThree = entries.slice(0, 3);

  // Arrange podium visually: [2nd, 1st, 3rd] when 3+ participants, or [1st, 2nd] when 2, or [1st] when 1
  const podiumOrder: LeaderboardEntry[] =
    topThree.length === 3
      ? [topThree[1], topThree[0], topThree[2]]
      : topThree;

  return (
    <section
      id="exam-leaderboard-section"
      className="scroll-mt-20 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
    >
      {/* Vibrant Gradient Header */}
      <div className="relative overflow-hidden bg-gradient-to-r from-indigo-700 via-azota-600 to-sky-500 px-6 py-5 text-white">
        {/* Decorative subtle glow orbs */}
        <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-amber-300/20 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-12 left-1/3 h-32 w-32 rounded-full bg-white/15 blur-2xl" />

        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-2 ring-amber-300/40 backdrop-blur-xs">
              <Trophy className="h-6 w-6 text-amber-300" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-extrabold tracking-tight">Bảng xếp hạng bài thi</h2>
                <span className="rounded-md bg-white/15 px-2 py-0.5 font-mono text-[11px] font-bold text-blue-50">
                  ID: {examId}
                </span>
              </div>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-blue-100">
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                Chỉ tính điểm cao nhất của mỗi thí sinh • Ưu tiên thời gian nhanh hơn khi bằng điểm
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {myEntry && (
              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-3.5 py-1.5 text-xs font-extrabold text-amber-950 shadow-sm">
                <Flame className="h-3.5 w-3.5 text-rose-600" />
                Hạng của bạn: #{myEntry.rank} / {totalParticipants}
              </div>
            )}
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-xs">
              <Users className="h-3.5 w-3.5 text-blue-100" />
              {totalParticipants} thí sinh • {totalSubmissions} lượt thi
            </div>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm font-medium text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin text-azota-600" />
          Đang tải bảng xếp hạng...
        </div>
      ) : entries.length === 0 ? (
        <div className="px-6 py-10 text-center">
          <Trophy className="mx-auto h-9 w-9 text-slate-300" />
          <p className="mt-2 text-sm font-bold text-slate-700">Chưa có dữ liệu xếp hạng</p>
          <p className="mt-0.5 text-xs text-slate-500">
            Hãy là người đầu tiên hoàn thành bài thi này để ghi tên lên bảng vàng!
          </p>
        </div>
      ) : (
        <div>
          {/* Top 3 Animated Podium Stage */}
          <div className="relative border-b border-slate-100 bg-gradient-to-b from-amber-50/50 via-blue-50/20 to-white px-4 pb-6 pt-7 dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-slate-950 sm:px-8">
            <div
              className={`mx-auto grid max-w-2xl items-end gap-3 sm:gap-5 ${
                podiumOrder.length === 1
                  ? 'max-w-xs grid-cols-1'
                  : podiumOrder.length === 2
                    ? 'max-w-lg grid-cols-2'
                    : 'grid-cols-1 sm:grid-cols-3'
              }`}
            >
              {podiumOrder.map((entry) => {
                const isFirst = entry.rank === 1;
                const isSecond = entry.rank === 2;
                const isMe = isCurrentUser(entry);

                const cardTheme = isFirst
                  ? {
                      ring: 'ring-amber-400',
                      avatarBg: 'from-amber-400 via-yellow-400 to-amber-500 text-amber-950',
                      badgeBg: 'bg-amber-400 text-amber-950',
                      pedestal: 'from-amber-400 via-yellow-400 to-amber-500 text-amber-950 h-14 sm:h-16',
                      border:
                        'border-amber-200/90 bg-gradient-to-b from-amber-50/90 to-white shadow-md shadow-amber-500/10 dark:border-amber-500/40 dark:from-amber-950/50 dark:to-slate-900',
                      scoreColor: 'text-amber-600 dark:text-amber-400',
                      label: 'Quán quân',
                    }
                  : isSecond
                    ? {
                        ring: 'ring-slate-300 dark:ring-slate-500',
                        avatarBg: 'from-slate-300 via-slate-200 to-slate-400 text-slate-950',
                        badgeBg: 'bg-slate-200 text-slate-950 dark:bg-slate-300 dark:text-slate-950',
                        pedestal:
                          'from-slate-300 via-slate-200 to-slate-300 text-slate-950 dark:from-slate-600 dark:via-slate-700 dark:to-slate-800 dark:text-slate-100 h-11 sm:h-12',
                        border:
                          'border-slate-200 bg-gradient-to-b from-slate-50/90 to-white shadow-sm dark:border-slate-700 dark:from-slate-800/90 dark:to-slate-900',
                        scoreColor: 'text-slate-700 dark:text-slate-200',
                        label: 'Á quân',
                      }
                    : {
                        ring: 'ring-orange-300 dark:ring-orange-500/70',
                        avatarBg: 'from-orange-300 via-amber-200 to-orange-400 text-amber-950',
                        badgeBg: 'bg-orange-200 text-amber-950 dark:bg-orange-400 dark:text-amber-950',
                        pedestal:
                          'from-orange-300 via-amber-300 to-orange-400 text-amber-950 h-9 sm:h-10',
                        border:
                          'border-orange-200/80 bg-gradient-to-b from-orange-50/70 to-white shadow-sm dark:border-orange-500/40 dark:from-orange-950/45 dark:to-slate-900',
                        scoreColor: 'text-orange-600 dark:text-orange-400',
                        label: 'Hạng 3',
                      };

                return (
                  <div
                    key={`${entry.rank}-${entry.submissionId}`}
                    className={`flex flex-col items-center ${isFirst && podiumOrder.length === 3 ? 'order-first sm:order-none' : ''}`}
                  >
                    {/* Card */}
                    <div
                      className={`relative w-full rounded-2xl border p-4 text-center transition duration-200 hover:-translate-y-0.5 ${cardTheme.border} ${
                        isMe ? 'ring-2 ring-azota-500 ring-offset-2' : ''
                      }`}
                    >
                      {/* Top Crown / Medal Icon */}
                      <div className="mb-2 flex justify-center">
                        {isFirst ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-700">
                            <Crown className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                            {cardTheme.label}
                          </span>
                        ) : isSecond ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-200/80 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                            <Medal className="h-3.5 w-3.5 text-slate-500" />
                            {cardTheme.label}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-orange-100 px-2.5 py-0.5 text-[11px] font-bold text-orange-700">
                            <Award className="h-3.5 w-3.5 text-orange-500" />
                            {cardTheme.label}
                          </span>
                        )}
                      </div>

                      {/* Avatar Circle */}
                      <div className="relative mx-auto w-fit">
                        <div
                          className={`flex items-center justify-center rounded-full bg-gradient-to-br font-extrabold ring-4 ${cardTheme.avatarBg} ${cardTheme.ring} ${
                            isFirst ? 'h-16 w-16 text-lg' : 'h-14 w-14 text-base'
                          }`}
                        >
                          {getInitials(entry.studentName)}
                        </div>
                        <span
                          className={`absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full text-xs font-black ring-2 ring-white ${cardTheme.badgeBg}`}
                        >
                          {entry.rank}
                        </span>
                      </div>

                      {/* Name & Badges */}
                      <div className="mt-3">
                        <p className="truncate text-sm font-extrabold text-slate-900" title={entry.studentName}>
                          {entry.studentName}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center justify-center gap-1">
                          {entry.studentClass && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                              {entry.studentClass}
                            </span>
                          )}
                          {isMe && (
                            <span className="rounded bg-azota-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                              Bạn
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Score & Time */}
                      <div className="mt-3 rounded-xl bg-white/90 px-2.5 py-2 ring-1 ring-slate-100">
                        <p className={`text-2xl font-black leading-none ${cardTheme.scoreColor}`}>
                          {formatScore(entry.score)}
                          <span className="text-xs font-bold text-slate-400">/{entry.maxScore}</span>
                        </p>
                        <div className="mt-1.5 flex items-center justify-center gap-2 text-[11px] font-medium text-slate-500">
                          <span className="inline-flex items-center gap-0.5 font-mono">
                            <Clock className="h-3 w-3" />
                            {formatDurationClock(entry.durationSeconds)}
                          </span>
                          <span>•</span>
                          <span>{entry.attemptsCount} lượt</span>
                        </div>
                      </div>
                    </div>

                    {/* Visual Pedestal Base */}
                    <div
                      className={`mt-1.5 hidden w-[92%] items-center justify-center rounded-t-xl bg-gradient-to-b text-xl font-black opacity-90 shadow-inner sm:flex ${cardTheme.pedestal}`}
                    >
                      #{entry.rank}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Detailed Ranked List (All Participants) */}
          <div className="max-h-[380px] divide-y divide-slate-100 overflow-y-auto">
            {entries.map((entry) => {
              const isMe = isCurrentUser(entry);
              const pct = Math.min(100, Math.max(0, (entry.score / (entry.maxScore || 10)) * 100));
              const barColor =
                entry.score >= 8
                  ? 'from-emerald-500 to-teal-400'
                  : entry.score >= 5
                    ? 'from-azota-600 to-sky-400'
                    : 'from-rose-500 to-orange-400';

              const rankBadge =
                entry.rank === 1 ? (
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-yellow-500 text-xs font-black text-amber-950 shadow-xs">
                    <Crown className="h-4 w-4" />
                  </span>
                ) : entry.rank === 2 ? (
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-slate-300 to-slate-400 text-xs font-black text-slate-900 shadow-xs">
                    2
                  </span>
                ) : entry.rank === 3 ? (
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-orange-300 to-amber-400 text-xs font-black text-orange-950 shadow-xs">
                    3
                  </span>
                ) : (
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 font-mono text-xs font-bold text-slate-600">
                    #{entry.rank}
                  </span>
                );

              return (
                <div
                  key={entry.submissionId}
                  className={`flex flex-col gap-3 px-5 py-3.5 transition sm:flex-row sm:items-center sm:justify-between ${
                    isMe
                      ? 'border-l-4 border-l-azota-600 bg-azota-50/70 hover:bg-azota-50'
                      : 'hover:bg-slate-50/80'
                  }`}
                >
                  {/* Left: Rank + Avatar + Student Info */}
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div className="shrink-0">{rankBadge}</div>
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-xs font-extrabold text-white shadow-xs ${getAvatarGradient(
                        `${entry.userId ?? ''}-${entry.studentName}`
                      )}`}
                    >
                      {getInitials(entry.studentName)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-slate-900">{entry.studentName}</span>
                        {isMe && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-azota-600 px-2 py-0.5 text-[10px] font-bold text-white">
                            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-300" />
                            Bạn
                          </span>
                        )}
                        {entry.studentClass && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600">
                            {entry.studentClass}
                          </span>
                        )}
                        <span className="rounded bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-400">
                          {entry.attemptsCount} lượt thi
                        </span>
                      </div>
                      {/* Score Progress Bar */}
                      <div className="mt-1.5 flex items-center gap-2">
                        <div className="h-1.5 w-full max-w-[180px] overflow-hidden rounded-full bg-slate-100">
                          <div
                            style={{ width: `${pct}%` }}
                            className={`h-full rounded-full bg-gradient-to-r ${barColor} transition-all duration-500`}
                          />
                        </div>
                        <span className="inline-flex items-center gap-0.5 text-[11px] text-slate-500">
                          <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                          {entry.correctCount}/{entry.totalQuestions} đúng
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Score + Time */}
                  <div className="flex shrink-0 items-center justify-between gap-4 pl-11 sm:justify-end sm:pl-0">
                    <div className="text-right">
                      <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100/80 px-2.5 py-1 font-mono text-xs font-semibold text-slate-600">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        {formatDurationClock(entry.durationSeconds)}
                      </span>
                    </div>
                    <div className="min-w-[82px] text-right">
                      <span
                        className={`inline-block rounded-xl px-3 py-1 text-sm font-black ${
                          entry.rank === 1
                            ? 'bg-amber-100 text-amber-800'
                            : entry.score >= 8
                              ? 'bg-emerald-50 text-emerald-700'
                              : entry.score >= 5
                                ? 'bg-blue-50 text-azota-700'
                                : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {formatScore(entry.score)}
                        <span className="text-[11px] font-semibold opacity-70">/{entry.maxScore}</span>
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
