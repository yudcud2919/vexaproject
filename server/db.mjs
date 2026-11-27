import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { hashPassword } from './auth.mjs';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export const DB_PATH = path.join(DATA_DIR, 'azota.db');
const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'student',
    provider TEXT NOT NULL DEFAULT 'local',
    google_sub TEXT UNIQUE,
    email TEXT,
    avatar_url TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS login_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    username TEXT NOT NULL,
    provider TEXT NOT NULL,
    status TEXT NOT NULL,
    ip_address TEXT,
    user_agent TEXT,
    logged_in_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS exams (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    grade TEXT NOT NULL DEFAULT 'Khối 12',
    subject TEXT NOT NULL DEFAULT 'Toán học',
    purpose TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    code TEXT NOT NULL DEFAULT '101',
    duration_minutes INTEGER NOT NULL DEFAULT 90,
    attempts_allowed INTEGER NOT NULL DEFAULT 1,
    shuffle_questions INTEGER NOT NULL DEFAULT 0,
    shuffle_options INTEGER NOT NULL DEFAULT 0,
    total_questions INTEGER NOT NULL DEFAULT 0,
    by_part_json TEXT NOT NULL DEFAULT '{"1":0,"2":0,"3":0}',
    part_scores_json TEXT NOT NULL DEFAULT '{"1":3,"2":4,"3":3}',
    source_type TEXT NOT NULL DEFAULT 'docx',
    file_name TEXT NOT NULL DEFAULT '',
    created_by TEXT NOT NULL DEFAULT 'Giáo viên',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    submissions_count INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active',
    questions_json TEXT NOT NULL DEFAULT '[]',
    source_text TEXT NOT NULL DEFAULT '',
    images_json TEXT NOT NULL DEFAULT '{}'
  );

  CREATE TABLE IF NOT EXISTS exam_submissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    exam_id TEXT NOT NULL,
    exam_title TEXT NOT NULL,
    user_id INTEGER,
    student_name TEXT NOT NULL,
    student_class TEXT NOT NULL DEFAULT '',
    student_code TEXT NOT NULL DEFAULT '',
    score REAL NOT NULL,
    max_score REAL NOT NULL DEFAULT 10,
    correct_count INTEGER NOT NULL DEFAULT 0,
    wrong_count INTEGER NOT NULL DEFAULT 0,
    unanswered_count INTEGER NOT NULL DEFAULT 0,
    total_questions INTEGER NOT NULL DEFAULT 0,
    duration_seconds INTEGER NOT NULL DEFAULT 0,
    answers_json TEXT NOT NULL DEFAULT '{}',
    review_json TEXT NOT NULL DEFAULT '[]',
    submitted_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS student_exam_history (
    user_id INTEGER NOT NULL,
    exam_id TEXT NOT NULL,
    last_accessed_at TEXT NOT NULL,
    PRIMARY KEY (user_id, exam_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS donations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    donor_name TEXT NOT NULL DEFAULT 'Ẩn danh',
    amount INTEGER NOT NULL DEFAULT 0,
    tier_id TEXT NOT NULL DEFAULT 'custom',
    transfer_note TEXT NOT NULL DEFAULT '',
    bank_name TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'recorded',
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
  );
`);

// Safe incremental migrations for extra profile columns on existing SQLite DBs
for (const colDef of [
  "ALTER TABLE users ADD COLUMN school TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE users ADD COLUMN phone TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE users ADD COLUMN bio TEXT NOT NULL DEFAULT ''",
]) {
  try {
    db.exec(colDef);
  } catch {
    // Column already exists
  }
}

// Seed default system admin account (username: admin / password: admin) if not yet created
(function ensureDefaultAdminAccount() {
  const existing = db.prepare("SELECT id, role FROM users WHERE LOWER(username) = 'admin'").get();
  if (!existing) {
    db.prepare(
      `INSERT INTO users (username, password_hash, full_name, role, provider, email, school, bio, created_at)
       VALUES (?, ?, ?, 'admin', 'local', ?, ?, ?, ?)`
    ).run(
      'admin',
      hashPassword('admin'),
      'Quản trị viên Vexa',
      'admin@vexa.edu.vn',
      'Hệ thống Vexa',
      'Tài khoản quản trị toàn hệ thống Vexa',
      new Date().toISOString()
    );
  } else if (existing.role !== 'admin') {
    db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(existing.id);
  }
})();

export function sanitizeUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    fullName: row.full_name,
    role: row.role,
    provider: row.provider,
    email: row.email,
    avatarUrl: row.avatar_url,
    school: row.school || '',
    phone: row.phone || '',
    bio: row.bio || '',
    createdAt: row.created_at,
  };
}

export function findUserByUsername(username) {
  return db
    .prepare('SELECT * FROM users WHERE LOWER(username) = LOWER(?)')
    .get(username.trim());
}

export function findUserById(id) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

export function findUserByGoogleSub(googleSub) {
  return db.prepare('SELECT * FROM users WHERE google_sub = ?').get(googleSub);
}

export function createUser({
  username,
  passwordHash = null,
  fullName,
  role = 'student',
  provider = 'local',
  googleSub = null,
  email = null,
  avatarUrl = null,
}) {
  const createdAt = new Date().toISOString();
  const stmt = db.prepare(`
    INSERT INTO users (username, password_hash, full_name, role, provider, google_sub, email, avatar_url, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const result = stmt.run(
    username.trim(),
    passwordHash,
    fullName.trim(),
    role === 'teacher' ? 'teacher' : 'student',
    provider,
    googleSub,
    email,
    avatarUrl,
    createdAt
  );
  return findUserById(Number(result.lastInsertRowid));
}

export function updateUserGoogleLink(userId, { googleSub, email, avatarUrl }) {
  db.prepare(
    `UPDATE users SET google_sub = COALESCE(google_sub, ?), email = COALESCE(email, ?), avatar_url = COALESCE(avatar_url, ?) WHERE id = ?`
  ).run(googleSub, email, avatarUrl, userId);
  return findUserById(userId);
}

export function updateUserProfile(userId, { fullName, email, school, phone, bio, avatarUrl }) {
  const current = findUserById(userId);
  if (!current) return null;
  const nextFullName = typeof fullName === 'string' && fullName.trim() ? fullName.trim() : current.full_name;
  const nextEmail = email !== undefined ? (String(email || '').trim() || null) : current.email;
  const nextSchool = school !== undefined ? String(school || '').trim() : (current.school || '');
  const nextPhone = phone !== undefined ? String(phone || '').trim() : (current.phone || '');
  const nextBio = bio !== undefined ? String(bio || '').trim() : (current.bio || '');
  const nextAvatar = avatarUrl !== undefined ? (avatarUrl ? String(avatarUrl) : null) : current.avatar_url;

  db.prepare(
    `UPDATE users
     SET full_name = ?, email = ?, school = ?, phone = ?, bio = ?, avatar_url = ?
     WHERE id = ?`
  ).run(nextFullName, nextEmail, nextSchool, nextPhone, nextBio, nextAvatar, userId);

  return findUserById(userId);
}

export function updateUserPassword(userId, passwordHash) {
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, userId);
  return findUserById(userId);
}

