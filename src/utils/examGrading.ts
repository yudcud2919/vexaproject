import { ParsedQuestion } from './azotaMarkupParser';
import { PartScoreConfig, getPointsPerQuestion, round2 } from './examStorage';

export type ReviewStatus = 'correct' | 'partial' | 'wrong' | 'unanswered';

export interface QuestionReviewItem {
  questionId: number;
  part: 1 | 2 | 3;
  partIndex: number;
  type: 'mcq' | 'true_false' | 'short_answer';
  prompt: string;
  options?: Array<{ key: 'A' | 'B' | 'C' | 'D'; content: string }>;
  statements?: Array<{ key: 'a' | 'b' | 'c' | 'd'; content: string }>;
  explanation?: string;
  studentAnswer: string | Record<string, boolean> | null;
  correctAnswer: string | Record<string, boolean> | null;
  status: ReviewStatus;
  earnedScore: number;
  maxScore: number;
  tfMatchedCount?: number;
}

export interface GradedSubmissionResult {
  score: number;
  maxScore: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  totalQuestions: number;
  durationSeconds: number;
  answers: {
    mcq: Record<number, string>;
    tf: Record<string, 'T' | 'F'>;
    short: Record<number, string>;
  };
  review: QuestionReviewItem[];
}

function fisherYates<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Prepare exam questions for a live attempt respecting shuffleQuestions & shuffleOptions
 * while keeping strict Part 1 -> Part 2 -> Part 3 ordering and remapping correctAnswer accurately!
 */
export function prepareExamQuestions(
  rawQuestions: ParsedQuestion[],
  shuffleQuestions: boolean,
  shuffleOptions: boolean
): ParsedQuestion[] {
  const p1 = rawQuestions.filter((q) => q.type === 'mcq');
  const p2 = rawQuestions.filter((q) => q.type === 'true_false');
  const p3 = rawQuestions.filter((q) => q.type === 'short_answer');

  const orderedParts = [
    shuffleQuestions ? fisherYates(p1) : [...p1],
    shuffleQuestions ? fisherYates(p2) : [...p2],
    shuffleQuestions ? fisherYates(p3) : [...p3],
  ];

  const mcqKeys: Array<'A' | 'B' | 'C' | 'D'> = ['A', 'B', 'C', 'D'];
  const tfKeys: Array<'a' | 'b' | 'c' | 'd'> = ['a', 'b', 'c', 'd'];

  const prepared: ParsedQuestion[] = [];
  let globalId = 0;

  orderedParts.forEach((group, partIdxZero) => {
    const part = (partIdxZero + 1) as 1 | 2 | 3;
    group.forEach((q, idxInPart) => {
      globalId += 1;
      const cloned: ParsedQuestion = {
        ...q,
        id: globalId,
        part,
        partIndex: idxInPart + 1,
        options: q.options ? q.options.map((o) => ({ ...o })) : undefined,
        statements: q.statements ? q.statements.map((s) => ({ ...s })) : undefined,
        correctAnswer:
          q.correctAnswer && typeof q.correctAnswer === 'object'
            ? { ...q.correctAnswer }
            : q.correctAnswer,
      };

      if (shuffleOptions && cloned.type === 'mcq' && cloned.options && cloned.options.length >= 2) {
        const shuffledOpts = fisherYates(cloned.options);
        const origCorrect = typeof cloned.correctAnswer === 'string' ? cloned.correctAnswer : null;
        let newCorrect: string | null = null;
        cloned.options = shuffledOpts.map((opt, idx) => {
          const newKey = mcqKeys[idx] || opt.key;
          if (origCorrect && opt.key === origCorrect) {
            newCorrect = newKey;
          }
          return { key: newKey, content: opt.content };
        });
        cloned.correctAnswer = newCorrect;
      }

      if (shuffleOptions && cloned.type === 'true_false' && cloned.statements && cloned.statements.length >= 2) {
        const shuffledStmts = fisherYates(cloned.statements);
        const origMap =
          cloned.correctAnswer && typeof cloned.correctAnswer === 'object'
            ? (cloned.correctAnswer as Record<string, boolean>)
            : {};
        const newMap: Record<string, boolean> = {};
        cloned.statements = shuffledStmts.map((st, idx) => {
          const newKey = tfKeys[idx] || st.key;
          if (origMap[st.key] !== undefined) {
            newMap[newKey] = origMap[st.key];
          }
          return { key: newKey, content: st.content };
        });
        cloned.correctAnswer = newMap;
      }

      prepared.push(cloned);
    });
  });

  return prepared;
}

function normalizeShortAnswer(val: string): string {
  return String(val || '')
    .trim()
    .replace(/\s+/g, '')
    .replace(/,/g, '.')
    .toLowerCase();
}

/**
 * Real accurate grading on 10-point scale respecting per-part score config
 * and Vietnamese THPT 2025/2026 progressive True/False scoring (10% / 25% / 50% / 100%).
 */
