import { ParsedQuestion } from './azotaMarkupParser';
import { ParsedImageAsset } from '../components/RichMathText';
import { MOCK_QUESTIONS, SAMPLE_EXAMS } from '../data/mockExam';
import { QuestionReviewItem } from './examGrading';

export interface ExamSubmissionRecord {
  id: number;
  examId: string;
  examTitle: string;
  userId?: number | null;
  studentName: string;
  studentClass: string;
  studentCode: string;
  score: number;
  maxScore: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  totalQuestions: number;
  durationSeconds: number;
  answers: {
    mcq?: Record<number, string>;
    tf?: Record<string, 'T' | 'F'>;
    short?: Record<number, string>;
  };
  review: QuestionReviewItem[];
  submittedAt: string;
}

export interface PartScoreConfig {
  1: number;
  2: number;
  3: number;
}

export interface ExamGeneralConfig {
  title: string;
  grade: string;
  subject: string;
  purpose: string;
  description: string;
  durationMinutes: number;
  attemptsAllowed: number; // 0 = unlimited
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  partScores: PartScoreConfig;
}

export interface SavedExamRecord {
  id: string;
  title: string;
  grade: string;
  subject: string;
  purpose: string;
  description: string;
  code: string;
  durationMinutes: number;
  attemptsAllowed: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  totalQuestions: number;
  byPart: { 1: number; 2: number; 3: number };
  partScores: PartScoreConfig;
  sourceType: 'docx' | 'pdf';
  fileName: string;
  createdAt: string;
  submissionsCount: number;
  status: 'active' | 'draft' | 'closed';
  questions: ParsedQuestion[];
  sourceText?: string;
  images?: Record<string, ParsedImageAsset>;
}

const STORAGE_KEY = 'wmcp_created_exams_v1';
const EXAM_ID_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
const EXAM_ID_RE = /^[a-z0-9]{4}-[a-z0-9]{4}$/;

/**
 * Generate a random exam ID in the format "xxxx-xxxx"
 * using strictly lowercase letters (a-z) and digits (0-9).
 */