export function recordLoginLog({
  userId = null,
  username,
  provider = 'local',
  status = 'success',
  ipAddress = '',
  userAgent = '',
}) {
  const loggedInAt = new Date().toISOString();
  const stmt = db.prepare(`
    INSERT INTO login_logs (user_id, username, provider, status, ip_address, user_agent, logged_in_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const result = stmt.run(userId, username, provider, status, ipAddress, userAgent, loggedInAt);
  return {
    id: Number(result.lastInsertRowid),
    userId,
    username,
    provider,
    status,
    ipAddress,
    userAgent,
    loggedInAt,
  };
}

export function getLoginLogsByUserId(userId, limit = 25) {
  return db
    .prepare(
      `SELECT id, user_id AS userId, username, provider, status, ip_address AS ipAddress, user_agent AS userAgent, logged_in_at AS loggedInAt
       FROM login_logs
       WHERE user_id = ?
       ORDER BY id DESC
       LIMIT ?`
    )
    .all(userId, limit);
}

// ---------- Exams & Exam Submissions (SQLite data/azota.db) ----------

function safeJsonParse(raw, fallback) {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function hydrateExamRow(row, includeHeavy = true) {
  if (!row) return null;
  const base = {
    id: row.id,
    title: row.title,
    grade: row.grade,
    subject: row.subject,
    purpose: row.purpose,
    description: row.description,
    code: row.code,
    durationMinutes: Number(row.duration_minutes || 90),
    attemptsAllowed: Number(row.attempts_allowed ?? 1),
    shuffleQuestions: Boolean(row.shuffle_questions),
    shuffleOptions: Boolean(row.shuffle_options),
    totalQuestions: Number(row.total_questions || 0),
    byPart: safeJsonParse(row.by_part_json, { 1: 0, 2: 0, 3: 0 }),
    partScores: safeJsonParse(row.part_scores_json, { 1: 3, 2: 4, 3: 3 }),
    sourceType: row.source_type || 'docx',
    fileName: row.file_name || '',
    createdBy: row.created_by || 'Giáo viên',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    submissionsCount: Number(row.submissions_count || 0),
    status: row.status || 'active',
  };
  if (includeHeavy) {
    base.questions = safeJsonParse(row.questions_json, []);
    base.sourceText = row.source_text || '';
    base.images = safeJsonParse(row.images_json, {});
  }
  return base;
}

export function upsertExam(exam) {
  const now = new Date().toISOString();
  const existing = db.prepare('SELECT id, created_at, submissions_count FROM exams WHERE id = ?').get(exam.id);
  const createdAt = existing?.created_at || exam.createdAt || now;
  const submissionsCount = existing ? Number(existing.submissions_count || 0) : Number(exam.submissionsCount || 0);

  db.prepare(`
    INSERT INTO exams (
      id, title, grade, subject, purpose, description, code,
      duration_minutes, attempts_allowed, shuffle_questions, shuffle_options,
      total_questions, by_part_json, part_scores_json, source_type, file_name,
      created_by, created_at, updated_at, submissions_count, status,
      questions_json, source_text, images_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      grade = excluded.grade,
      subject = excluded.subject,
      purpose = excluded.purpose,
      description = excluded.description,
      code = excluded.code,
      duration_minutes = excluded.duration_minutes,
      attempts_allowed = excluded.attempts_allowed,
      shuffle_questions = excluded.shuffle_questions,
      shuffle_options = excluded.shuffle_options,
      total_questions = excluded.total_questions,
      by_part_json = excluded.by_part_json,
      part_scores_json = excluded.part_scores_json,
      source_type = excluded.source_type,
      file_name = excluded.file_name,
      updated_at = excluded.updated_at,
      status = excluded.status,
      questions_json = excluded.questions_json,
      source_text = excluded.source_text,
      images_json = excluded.images_json
  `).run(
    String(exam.id),
    String(exam.title || 'Đề thi mới'),
    String(exam.grade || 'Khối 12'),
    String(exam.subject || 'Toán học'),
    String(exam.purpose || ''),
    String(exam.description || ''),
    String(exam.code || '101'),
    Number(exam.durationMinutes || 90),
    Number(exam.attemptsAllowed ?? 1),
    exam.shuffleQuestions ? 1 : 0,
    exam.shuffleOptions ? 1 : 0,
    Number(exam.totalQuestions || (Array.isArray(exam.questions) ? exam.questions.length : 0)),
    JSON.stringify(exam.byPart || { 1: 0, 2: 0, 3: 0 }),
    JSON.stringify(exam.partScores || { 1: 3, 2: 4, 3: 3 }),
    String(exam.sourceType || 'docx'),
    String(exam.fileName || ''),
    String(exam.createdBy || 'Giáo viên'),
    String(createdAt),
    now,
    submissionsCount,
    String(exam.status || 'active'),
    JSON.stringify(exam.questions || []),
    String(exam.sourceText || ''),
    JSON.stringify(exam.images || {})
  );

  return getExamById(exam.id);
}

export function listExams() {
  const rows = db
    .prepare(
      `SELECT id, title, grade, subject, purpose, description, code,
              duration_minutes, attempts_allowed, shuffle_questions, shuffle_options,
              total_questions, by_part_json, part_scores_json, source_type, file_name,
              created_by, created_at, updated_at, submissions_count, status
       FROM exams
       ORDER BY updated_at DESC`
    )
    .all();
  return rows.map((r) => hydrateExamRow(r, false));
}

export function getExamById(id) {
  const row = db.prepare('SELECT * FROM exams WHERE LOWER(id) = LOWER(?)').get(String(id || '').trim());
  return hydrateExamRow(row, true);
}

export function deleteExamById(id) {
  db.prepare('DELETE FROM exams WHERE LOWER(id) = LOWER(?)').run(String(id || '').trim());
}

function hydrateSubmissionRow(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    examId: row.exam_id,
    examTitle: row.exam_title,
    userId: row.user_id,
    studentName: row.student_name,
    studentClass: row.student_class || '',
    studentCode: row.student_code || '',
    score: Number(row.score),
    maxScore: Number(row.max_score || 10),
    correctCount: Number(row.correct_count || 0),
    wrongCount: Number(row.wrong_count || 0),
    unansweredCount: Number(row.unanswered_count || 0),
    totalQuestions: Number(row.total_questions || 0),
    durationSeconds: Number(row.duration_seconds || 0),
    answers: safeJsonParse(row.answers_json, {}),
    review: safeJsonParse(row.review_json, []),
    submittedAt: row.submitted_at,
  };
}

export function createExamSubmission(payload) {
  const submittedAt = new Date().toISOString();
  const stmt = db.prepare(`
    INSERT INTO exam_submissions (
      exam_id, exam_title, user_id, student_name, student_class, student_code,
      score, max_score, correct_count, wrong_count, unanswered_count,
      total_questions, duration_seconds, answers_json, review_json, submitted_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const result = stmt.run(
    String(payload.examId),
    String(payload.examTitle || ''),
    payload.userId ?? null,
    String(payload.studentName || 'Thí sinh'),
    String(payload.studentClass || ''),
    String(payload.studentCode || ''),
    Number(payload.score || 0),
    Number(payload.maxScore || 10),
    Number(payload.correctCount || 0),
    Number(payload.wrongCount || 0),
    Number(payload.unansweredCount || 0),
    Number(payload.totalQuestions || 0),
    Number(payload.durationSeconds || 0),
    JSON.stringify(payload.answers || {}),
    JSON.stringify(payload.review || []),
    submittedAt
  );

  // Increment exam submissions_count if exam exists in SQLite
  db.prepare('UPDATE exams SET submissions_count = submissions_count + 1 WHERE LOWER(id) = LOWER(?)').run(
    String(payload.examId)
  );

  if (payload.userId) {
    recordStudentExamAccess(Number(payload.userId), String(payload.examId));
  }

  return getSubmissionById(Number(result.lastInsertRowid));
}

export function recordStudentExamAccess(userId, examId) {
  const uid = Number(userId);
  const cleanExamId = String(examId || '').trim().toLowerCase();
  if (!Number.isFinite(uid) || !cleanExamId) return;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO student_exam_history (user_id, exam_id, last_accessed_at)
    VALUES (?, ?, ?)
    ON CONFLICT(user_id, exam_id) DO UPDATE SET
      last_accessed_at = excluded.last_accessed_at
  `).run(uid, cleanExamId, now);
}

export function listStudentExamHistoryIds(userId) {
  const uid = Number(userId);
  if (!Number.isFinite(uid)) return [];
  const rows = db
    .prepare(
      `SELECT LOWER(exam_id) AS exam_id, MAX(ts) AS last_ts
       FROM (
         SELECT exam_id, last_accessed_at AS ts FROM student_exam_history WHERE user_id = ?
         UNION ALL
         SELECT exam_id, submitted_at AS ts FROM exam_submissions WHERE user_id = ?
       )
       GROUP BY LOWER(exam_id)
       ORDER BY last_ts DESC`
    )
    .all(uid, uid);
  return rows.map((r) => String(r.exam_id));
}

export function getExamSummaryById(id) {
  const row = db
    .prepare(
      `SELECT id, title, grade, subject, purpose, description, code,
              duration_minutes, attempts_allowed, shuffle_questions, shuffle_options,
              total_questions, by_part_json, part_scores_json, source_type, file_name,
              created_by, created_at, updated_at, submissions_count, status
       FROM exams
       WHERE LOWER(id) = LOWER(?)`
    )
    .get(String(id || '').trim());
  return hydrateExamRow(row, false);
}

export function listSubmissionsByUserId(userId, limit = 40) {
  const uid = Number(userId);
  if (!Number.isFinite(uid)) return [];
  const rows = db
    .prepare(
      `SELECT id, exam_id, exam_title, user_id, student_name, student_class, student_code,
              score, max_score, correct_count, wrong_count, unanswered_count,
              total_questions, duration_seconds, submitted_at
       FROM exam_submissions
       WHERE user_id = ?
       ORDER BY id DESC
       LIMIT ?`
    )
    .all(uid, limit);
  return rows.map(hydrateSubmissionRow);
}

export function getSubmissionById(id) {
  const row = db.prepare('SELECT * FROM exam_submissions WHERE id = ?').get(Number(id));
  return hydrateSubmissionRow(row);
}

export function listSubmissionsByExamId(examId, limit = 50) {
  const rows = db
    .prepare(
      `SELECT id, exam_id, exam_title, user_id, student_name, student_class, student_code,
              score, max_score, correct_count, wrong_count, unanswered_count,
              total_questions, duration_seconds, submitted_at
       FROM exam_submissions
       WHERE LOWER(exam_id) = LOWER(?)
       ORDER BY id DESC
       LIMIT ?`
    )
    .all(String(examId || '').trim(), limit);
  return rows.map(hydrateSubmissionRow);
}

export function listRecentSubmissions(limit = 30) {
  const rows = db
    .prepare(
      `SELECT id, exam_id, exam_title, user_id, student_name, student_class, student_code,
              score, max_score, correct_count, wrong_count, unanswered_count,
              total_questions, duration_seconds, submitted_at
       FROM exam_submissions
       ORDER BY id DESC
       LIMIT ?`
    )
    .all(limit);
  return rows.map(hydrateSubmissionRow);
}

/**
 * Compute ranked leaderboard for an exam, counting ONLY each user's highest score.
 * Tie-breakers: faster completion time (duration_seconds ASC), then earlier submission (id ASC).
 */
export function getExamLeaderboard(examId, limit = 100) {
  const cleanId = String(examId || '').trim();
  if (!cleanId) {
    return { leaderboard: [], totalParticipants: 0, totalSubmissions: 0 };
  }

  const rows = db
    .prepare(
      `SELECT s.id, s.exam_id, s.user_id, s.student_name, s.student_class, s.student_code,
              s.score, s.max_score, s.correct_count, s.total_questions,
              s.duration_seconds, s.submitted_at,
              u.username AS account_username, u.full_name AS account_full_name
       FROM exam_submissions s
       LEFT JOIN users u ON u.id = s.user_id
       WHERE LOWER(s.exam_id) = LOWER(?)
       ORDER BY s.score DESC, s.duration_seconds ASC, s.id ASC`
    )
    .all(cleanId);

  const bestByUser = new Map();
  for (const row of rows) {
    const userKey =
      row.user_id != null
        ? `u:${row.user_id}`
        : `g:${String(row.student_name || 'thí sinh').trim().toLowerCase()}|${String(row.student_class || '').trim().toLowerCase()}`;

    const existing = bestByUser.get(userKey);
    if (!existing) {
      bestByUser.set(userKey, {
        userKey,
        submissionId: Number(row.id),
        userId: row.user_id != null ? Number(row.user_id) : null,
        username: row.account_username || null,
        studentName: String(row.student_name || row.account_full_name || 'Thí sinh'),
        studentClass: String(row.student_class || ''),
        score: Number(row.score || 0),
        maxScore: Number(row.max_score || 10),
        correctCount: Number(row.correct_count || 0),
        totalQuestions: Number(row.total_questions || 0),
        durationSeconds: Number(row.duration_seconds || 0),
        attemptsCount: 1,
        submittedAt: row.submitted_at,
      });
    } else {
      existing.attemptsCount += 1;
      // Rows are already ordered by score DESC, duration_seconds ASC, id ASC,
      // so the first row seen for each userKey is guaranteed to be their best attempt.
    }
  }

  const sorted = Array.from(bestByUser.values()).sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.durationSeconds !== b.durationSeconds) return a.durationSeconds - b.durationSeconds;
    return a.submissionId - b.submissionId;
  });

  const leaderboard = sorted.slice(0, limit).map((entry, idx) => ({
    rank: idx + 1,
    submissionId: entry.submissionId,
    userId: entry.userId,
    username: entry.username,
    studentName: entry.studentName,
    studentClass: entry.studentClass,
    score: entry.score,
    maxScore: entry.maxScore,
    correctCount: entry.correctCount,
    totalQuestions: entry.totalQuestions,
    durationSeconds: entry.durationSeconds,
    attemptsCount: entry.attemptsCount,
    submittedAt: entry.submittedAt,
  }));

  return {
    leaderboard,
    totalParticipants: sorted.length,
    totalSubmissions: rows.length,
  };
}

/**
 * Record a donation event in SQLite for internal tracking (not exposed publicly on the site).
 */
export function createDonationRecord({
  userId = null,
  donorName = 'Ẩn danh',
  amount = 0,
  tierId = 'custom',
  transferNote = '',
  bankName = '',
  message = '',
}) {
  const createdAt = new Date().toISOString();
  const result = db
    .prepare(
      `INSERT INTO donations (
        user_id, donor_name, amount, tier_id, transfer_note, bank_name, message, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'recorded', ?)`
    )
    .run(
      userId ?? null,
      String(donorName || 'Ẩn danh').trim(),
      Math.max(0, Math.round(Number(amount) || 0)),
      String(tierId || 'custom'),
      String(transferNote || '').trim(),
      String(bankName || '').trim(),
      String(message || '').trim(),
      createdAt
    );
  return {
    id: Number(result.lastInsertRowid),
    createdAt,
  };
}

// ---------- Admin System Management & Database Inspector Helpers ----------

export function getAdminOverview() {
  let dbSizeBytes = 0;
  try {
    dbSizeBytes = fs.statSync(DB_PATH).size;
  } catch {
    dbSizeBytes = 0;
  }

  const sqliteVersionRow = db.prepare('SELECT sqlite_version() AS v').get();
  const userCounts = db
    .prepare(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN role = 'teacher' THEN 1 ELSE 0 END) AS teachers,
         SUM(CASE WHEN role = 'student' THEN 1 ELSE 0 END) AS students,
         SUM(CASE WHEN role = 'admin' THEN 1 ELSE 0 END) AS admins
       FROM users`
    )
    .get();
  const examCount = db.prepare('SELECT COUNT(*) AS c FROM exams').get()?.c ?? 0;
  const submissionCount = db.prepare('SELECT COUNT(*) AS c FROM exam_submissions').get()?.c ?? 0;
  const loginLogCount = db.prepare('SELECT COUNT(*) AS c FROM login_logs').get()?.c ?? 0;
  const donationAgg = db
    .prepare('SELECT COUNT(*) AS c, COALESCE(SUM(amount), 0) AS total_amount FROM donations')
    .get();
  const historyCount = db.prepare('SELECT COUNT(*) AS c FROM student_exam_history').get()?.c ?? 0;

  return {
    system: {
      dbPath: DB_PATH,
      dbSizeBytes,
      sqliteVersion: sqliteVersionRow?.v || 'unknown',
      nodeVersion: process.version,
      platform: process.platform,
      uptimeSeconds: Math.floor(process.uptime()),
      memoryRssMb: Math.round((process.memoryUsage().rss / (1024 * 1024)) * 10) / 10,
    },
    counts: {
      usersTotal: Number(userCounts?.total || 0),
      teachers: Number(userCounts?.teachers || 0),
      students: Number(userCounts?.students || 0),
      admins: Number(userCounts?.admins || 0),
      exams: Number(examCount),
      submissions: Number(submissionCount),
      loginLogs: Number(loginLogCount),
      donations: Number(donationAgg?.c || 0),
      donationsTotalAmount: Number(donationAgg?.total_amount || 0),
      studentHistory: Number(historyCount),
    },
  };
}

export function listAllUsersForAdmin() {
  const rows = db
    .prepare(
      `SELECT u.*,
              (SELECT COUNT(*) FROM exam_submissions s WHERE s.user_id = u.id) AS submissions_count,
              (SELECT COUNT(*) FROM login_logs l WHERE l.user_id = u.id) AS logins_count
       FROM users u
       ORDER BY CASE WHEN u.role = 'admin' THEN 0 ELSE 1 END, u.id DESC`
    )
    .all();
  return rows.map((row) => ({
    ...sanitizeUser(row),
    submissionsCount: Number(row.submissions_count || 0),
    loginsCount: Number(row.logins_count || 0),
  }));
}

export function updateUserRoleByAdmin(userId, nextRole) {
  const target = findUserById(Number(userId));
  if (!target) return { error: 'Không tìm thấy tài khoản.' };
  if (target.role === 'admin' || target.username.toLowerCase() === 'admin') {
    return { error: 'Không thể thay đổi vai trò của tài khoản quản trị viên gốc.' };
  }
  const safeRole = nextRole === 'teacher' ? 'teacher' : 'student';
  db.prepare('UPDATE users SET role = ? WHERE id = ?').run(safeRole, target.id);
  return { user: sanitizeUser(findUserById(target.id)) };
}

export function deleteUserByAdmin(userId) {
  const target = findUserById(Number(userId));
  if (!target) return { error: 'Không tìm thấy tài khoản.' };
  if (target.role === 'admin' || target.username.toLowerCase() === 'admin') {
    return { error: 'Không thể xóa tài khoản quản trị viên gốc.' };
  }
  db.prepare('DELETE FROM users WHERE id = ?').run(target.id);
  return { ok: true, id: target.id };
}

export function deleteSubmissionById(submissionId) {
  const existing = db.prepare('SELECT id, exam_id FROM exam_submissions WHERE id = ?').get(Number(submissionId));
  if (!existing) return false;
  db.prepare('DELETE FROM exam_submissions WHERE id = ?').run(existing.id);
  db.prepare(
    'UPDATE exams SET submissions_count = MAX(0, submissions_count - 1) WHERE LOWER(id) = LOWER(?)'
  ).run(String(existing.exam_id));
  return true;
}

export function listAllDonations(limit = 150) {
  const rows = db
    .prepare(
      `SELECT d.*, u.username AS account_username
       FROM donations d
       LEFT JOIN users u ON u.id = d.user_id
       ORDER BY d.id DESC
       LIMIT ?`
    )
    .all(limit);
  const totalAmount = db.prepare('SELECT COALESCE(SUM(amount), 0) AS s FROM donations').get()?.s ?? 0;
  return {
    donations: rows.map((r) => ({
      id: Number(r.id),
      userId: r.user_id != null ? Number(r.user_id) : null,
      username: r.account_username || null,
      donorName: r.donor_name,
      amount: Number(r.amount || 0),
      tierId: r.tier_id,
      transferNote: r.transfer_note,
      bankName: r.bank_name,
      message: r.message || '',
      status: r.status || 'recorded',
      createdAt: r.created_at,
    })),
    totalAmount: Number(totalAmount),
  };
}

export function listAllLoginLogs(limit = 150) {
  const rows = db
    .prepare(
      `SELECT id, user_id, username, provider, status, ip_address, user_agent, logged_in_at
       FROM login_logs
       ORDER BY id DESC
       LIMIT ?`
    )
    .all(limit);
  return rows.map((r) => ({
    id: Number(r.id),
    userId: r.user_id != null ? Number(r.user_id) : null,
    username: r.username,
    provider: r.provider,
    status: r.status,
    ipAddress: r.ip_address || '',
    userAgent: r.user_agent || '',
    loggedInAt: r.logged_in_at,
  }));
}

export function listDatabaseTables() {
  const tables = db
    .prepare(
      `SELECT name FROM sqlite_master
       WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
       ORDER BY name ASC`
    )
    .all();

  return tables.map((t) => {
    const safeName = String(t.name);
    const countRow = db.prepare(`SELECT COUNT(*) AS c FROM "${safeName}"`).get();
    const cols = db.prepare(`PRAGMA table_info("${safeName}")`).all();
    return {
      name: safeName,
      rowCount: Number(countRow?.c || 0),
      columns: cols.map((c) => ({
        cid: Number(c.cid),
        name: String(c.name),
        type: String(c.type || 'TEXT'),
        notnull: Boolean(c.notnull),
        pk: Boolean(c.pk),
      })),
    };
  });
}

export function inspectDatabaseTable(tableName, limit = 100, offset = 0) {
  const validTables = listDatabaseTables();
  const target = validTables.find((t) => t.name === tableName);
  if (!target) return null;

  const safeLimit = Math.min(200, Math.max(1, Number(limit) || 100));
  const safeOffset = Math.max(0, Number(offset) || 0);

  const hasIdCol = target.columns.some((c) => c.name === 'id');
  const orderClause = hasIdCol ? 'ORDER BY id DESC' : '';
  const rawRows = db
    .prepare(`SELECT * FROM "${target.name}" ${orderClause} LIMIT ? OFFSET ?`)
    .all(safeLimit, safeOffset);

  const rows = rawRows.map((row) => {
    const clean = {};
    for (const [k, v] of Object.entries(row)) {
      if (k === 'password_hash') {
        clean[k] = v ? '•••••••• (scrypt)' : null;
      } else if (typeof v === 'string' && v.length > 360) {
        clean[k] = `${v.slice(0, 360)}… (${v.length} ký tự)`;
      } else {
        clean[k] = v;
      }
    }
    return clean;
  });

  return {
    table: target.name,
    rowCount: target.rowCount,
    columns: target.columns,
    rows,
    limit: safeLimit,
    offset: safeOffset,
  };
}