export function gradeExamSubmission(params: {
  questions: ParsedQuestion[];
  partScores: PartScoreConfig;
  mcqAnswers: Record<number, string>;
  tfAnswers: Record<string, 'T' | 'F'>;
  shortAnswers: Record<number, string>;
  durationSeconds: number;
}): GradedSubmissionResult {
  const { questions, partScores, mcqAnswers, tfAnswers, shortAnswers, durationSeconds } = params;

  const byPart = { 1: 0, 2: 0, 3: 0 };
  for (const q of questions) {
    byPart[q.part] = (byPart[q.part] || 0) + 1;
  }

  let totalEarned = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let unansweredCount = 0;
  const review: QuestionReviewItem[] = [];

  for (const q of questions) {
    const maxScore = getPointsPerQuestion(q.part, partScores, byPart);
    const partIndex = q.partIndex ?? q.id;

    if (q.type === 'mcq') {
      const studentAns = mcqAnswers[q.id] || null;
      const correctAns = typeof q.correctAnswer === 'string' ? q.correctAnswer.toUpperCase() : null;
      let status: ReviewStatus = 'unanswered';
      let earnedScore = 0;

      if (!studentAns) {
        status = 'unanswered';
        unansweredCount += 1;
      } else if (correctAns && studentAns.toUpperCase() === correctAns) {
        status = 'correct';
        earnedScore = maxScore;
        correctCount += 1;
      } else {
        status = 'wrong';
        wrongCount += 1;
      }

      totalEarned += earnedScore;
      review.push({
        questionId: q.id,
        part: q.part,
        partIndex,
        type: q.type,
        prompt: q.prompt,
        options: q.options,
        explanation: q.explanation,
        studentAnswer: studentAns,
        correctAnswer: correctAns,
        status,
        earnedScore: round2(earnedScore),
        maxScore: round2(maxScore),
      });
    } else if (q.type === 'true_false') {
      const stmts = q.statements || [];
      const correctMap =
        q.correctAnswer && typeof q.correctAnswer === 'object'
          ? (q.correctAnswer as Record<string, boolean>)
          : {};
      const studentMap: Record<string, boolean> = {};
      let answeredAny = false;
      let matched = 0;

      for (const st of stmts) {
        const picked = tfAnswers[`${q.id}-${st.key}`];
        if (picked === 'T' || picked === 'F') {
          answeredAny = true;
          const boolVal = picked === 'T';
          studentMap[st.key] = boolVal;
          const expected = Boolean(correctMap[st.key]);
          if (boolVal === expected) matched += 1;
        }
      }

      // Official THPT progressive scoring: 1 -> 10%, 2 -> 25%, 3 -> 50%, 4 -> 100%
      const ratio = matched === 4 ? 1 : matched === 3 ? 0.5 : matched === 2 ? 0.25 : matched === 1 ? 0.1 : 0;
      const earnedScore = answeredAny ? maxScore * ratio : 0;

      let status: ReviewStatus;
      if (!answeredAny) {
        status = 'unanswered';
        unansweredCount += 1;
      } else if (matched === stmts.length && stmts.length > 0) {
        status = 'correct';
        correctCount += 1;
      } else if (matched > 0) {
        status = 'partial';
        wrongCount += 1;
      } else {
        status = 'wrong';
        wrongCount += 1;
      }

      totalEarned += earnedScore;
      review.push({
        questionId: q.id,
        part: q.part,
        partIndex,
        type: q.type,
        prompt: q.prompt,
        statements: q.statements,
        explanation: q.explanation,
        studentAnswer: answeredAny ? studentMap : null,
        correctAnswer: correctMap,
        status,
        earnedScore: round2(earnedScore),
        maxScore: round2(maxScore),
        tfMatchedCount: matched,
      });
    } else {
      const studentRaw = (shortAnswers[q.id] || '').trim();
      const correctRaw = typeof q.correctAnswer === 'string' ? q.correctAnswer.trim() : '';
      let status: ReviewStatus = 'unanswered';
      let earnedScore = 0;

      if (!studentRaw) {
        status = 'unanswered';
        unansweredCount += 1;
      } else {
        const normStudent = normalizeShortAnswer(studentRaw);
        const normCorrect = normalizeShortAnswer(correctRaw);
        const numMatch =
          normStudent !== '' &&
          normCorrect !== '' &&
          !Number.isNaN(Number(normStudent)) &&
          !Number.isNaN(Number(normCorrect)) &&
          Math.abs(Number(normStudent) - Number(normCorrect)) < 1e-6;

        if (normCorrect && (normStudent === normCorrect || numMatch)) {
          status = 'correct';
          earnedScore = maxScore;
          correctCount += 1;
        } else {
          status = 'wrong';
          wrongCount += 1;
        }
      }

      totalEarned += earnedScore;
      review.push({
        questionId: q.id,
        part: q.part,
        partIndex,
        type: q.type,
        prompt: q.prompt,
        explanation: q.explanation,
        studentAnswer: studentRaw || null,
        correctAnswer: correctRaw || null,
        status,
        earnedScore: round2(earnedScore),
        maxScore: round2(maxScore),
      });
    }
  }

  return {
    score: round2(totalEarned),
    maxScore: 10,
    correctCount,
    wrongCount,
    unansweredCount,
    totalQuestions: questions.length,
    durationSeconds,
    answers: {
      mcq: mcqAnswers,
      tf: tfAnswers,
      short: shortAnswers,
    },
    review,
  };
}

export function formatDurationClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')} : ${String(secs).padStart(2, '0')}`;
}