export function generateExamId(): string {
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 8; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let chars = '';
  for (let i = 0; i < 8; i++) {
    chars += EXAM_ID_ALPHABET[bytes[i] % EXAM_ID_ALPHABET.length];
  }
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}`;
}

export const GRADE_OPTIONS = [
  'Khối 12',
  'Khối 11',
  'Khối 10',
  'Khối 9',
  'Khối 8',
  'Khối 7',
  'Khối 6',
  'Đại học / Khác',
];

export const SUBJECT_OPTIONS = [
  'Toán học',
  'Vật lý',
  'Hóa học',
  'Sinh học',
  'Tiếng Anh',
  'Tin học',
  'Ngữ văn',
  'Lịch sử',
  'Địa lý',
  'GD KT&PL',
  'Khác',
];

export const PURPOSE_OPTIONS = [
  'Kiểm tra thường xuyên (15 phút)',
  'Kiểm tra giữa học kỳ',
  'Kiểm tra cuối học kỳ',
  'Thi thử Tốt nghiệp THPT',
  'Ôn tập / Luyện đề',
  'Khảo sát chất lượng',
];

export function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

/**
 * Compute sensible default 10-point distribution across active parts (Part 1 MCQ, Part 2 T/F, Part 3 Short Answer).
 */
export function computeDefaultPartScores(byPart: { 1: number; 2: number; 3: number }): PartScoreConfig {
  const has1 = byPart[1] > 0;
  const has2 = byPart[2] > 0;
  const has3 = byPart[3] > 0;

  if (has1 && has2 && has3) {
    // Standard Vietnamese THPT 2025/2026 structure: 3 - 4 - 3 (sum = 10)
    return { 1: 3, 2: 4, 3: 3 };
  }
  if (has1 && !has2 && !has3) return { 1: 10, 2: 0, 3: 0 };
  if (!has1 && has2 && !has3) return { 1: 0, 2: 10, 3: 0 };
  if (!has1 && !has2 && has3) return { 1: 0, 2: 0, 3: 10 };
  if (has1 && has2 && !has3) return { 1: 6, 2: 4, 3: 0 };
  if (has1 && !has2 && has3) return { 1: 7, 2: 0, 3: 3 };
  if (!has1 && has2 && has3) return { 1: 0, 2: 6, 3: 4 };
  return { 1: 0, 2: 0, 3: 0 };
}

/**
 * Rebalance active part scores proportionally so they sum to exactly 10.00 points.
 */
export function rebalancePartScoresToTen(
  current: PartScoreConfig,
  byPart: { 1: number; 2: number; 3: number }
): PartScoreConfig {
  const activeParts = ([1, 2, 3] as const).filter((p) => byPart[p] > 0);
  if (activeParts.length === 0) return { 1: 0, 2: 0, 3: 0 };

  const curSum = activeParts.reduce((acc, p) => acc + Math.max(0, Number(current[p]) || 0), 0);
  const next: PartScoreConfig = { 1: 0, 2: 0, 3: 0 };

  if (curSum <= 0) {
    // Proportional to question count when all inputs are 0
    const totalQ = activeParts.reduce((acc, p) => acc + byPart[p], 0);
    let allocated = 0;
    activeParts.forEach((p, idx) => {
      if (idx === activeParts.length - 1) {
        next[p] = round2(10 - allocated);
      } else {
        const val = round2((byPart[p] / totalQ) * 10);
        next[p] = val;
        allocated = round2(allocated + val);
      }
    });
    return next;
  }

  let allocated = 0;
  activeParts.forEach((p, idx) => {
    if (idx === activeParts.length - 1) {
      next[p] = round2(10 - allocated);
    } else {
      const val = round2((Math.max(0, Number(current[p]) || 0) / curSum) * 10);
      next[p] = val;
      allocated = round2(allocated + val);
    }
  });
  return next;
}

export function getTotalScore(partScores: PartScoreConfig, byPart: { 1: number; 2: number; 3: number }): number {
  return round2(
    (byPart[1] > 0 ? Number(partScores[1]) || 0 : 0) +
      (byPart[2] > 0 ? Number(partScores[2]) || 0 : 0) +
      (byPart[3] > 0 ? Number(partScores[3]) || 0 : 0)
  );
}

export function getPointsPerQuestion(
  part: 1 | 2 | 3,
  partScores: PartScoreConfig,
  byPart: { 1: number; 2: number; 3: number }
): number {
  const count = byPart[part] || 0;
  if (count <= 0) return 0;
  const total = Number(partScores[part]) || 0;
  return total / count;
}

export function formatScore(val: number): string {
  if (!Number.isFinite(val)) return '0';
  return Number(val.toFixed(3)).toString();
}

export function guessSubjectFromText(text: string): string {
  const lower = text.toLowerCase();
  if (/toán|toan|hình học|đại số|giải tích/.test(lower)) return 'Toán học';
  if (/vật lý|vat ly|vật lí/.test(lower)) return 'Vật lý';
  if (/hóa học|hoa hoc|hoá học/.test(lower)) return 'Hóa học';
  if (/sinh học|sinh hoc/.test(lower)) return 'Sinh học';
  if (/tiếng anh|tieng anh|english/.test(lower)) return 'Tiếng Anh';
  if (/tin học|tin hoc|python|sql/.test(lower)) return 'Tin học';
  if (/ngữ văn|ngu van/.test(lower)) return 'Ngữ văn';
  if (/lịch sử|lich su/.test(lower)) return 'Lịch sử';
  if (/địa lý|dia ly|địa lí/.test(lower)) return 'Địa lý';
  return 'Toán học';
}

export function guessGradeFromText(text: string): string {
  const m = text.match(/(?:khối|lớp|k|toán|lý|hóa|anh|tin)\s*[-_ ]?(12|11|10|9|8|7|6)\b/i);
  if (m) return `Khối ${m[1]}`;
  if (/thpt|tốt nghiệp/i.test(text)) return 'Khối 12';
  return 'Khối 12';
}

export function loadCreatedExams(): SavedExamRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    let migrated = false;
    const normalized = parsed.map((item) => {
      if (item && typeof item === 'object' && !EXAM_ID_RE.test(String(item.id || ''))) {
        migrated = true;
        return { ...item, id: generateExamId() };
      }
      return item;
    });
    if (migrated) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    }
    return normalized;
  } catch {
    return [];
  }
}

export function getCreatedExamById(id: string): SavedExamRecord | null {
  return loadCreatedExams().find((e) => e.id === id) || null;
}

export function saveCreatedExam(record: SavedExamRecord): void {
  const existing = loadCreatedExams().filter((e) => e.id !== record.id);
  const next = [record, ...existing].slice(0, 30);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Retry without base64 images if hitting localStorage quota
    try {
      const withoutImages = { ...record, images: undefined };
      localStorage.setItem(STORAGE_KEY, JSON.stringify([withoutImages, ...existing.slice(0, 15)]));
    } catch {
      const compact = { ...record, images: undefined, questions: record.questions.slice(0, 50) };
      localStorage.setItem(STORAGE_KEY, JSON.stringify([compact, ...existing.slice(0, 8)]));
    }
  }
}

export function deleteCreatedExam(id: string): SavedExamRecord[] {
  const next = loadCreatedExams().filter((e) => e.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

// ---------- SQLite Server Sync + Unified Exam & Submission Helpers ----------

const SUBMISSIONS_STORAGE_KEY = 'wmcp_submissions_v1';

function getAuthHeaders(): Record<string, string> {
  const token = localStorage.getItem('azota_auth_token');
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export function buildSampleExamRecord(sampleId?: string): SavedExamRecord {
  const meta =
    SAMPLE_EXAMS.find((e) => e.id.toLowerCase() === String(sampleId || '').toLowerCase()) ||
    SAMPLE_EXAMS[0];
  const questions: ParsedQuestion[] = MOCK_QUESTIONS.map((q) => ({
    id: q.id,
    partIndex: q.part === 1 ? q.id : q.part === 2 ? q.id - 12 : q.id - 14,
    originalNumber: q.id,
    part: q.part,
    type: q.type,
    prompt: q.prompt,
    options: q.options,
    statements: q.statements,
    correctAnswer: q.correctAnswer ?? (q.type === 'true_false' ? {} : null),
    explanation: q.explanation || '',
    warnings: [],
  }));
  const byPart = {
    1: questions.filter((q) => q.part === 1).length,
    2: questions.filter((q) => q.part === 2).length,
    3: questions.filter((q) => q.part === 3).length,
  };
  return {
    id: meta.id,
    title: meta.title,
    grade: 'Khối 12',
    subject: meta.subject,
    purpose: 'Thi thử Tốt nghiệp THPT',
    description: `Giáo viên: ${meta.teacher} — ${meta.school}`,
    code: meta.code,
    durationMinutes: meta.durationMinutes,
    attemptsAllowed: meta.attemptsAllowed,
    shuffleQuestions: false,
    shuffleOptions: false,
    totalQuestions: questions.length,
    byPart,
    partScores: computeDefaultPartScores(byPart),
    sourceType: 'docx',
    fileName: `${meta.id}.docx`,
    createdAt: meta.createdAt,
    submissionsCount: meta.submissionsCount,
    status: meta.status,
    questions,
  };
}

/** Save exam both locally AND to SQLite (data/azota.db) via POST /api/exams */
export async function saveExamToServer(record: SavedExamRecord): Promise<SavedExamRecord> {
  saveCreatedExam(record);
  try {
    const res = await fetch('/api/exams', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(record),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.exam) {
        saveCreatedExam(data.exam);
        return data.exam;
      }
    }
  } catch {
    // Offline fallback already saved in localStorage
  }
  return record;
}

/** Fetch all created exams from SQLite merged with localStorage */
export async function fetchExamsFromServer(): Promise<SavedExamRecord[]> {
  const local = loadCreatedExams();
  try {
    const res = await fetch('/api/exams');
    if (res.ok) {
      const data = await res.json();
      const serverExams: SavedExamRecord[] = Array.isArray(data?.exams) ? data.exams : [];
      const merged = new Map<string, SavedExamRecord>();
      for (const ex of serverExams) merged.set(ex.id, ex);
      for (const ex of local) {
        if (!merged.has(ex.id)) merged.set(ex.id, ex);
      }
      return Array.from(merged.values());
    }
  } catch {
    // Fallback to local
  }
  return local;
}

/** Fetch full exam by xxxx-xxxx ID (SQLite -> localStorage) */
export async function fetchExamById(id?: string): Promise<SavedExamRecord | null> {
  const cleanId = String(id || '').trim().toLowerCase();
  if (!cleanId) return null;

  try {
    const res = await fetch(`/api/exams/${encodeURIComponent(cleanId)}`);
    if (res.ok) {
      const data = await res.json();
      if (data?.exam) return data.exam;
    }
  } catch {
    // Fallback below
  }

  const local = loadCreatedExams().find((e) => e.id.toLowerCase() === cleanId);
  if (local) return local;

  return null;
}

/** Delete exam from both localStorage and SQLite */
export async function deleteExamEverywhere(id: string): Promise<SavedExamRecord[]> {
  const next = deleteCreatedExam(id);
  try {
    await fetch(`/api/exams/${encodeURIComponent(id)}`, { method: 'DELETE' });
  } catch {
    // Ignore
  }
  return next;
}

function loadLocalSubmissions(): ExamSubmissionRecord[] {
  try {
    const raw = localStorage.getItem(SUBMISSIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function cacheLocalSubmission(sub: ExamSubmissionRecord): void {
  const existing = loadLocalSubmissions().filter((s) => s.id !== sub.id);
  try {
    localStorage.setItem(SUBMISSIONS_STORAGE_KEY, JSON.stringify([sub, ...existing].slice(0, 40)));
  } catch {
    // Ignore quota
  }
}

/** Persist student submission & real score to SQLite (data/azota.db) */
export async function submitExamToServer(
  examId: string,
  payload: Omit<ExamSubmissionRecord, 'id' | 'submittedAt'>
): Promise<ExamSubmissionRecord> {
  try {
    const res = await fetch(`/api/exams/${encodeURIComponent(examId)}/submissions`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.submission) {
        cacheLocalSubmission(data.submission);
        return data.submission;
      }
    }
  } catch {
    // Fallback to local cache
  }

  const fallback: ExamSubmissionRecord = {
    ...payload,
    id: Date.now(),
    submittedAt: new Date().toISOString(),
  };
  cacheLocalSubmission(fallback);
  return fallback;
}

export async function fetchSubmissionById(subId: number | string): Promise<ExamSubmissionRecord | null> {
  const numId = Number(subId);
  if (!Number.isFinite(numId)) return null;
  try {
    const res = await fetch(`/api/submissions/${numId}`);
    if (res.ok) {
      const data = await res.json();
      if (data?.submission) return data.submission;
    }
  } catch {
    // Fallback below
  }
  return loadLocalSubmissions().find((s) => s.id === numId) || null;
}

export async function fetchRecentSubmissions(
  examId?: string,
  options?: { mine?: boolean; userId?: number | null }
): Promise<ExamSubmissionRecord[]> {
  try {
    const params = new URLSearchParams();
    if (examId) params.set('examId', examId);
    if (options?.mine) params.set('mine', '1');
    const qs = params.toString();
    const url = qs ? `/api/submissions?${qs}` : '/api/submissions';
    const res = await fetch(url, { headers: getAuthHeaders() });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.submissions)) return data.submissions;
    }
  } catch {
    // Fallback below
  }
  let local = loadLocalSubmissions();
  if (options?.mine && options?.userId) {
    local = local.filter((s) => s.userId === options.userId);
  }
  return examId ? local.filter((s) => s.examId.toLowerCase() === examId.toLowerCase()) : local;
}

const STUDENT_HISTORY_KEY_PREFIX = 'wmcp_student_exam_history_v1_';

function getStudentHistoryKey(userId?: number | null): string {
  return `${STUDENT_HISTORY_KEY_PREFIX}${userId ?? 'guest'}`;
}

export function loadLocalStudentExamIds(userId?: number | null): string[] {
  try {
    const raw = localStorage.getItem(getStudentHistoryKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.map((id) => String(id).trim().toLowerCase()).filter(Boolean)
      : [];
  } catch {
    return [];
  }
}

export function saveLocalStudentExamId(examId: string, userId?: number | null): void {
  const clean = String(examId || '').trim().toLowerCase();
  if (!clean) return;
  const existing = loadLocalStudentExamIds(userId).filter((id) => id !== clean);
  try {
    localStorage.setItem(getStudentHistoryKey(userId), JSON.stringify([clean, ...existing].slice(0, 50)));
  } catch {
    // Ignore storage errors
  }
}

/** Record that a student entered/accessed an exam ID (persisted to SQLite + localStorage) */
export async function recordStudentExamAccess(examId: string, userId?: number | null): Promise<void> {
  const clean = String(examId || '').trim().toLowerCase();
  if (!clean) return;
  saveLocalStudentExamId(clean, userId);
  try {
    await fetch(`/api/student/exams/${encodeURIComponent(clean)}/access`, {
      method: 'POST',
      headers: getAuthHeaders(),
    });
  } catch {
    // Local fallback already saved
  }
}

/** Fetch ONLY the exams that this student has joined by ID or previously taken */
export async function fetchStudentAccessedExams(userId?: number | null): Promise<SavedExamRecord[]> {
  const localIds = loadLocalStudentExamIds(userId);
  let serverHistoryIds: string[] = [];
  const serverExamMap = new Map<string, SavedExamRecord>();

  try {
    const res = await fetch('/api/student/exams', { headers: getAuthHeaders() });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.historyIds)) {
        serverHistoryIds = data.historyIds
          .map((id: unknown) => String(id).trim().toLowerCase())
          .filter(Boolean);
      }
      if (Array.isArray(data?.exams)) {
        for (const ex of data.exams as SavedExamRecord[]) {
          if (ex?.id) serverExamMap.set(ex.id.toLowerCase(), ex);
        }
      }
    }
  } catch {
    // Fallback to local IDs only
  }

  // Merge ordered IDs: server most-recent first, then local-only IDs
  const orderedIds: string[] = [];
  const seen = new Set<string>();
  for (const id of [...serverHistoryIds, ...localIds]) {
    if (!seen.has(id)) {
      seen.add(id);
      orderedIds.push(id);
    }
  }

  const resolved: SavedExamRecord[] = [];
  for (const id of orderedIds) {
    const fromMap = serverExamMap.get(id);
    if (fromMap) {
      resolved.push(fromMap);
      continue;
    }
    const fetched = await fetchExamById(id);
    if (fetched) {
      resolved.push(fetched);
    }
  }
  return resolved;
}

export interface LeaderboardEntry {
  rank: number;
  submissionId: number;
  userId: number | null;
  username?: string | null;
  studentName: string;
  studentClass: string;
  score: number;
  maxScore: number;
  correctCount: number;
  totalQuestions: number;
  durationSeconds: number;
  attemptsCount: number;
  submittedAt: string;
}

export interface ExamLeaderboardResponse {
  leaderboard: LeaderboardEntry[];
  totalParticipants: number;
  totalSubmissions: number;
}

/**
 * Fetch ranked leaderboard for an exam (highest score per user only).
 * Falls back to local cached submissions if server is unreachable.
 */
export async function fetchExamLeaderboard(examId: string): Promise<ExamLeaderboardResponse> {
  const cleanId = String(examId || '').trim().toLowerCase();
  if (!cleanId) {
    return { leaderboard: [], totalParticipants: 0, totalSubmissions: 0 };
  }

  try {
    const res = await fetch(`/api/exams/${encodeURIComponent(cleanId)}/leaderboard`, {
      headers: getAuthHeaders(),
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.leaderboard)) {
        return {
          leaderboard: data.leaderboard,
          totalParticipants: Number(data.totalParticipants ?? data.leaderboard.length),
          totalSubmissions: Number(data.totalSubmissions ?? data.leaderboard.length),
        };
      }
    }
  } catch {
    // Fallback to local aggregation below
  }

  const localSubs = loadLocalSubmissions().filter((s) => s.examId.toLowerCase() === cleanId);
  const sortedSubs = [...localSubs].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.durationSeconds !== b.durationSeconds) return a.durationSeconds - b.durationSeconds;
    return a.id - b.id;
  });

  const byUser = new Map<string, LeaderboardEntry>();
  for (const sub of sortedSubs) {
    const key =
      sub.userId != null
        ? `u:${sub.userId}`
        : `g:${sub.studentName.trim().toLowerCase()}|${(sub.studentClass || '').trim().toLowerCase()}`;
    const existing = byUser.get(key);
    if (!existing) {
      byUser.set(key, {
        rank: 0,
        submissionId: sub.id,
        userId: sub.userId ?? null,
        studentName: sub.studentName || 'Thí sinh',
        studentClass: sub.studentClass || '',
        score: sub.score,
        maxScore: sub.maxScore || 10,
        correctCount: sub.correctCount || 0,
        totalQuestions: sub.totalQuestions || 0,
        durationSeconds: sub.durationSeconds || 0,
        attemptsCount: 1,
        submittedAt: sub.submittedAt,
      });
    } else {
      existing.attemptsCount += 1;
    }
  }

  const leaderboard = Array.from(byUser.values()).map((entry, idx) => ({
    ...entry,
    rank: idx + 1,
  }));

  return {
    leaderboard,
    totalParticipants: leaderboard.length,
    totalSubmissions: localSubs.length,
  };
}
