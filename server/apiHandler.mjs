import {
  DB_PATH,
  createDonationRecord,
  createExamSubmission,
  createUser,
  deleteExamById,
  deleteSubmissionById,
  deleteUserByAdmin,
  findUserByGoogleSub,
  findUserById,
  findUserByUsername,
  getAdminOverview,
  getExamById,
  getExamLeaderboard,
  getExamSummaryById,
  getLoginLogsByUserId,
  getSubmissionById,
  inspectDatabaseTable,
  listAllDonations,
  listAllLoginLogs,
  listAllUsersForAdmin,
  listDatabaseTables,
  listExams,
  listRecentSubmissions,
  listStudentExamHistoryIds,
  listSubmissionsByExamId,
  listSubmissionsByUserId,
  recordLoginLog,
  recordStudentExamAccess,
  sanitizeUser,
  updateUserGoogleLink,
  updateUserPassword,
  updateUserProfile,
  updateUserRoleByAdmin,
  upsertExam,
} from './db.mjs';
import {
  hashPassword,
  signToken,
  verifyGoogleIdToken,
  verifyPassword,
  verifyToken,
} from './auth.mjs';
import { parseDocxExam } from './docxParser.mjs';
import { parsePdfExam } from './pdfParser.mjs';
import { generateSampleDocxBuffer } from './sampleDocx.mjs';

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB

function readBinaryBody(req, maxBytes = MAX_UPLOAD_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('File tải lên vượt quá giới hạn 20MB.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-File-Name',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req, maxBytes = 25 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Payload quá lớn'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('JSON không hợp lệ'));
      }
    });
    req.on('error', reject);
  });
}

function getClientMeta(req) {
  const forwarded = req.headers['x-forwarded-for'];
  const ipAddress =
    typeof forwarded === 'string'
      ? forwarded.split(',')[0].trim()
      : req.socket?.remoteAddress || '127.0.0.1';
  const userAgent = String(req.headers['user-agent'] || 'unknown');
  return { ipAddress, userAgent };
}

function getAuthenticatedUser(req) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const payload = verifyToken(token);
  if (!payload?.userId) return null;
  return findUserById(payload.userId);
}

/**
 * Shared HTTP handler for all /api/* auth routes.
 * Works both inside Vite's dev middleware and in standalone server/index.mjs.
 */
export async function handleApiRequest(req, res, options = {}) {
  const googleClientId =
    options.googleClientId ||
    process.env.GOOGLE_CLIENT_ID ||
    process.env.VITE_GOOGLE_CLIENT_ID ||
    '';

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-File-Name',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    });
    res.end();
    return true;
  }

  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  if (!url.pathname.startsWith('/api/')) {
    return false;
  }

  const { ipAddress, userAgent } = getClientMeta(req);

  try {
    // Health check
    if (req.method === 'GET' && url.pathname === '/api/health') {
      sendJson(res, 200, { ok: true, dbPath: DB_PATH, googleOAuthConfigured: Boolean(googleClientId) });
      return true;
    }

    // Register
    if (req.method === 'POST' && url.pathname === '/api/auth/register') {
      const body = await readJsonBody(req);
      const username = String(body.username || '').trim();
      const password = String(body.password || '');
      const fullName = String(body.fullName || username).trim();
      const role = body.role === 'teacher' ? 'teacher' : 'student';

      if (username.length < 3) {
        sendJson(res, 400, { error: 'Tên đăng nhập phải có ít nhất 3 ký tự.' });
        return true;
      }
      if (password.length < 6) {
        sendJson(res, 400, { error: 'Mật khẩu phải có ít nhất 6 ký tự.' });
        return true;
      }
      if (findUserByUsername(username)) {
        sendJson(res, 409, { error: 'Tên đăng nhập này đã tồn tại trong hệ thống.' });
        return true;
      }

      const passwordHash = hashPassword(password);
      const user = createUser({
        username,
        passwordHash,
        fullName,
        role,
        provider: 'local',
        email: username.includes('@') ? username : null,
      });

      recordLoginLog({
        userId: user.id,
        username: user.username,
        provider: 'local',
        status: 'success',
        ipAddress,
        userAgent,
      });

      const token = signToken({ userId: user.id, username: user.username, role: user.role });
      sendJson(res, 201, { token, user: sanitizeUser(user) });
      return true;
    }

    // Login
    if (req.method === 'POST' && url.pathname === '/api/auth/login') {
      const body = await readJsonBody(req);
      const username = String(body.username || '').trim();
      const password = String(body.password || '');
      const requestedRole = body.role === 'teacher' ? 'teacher' : body.role === 'student' ? 'student' : null;

      if (!username || !password) {
        sendJson(res, 400, { error: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.' });
        return true;
      }

      const user = findUserByUsername(username);
      const isPasswordValid = Boolean(
        user && user.password_hash && verifyPassword(password, user.password_hash)
      );
      // Admin account is allowed to sign in from BOTH Student and Teacher tabs
      const isRoleAllowed =
        !requestedRole || (user && (user.role === requestedRole || user.role === 'admin'));

      if (!user || !isPasswordValid || !isRoleAllowed) {
        recordLoginLog({
          userId: user ? user.id : null,
          username: user ? user.username : username,
          provider: 'local',
          status: 'failed',
          ipAddress,
          userAgent,
        });
        sendJson(res, 401, { error: 'Tên đăng nhập hoặc mật khẩu không chính xác.' });
        return true;
      }

      recordLoginLog({
        userId: user.id,
        username: user.username,
        provider: 'local',
        status: 'success',
        ipAddress,
        userAgent,
      });

      const token = signToken({ userId: user.id, username: user.username, role: user.role });
      sendJson(res, 200, { token, user: sanitizeUser(user) });
      return true;
    }

    // Google OAuth Login / Register
    if (req.method === 'POST' && url.pathname === '/api/auth/google') {
      const body = await readJsonBody(req);
      const role = body.role === 'teacher' ? 'teacher' : 'student';
      let googleProfile;

      if (body.credential) {
        googleProfile = await verifyGoogleIdToken(String(body.credential), googleClientId);
      } else if (body.devGoogleAccount?.email) {
        if (googleClientId) {
          sendJson(res, 400, { error: 'Vui lòng đăng nhập qua nút Google OAuth chính thức.' });
          return true;
        }
        const email = String(body.devGoogleAccount.email).trim().toLowerCase();
        if (!email.includes('@')) {
          sendJson(res, 400, { error: 'Email Google không hợp lệ.' });
          return true;
        }
        googleProfile = {
          sub: `local-google:${email}`,
          email,
          name: String(body.devGoogleAccount.name || email.split('@')[0]).trim(),
          picture: null,
        };
      } else {
        sendJson(res, 400, { error: 'Thiếu thông tin xác thực Google.' });
        return true;
      }

      let user = findUserByGoogleSub(googleProfile.sub) || findUserByUsername(googleProfile.email);
      if (!user) {
        user = createUser({
          username: googleProfile.email,
          passwordHash: null,
          fullName: googleProfile.name,
          role,
          provider: 'google',
          googleSub: googleProfile.sub,
          email: googleProfile.email,
          avatarUrl: googleProfile.picture,
        });
      } else {
        if (user.role !== role) {
          recordLoginLog({
            userId: user.id,
            username: user.username,
            provider: 'google',
            status: 'failed',
            ipAddress,
            userAgent,
          });
          sendJson(res, 401, {
            error: 'Không thể đăng nhập bằng tài khoản Google này. Vui lòng kiểm tra lại thông tin đăng nhập.',
          });
          return true;
        }
        if (!user.google_sub) {
          user = updateUserGoogleLink(user.id, {
            googleSub: googleProfile.sub,
            email: googleProfile.email,
            avatarUrl: googleProfile.picture,
          });
        }
      }

      recordLoginLog({
        userId: user.id,
        username: user.username,
        provider: 'google',
        status: 'success',
        ipAddress,
        userAgent,
      });

      const token = signToken({ userId: user.id, username: user.username, role: user.role });
      sendJson(res, 200, { token, user: sanitizeUser(user) });
      return true;
    }

    // Current user
    if (req.method === 'GET' && url.pathname === '/api/auth/me') {
      const user = getAuthenticatedUser(req);
      if (!user) {
        sendJson(res, 401, { error: 'Phiên đăng nhập không hợp lệ.' });
        return true;
      }
      sendJson(res, 200, { user: sanitizeUser(user) });
      return true;
    }

    // Update current user profile
    if (req.method === 'PUT' && url.pathname === '/api/auth/profile') {
      const user = getAuthenticatedUser(req);
      if (!user) {
        sendJson(res, 401, { error: 'Vui lòng đăng nhập để cập nhật hồ sơ.' });
        return true;
      }
      const body = await readJsonBody(req);
      const fullName = String(body.fullName || '').trim();
      if (fullName.length < 2) {
        sendJson(res, 400, { error: 'Họ và tên phải có ít nhất 2 ký tự.' });
        return true;
      }
      const email = String(body.email || '').trim();
      if (email && !email.includes('@')) {
        sendJson(res, 400, { error: 'Địa chỉ email không hợp lệ.' });
        return true;
      }
      const updated = updateUserProfile(user.id, {
        fullName,
        email: email || null,
        school: String(body.school || '').trim(),
        phone: String(body.phone || '').trim(),
        bio: String(body.bio || '').trim(),
        avatarUrl: body.avatarUrl !== undefined ? body.avatarUrl : undefined,
      });
      sendJson(res, 200, { user: sanitizeUser(updated) });
      return true;
    }

    // Change password for local accounts
    if (req.method === 'PUT' && url.pathname === '/api/auth/password') {
      const user = getAuthenticatedUser(req);
      if (!user) {
        sendJson(res, 401, { error: 'Vui lòng đăng nhập để đổi mật khẩu.' });
        return true;
      }
      if (!user.password_hash) {
        sendJson(res, 400, { error: 'Tài khoản Google không sử dụng mật khẩu nội bộ.' });
        return true;
      }
      const body = await readJsonBody(req);
      const currentPassword = String(body.currentPassword || '');
      const newPassword = String(body.newPassword || '');
      if (!verifyPassword(currentPassword, user.password_hash)) {
        sendJson(res, 400, { error: 'Mật khẩu hiện tại không chính xác.' });
        return true;
      }
      if (newPassword.length < 6) {
        sendJson(res, 400, { error: 'Mật khẩu mới phải có ít nhất 6 ký tự.' });
        return true;
      }
      updateUserPassword(user.id, hashPassword(newPassword));
      sendJson(res, 200, { ok: true });
      return true;
    }

    // Login logs for current user
    if (req.method === 'GET' && url.pathname === '/api/auth/logs') {
      const user = getAuthenticatedUser(req);
      if (!user) {
        sendJson(res, 401, { error: 'Vui lòng đăng nhập để xem lịch sử đăng nhập.' });
        return true;
      }
      const logs = getLoginLogsByUserId(user.id, 30);
      sendJson(res, 200, { logs });
      return true;
    }

    // Download sample .docx template
    if (req.method === 'GET' && url.pathname === '/api/exams/sample-docx') {
      const buffer = await generateSampleDocxBuffer();
      res.writeHead(200, {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'Content-Disposition': 'attachment; filename="de-thi-mau-thpt-2026.docx"',
        'Content-Length': buffer.length,
        'Access-Control-Allow-Origin': '*',
      });
      res.end(buffer);
      return true;
    }

    // Parse uploaded .docx exam (pure OOXML + FSM, no AI API)
    if (req.method === 'POST' && url.pathname === '/api/exams/parse-docx') {
      const contentType = String(req.headers['content-type'] || '').toLowerCase();
      let buffer;
      let fileName = 'de-thi.docx';

      if (contentType.includes('application/json')) {
        const body = await readJsonBody(req);
        if (!body.base64) {
          sendJson(res, 400, { error: 'Thiếu dữ liệu file .docx (base64).' });
          return true;
        }
        fileName = String(body.fileName || 'de-thi.docx');
        buffer = Buffer.from(String(body.base64), 'base64');
      } else {
        const headerName = req.headers['x-file-name'];
        if (typeof headerName === 'string' && headerName.trim()) {
          try {
            fileName = decodeURIComponent(headerName.trim());
          } catch {
            fileName = headerName.trim();
          }
        }
        buffer = await readBinaryBody(req, MAX_UPLOAD_BYTES);
      }

      if (!buffer || buffer.length < 4) {
        sendJson(res, 400, { error: 'File tải lên bị rỗng.' });
        return true;
      }
      // Verify ZIP/DOCX magic signature "PK" (0x50 0x4B)
      if (buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
        sendJson(res, 400, {
          error: 'Định dạng không hợp lệ. Vui lòng tải lên file Word định dạng .docx (không hỗ trợ .doc cũ).',
        });
        return true;
      }

      const parsed = await parseDocxExam(buffer, fileName);
      sendJson(res, 200, parsed);
      return true;
    }

    // Parse uploaded .pdf exam (pure pdfjs-dist + FSM, no AI API)
    if (req.method === 'POST' && url.pathname === '/api/exams/parse-pdf') {
      const contentType = String(req.headers['content-type'] || '').toLowerCase();
      let buffer;
      let fileName = 'de-thi.pdf';

      if (contentType.includes('application/json')) {
        const body = await readJsonBody(req);
        if (!body.base64) {
          sendJson(res, 400, { error: 'Thiếu dữ liệu file .pdf (base64).' });
          return true;
        }
        fileName = String(body.fileName || 'de-thi.pdf');
        buffer = Buffer.from(String(body.base64), 'base64');
      } else {
        const headerName = req.headers['x-file-name'];
        if (typeof headerName === 'string' && headerName.trim()) {
          try {
            fileName = decodeURIComponent(headerName.trim());
          } catch {
            fileName = headerName.trim();
          }
        }
        buffer = await readBinaryBody(req, MAX_UPLOAD_BYTES);
      }

      if (!buffer || buffer.length < 5) {
        sendJson(res, 400, { error: 'File PDF tải lên bị rỗng.' });
        return true;
      }
      // Verify PDF magic signature "%PDF" (0x25 0x50 0x44 0x46)
      if (buffer[0] !== 0x25 || buffer[1] !== 0x50 || buffer[2] !== 0x44 || buffer[3] !== 0x46) {
        sendJson(res, 400, {
          error: 'Định dạng không hợp lệ. Vui lòng tải lên file .pdf hợp lệ.',
        });
        return true;
      }

      const parsed = await parsePdfExam(buffer, fileName);
      sendJson(res, 200, parsed);
      return true;
    }

    // ---------- Admin-Only System Management & Database Explorer APIs ----------
    if (url.pathname.startsWith('/api/admin/')) {
      const adminUser = getAuthenticatedUser(req);
      if (!adminUser || adminUser.role !== 'admin') {
        sendJson(res, 403, { error: 'Bạn không có quyền quản trị viên để truy cập mục này.' });
        return true;
      }

      if (req.method === 'GET' && url.pathname === '/api/admin/overview') {
        sendJson(res, 200, getAdminOverview());
        return true;
      }

      if (req.method === 'GET' && url.pathname === '/api/admin/users') {
        sendJson(res, 200, { users: listAllUsersForAdmin() });
        return true;
      }

      const adminUserRoleMatch = url.pathname.match(/^\/api\/admin\/users\/(\d+)\/role$/);
      if (req.method === 'PUT' && adminUserRoleMatch) {
        const body = await readJsonBody(req);
        const result = updateUserRoleByAdmin(Number(adminUserRoleMatch[1]), body.role);
        if (result.error) {
          sendJson(res, 400, { error: result.error });
          return true;
        }
        sendJson(res, 200, { user: result.user });
        return true;
      }

      const adminUserDeleteMatch = url.pathname.match(/^\/api\/admin\/users\/(\d+)$/);
      if (req.method === 'DELETE' && adminUserDeleteMatch) {
        const result = deleteUserByAdmin(Number(adminUserDeleteMatch[1]));
        if (result.error) {
          sendJson(res, 400, { error: result.error });
          return true;
        }
        sendJson(res, 200, result);
        return true;
      }

      if (req.method === 'GET' && url.pathname === '/api/admin/exams') {
        sendJson(res, 200, { exams: listExams() });
        return true;
      }

      if (req.method === 'GET' && url.pathname === '/api/admin/submissions') {
        sendJson(res, 200, { submissions: listRecentSubmissions(150) });
        return true;
      }

      const adminSubDeleteMatch = url.pathname.match(/^\/api\/admin\/submissions\/(\d+)$/);
      if (req.method === 'DELETE' && adminSubDeleteMatch) {
        const ok = deleteSubmissionById(Number(adminSubDeleteMatch[1]));
        sendJson(res, ok ? 200 : 404, ok ? { ok: true } : { error: 'Không tìm thấy bài nộp.' });
        return true;
      }

      if (req.method === 'GET' && url.pathname === '/api/admin/donations') {
        sendJson(res, 200, listAllDonations(150));
        return true;
      }

      if (req.method === 'GET' && url.pathname === '/api/admin/logs') {
        sendJson(res, 200, { logs: listAllLoginLogs(150) });
        return true;
      }

      if (req.method === 'GET' && url.pathname === '/api/admin/database/tables') {
        sendJson(res, 200, { tables: listDatabaseTables(), dbPath: DB_PATH });
        return true;
      }

      const dbTableMatch = url.pathname.match(/^\/api\/admin\/database\/table\/([^/]+)$/);
      if (req.method === 'GET' && dbTableMatch) {
        const tableName = decodeURIComponent(dbTableMatch[1]);
        const limit = Number(url.searchParams.get('limit') || 100);
        const offset = Number(url.searchParams.get('offset') || 0);
        const inspected = inspectDatabaseTable(tableName, limit, offset);
        if (!inspected) {
          sendJson(res, 404, { error: `Bảng "${tableName}" không tồn tại trong database.` });
          return true;
        }
        sendJson(res, 200, inspected);
        return true;
      }

      sendJson(res, 404, { error: 'Admin endpoint không tồn tại.' });
      return true;
    }

    // Record a donation entry into SQLite (stored internally only, never listed publicly)
    if (req.method === 'POST' && url.pathname === '/api/donations') {
      const body = await readJsonBody(req);
      const user = getAuthenticatedUser(req);
      const amount = Math.max(0, Math.round(Number(body.amount) || 0));
      if (amount < 1000) {
        sendJson(res, 400, { error: 'Số tiền ủng hộ phải từ 1.000đ trở lên.' });
        return true;
      }
      const saved = createDonationRecord({
        userId: user?.id ?? null,
        donorName: body.donorName || user?.full_name || 'Người ủng hộ',
        amount,
        tierId: body.tierId || 'custom',
        transferNote: body.transferNote || '',
        bankName: body.bankName || '',
        message: body.message || '',
      });
      sendJson(res, 201, { ok: true, donationId: saved.id, createdAt: saved.createdAt });
      return true;
    }

    // List all exams stored in SQLite
    if (req.method === 'GET' && url.pathname === '/api/exams') {
      const exams = listExams();
      sendJson(res, 200, { exams });
      return true;
    }

    // Create / Update an exam in SQLite (linked by xxxx-xxxx ID)
    if (req.method === 'POST' && url.pathname === '/api/exams') {
      const body = await readJsonBody(req);
      if (!body?.id || !body?.title) {
        sendJson(res, 400, { error: 'Thiếu ID hoặc tiêu đề đề thi.' });
        return true;
      }
      const user = getAuthenticatedUser(req);
      const saved = upsertExam({
        ...body,
        createdBy: user?.full_name || body.createdBy || 'Giáo viên',
      });
      sendJson(res, 200, { exam: saved });
      return true;
    }

    // Student-specific exam history (only exams joined by ID or submitted by this student)
    if (req.method === 'GET' && url.pathname === '/api/student/exams') {
      const user = getAuthenticatedUser(req);
      if (!user) {
        sendJson(res, 200, { exams: [], historyIds: [] });
        return true;
      }
      const historyIds = listStudentExamHistoryIds(user.id);
      const exams = historyIds.map((id) => getExamSummaryById(id)).filter(Boolean);
      sendJson(res, 200, { exams, historyIds });
      return true;
    }

    // Record that the authenticated student entered/accessed an exam ID
    const studentAccessMatch = url.pathname.match(/^\/api\/student\/exams\/([^/]+)\/access$/);
    if (req.method === 'POST' && studentAccessMatch) {
      const targetExamId = decodeURIComponent(studentAccessMatch[1]).trim().toLowerCase();
      const user = getAuthenticatedUser(req);
      if (user && targetExamId) {
        recordStudentExamAccess(user.id, targetExamId);
      }
      sendJson(res, 200, { ok: true, examId: targetExamId });
      return true;
    }

    // List recent submissions (optional ?examId=xxxx-xxxx or ?mine=1)
    if (req.method === 'GET' && url.pathname === '/api/submissions') {
      const examIdFilter = url.searchParams.get('examId');
      const mineOnly = url.searchParams.get('mine') === '1';
      let submissions;
      if (mineOnly) {
        const user = getAuthenticatedUser(req);
        submissions = user ? listSubmissionsByUserId(user.id, 40) : [];
      } else if (examIdFilter) {
        submissions = listSubmissionsByExamId(examIdFilter, 50);
      } else {
        submissions = listRecentSubmissions(40);
      }
      sendJson(res, 200, { submissions });
      return true;
    }

    // Get single submission by ID (including full answer review)
    const singleSubMatch = url.pathname.match(/^\/api\/submissions\/(\d+)$/);
    if (req.method === 'GET' && singleSubMatch) {
      const submission = getSubmissionById(Number(singleSubMatch[1]));
      if (!submission) {
        sendJson(res, 404, { error: 'Không tìm thấy kết quả bài thi.' });
        return true;
      }
      sendJson(res, 200, { submission });
      return true;
    }

    // Ranked leaderboard for a specific exam (highest score per user): GET /api/exams/:id/leaderboard
    const examLeaderboardMatch = url.pathname.match(/^\/api\/exams\/([^/]+)\/leaderboard$/);
    if (req.method === 'GET' && examLeaderboardMatch) {
      const targetExamId = decodeURIComponent(examLeaderboardMatch[1]);
      const data = getExamLeaderboard(targetExamId, 100);
      sendJson(res, 200, data);
      return true;
    }

    // Exam submissions for a specific exam ID: GET/POST /api/exams/:id/submissions
    const examSubMatch = url.pathname.match(/^\/api\/exams\/([^/]+)\/submissions$/);
    if (examSubMatch) {
      const targetExamId = decodeURIComponent(examSubMatch[1]);
      if (req.method === 'GET') {
        const submissions = listSubmissionsByExamId(targetExamId, 50);
        sendJson(res, 200, { submissions });
        return true;
      }
      if (req.method === 'POST') {
        const body = await readJsonBody(req);
        const user = getAuthenticatedUser(req);
        const savedSub = createExamSubmission({
          ...body,
          examId: targetExamId,
          userId: user?.id ?? body.userId ?? null,
          studentName: body.studentName || user?.full_name || 'Thí sinh',
        });
        sendJson(res, 201, { submission: savedSub });
        return true;
      }
    }

    // Single exam CRUD by xxxx-xxxx ID: GET/DELETE /api/exams/:id
    const singleExamMatch = url.pathname.match(/^\/api\/exams\/([^/]+)$/);
    if (singleExamMatch) {
      const targetExamId = decodeURIComponent(singleExamMatch[1]);
      if (req.method === 'GET') {
        const exam = getExamById(targetExamId);
        if (!exam) {
          sendJson(res, 404, { error: `Không tìm thấy đề thi có mã ID "${targetExamId}".` });
          return true;
        }
        sendJson(res, 200, { exam });
        return true;
      }
      if (req.method === 'DELETE') {
        deleteExamById(targetExamId);
        sendJson(res, 200, { ok: true, id: targetExamId });
        return true;
      }
    }

    sendJson(res, 404, { error: 'Endpoint không tồn tại.' });
    return true;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Lỗi máy chủ nội bộ.';
    sendJson(res, 500, { error: message });
    return true;
  }
}
