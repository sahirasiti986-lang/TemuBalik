import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import {
  ALLOWED_UPLOAD_EXTS,
  ALLOWED_UPLOAD_MIMES,
  CATEGORIES,
  ITEM_STATUSES,
  LOCATIONS,
  MAX_UPLOAD_BYTES,
  PLACEHOLDER_IMAGE,
  PORT,
  REPORT_TYPES,
  TIMEZONE,
  UPLOAD_DIR,
  nowJakartaISO,
} from './server/config.ts';
import { clearExpiredSessions, db, initDatabase, isAdminConfigured } from './server/db.ts';
import {
  contentTypeForFilename,
  detectImageTypeFromBuffer,
  generateOpaqueToken,
  generateTrackingCode,
  hashPassword,
  hashToken,
  resolveSafeUploadPath,
  sanitizeImagePath,
  verifyPassword,
} from './server/security.ts';

dotenv.config();
initDatabase();
clearExpiredSessions();

interface AuthUser {
  id: number;
  name: string;
  email: string;
  phone: string;
  student_id: string;
  role: 'user' | 'admin';
  created_at: string;
}

interface AuthedRequest extends Request {
  user?: AuthUser;
  sessionTokenHash?: string;
}

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const RATE_LIMIT_MAX_ATTEMPTS = 5;

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

// Security headers (iframe-friendly: omit X-Frame-Options)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Resolve optional authenticated user from Authorization Bearer token
function attachUser(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next();
    return;
  }
  const rawToken = authHeader.slice(7).trim();
  if (!rawToken || rawToken.length < 20) {
    next();
    return;
  }
  const tokenHash = hashToken(rawToken);
  const row = db
    .prepare(`
      SELECT u.id, u.name, u.email, u.phone, u.student_id, u.role, u.created_at, s.expires_at
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ?
    `)
    .get(tokenHash) as (AuthUser & { expires_at: number }) | undefined;

  if (!row || row.expires_at < Date.now()) {
    if (row) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    }
    next();
    return;
  }

  req.user = {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    student_id: row.student_id,
    role: row.role,
    created_at: row.created_at,
  };
  req.sessionTokenHash = tokenHash;
  next();
}

app.use(attachUser);

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Silakan masuk terlebih dahulu untuk mengakses fitur ini.' });
    return;
  }
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Silakan masuk sebagai administrator.' });
    return;
  }
  if (req.user.role !== 'admin') {
    res.status(403).json({ error: 'Akses ditolak. Fitur ini khusus administrator TemuBalik.' });
    return;
  }
  next();
}

// CSRF validation for mutating API routes (backed by SQLite so restarts never wipe tokens)
function requireCsrf(req: Request, res: Response, next: NextFunction): void {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }
  const csrfHeader = req.headers['x-csrf-token'];
  const token = Array.isArray(csrfHeader) ? csrfHeader[0] : csrfHeader;
  if (!token || typeof token !== 'string') {
    res.status(403).json({ error: 'Token keamanan (CSRF) tidak valid atau kedaluwarsa. Muat ulang halaman lalu coba lagi.' });
    return;
  }
  const row = db
    .prepare('SELECT expires_at FROM csrf_tokens WHERE token = ?')
    .get(token) as { expires_at: number } | undefined;
  if (!row || row.expires_at < Date.now()) {
    if (row) {
      db.prepare('DELETE FROM csrf_tokens WHERE token = ?').run(token);
    }
    res.status(403).json({ error: 'Token keamanan (CSRF) tidak valid atau kedaluwarsa. Muat ulang halaman lalu coba lagi.' });
    return;
  }
  next();
}

function getClientIp(req: Request): string {
  return (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);
}

function isLoginRateLimited(email: string, ip: string): boolean {
  const since = Date.now() - RATE_LIMIT_WINDOW_MS;
  const row = db
    .prepare(
      'SELECT COUNT(*) as count FROM login_attempts WHERE identifier = ? AND ip = ? AND success = 0 AND attempted_at >= ?'
    )
    .get(email, ip, since) as { count: number };
  return row.count >= RATE_LIMIT_MAX_ATTEMPTS;
}

function recordLoginAttempt(email: string, ip: string, success: boolean): void {
  db.prepare(
    'INSERT INTO login_attempts (identifier, ip, success, attempted_at) VALUES (?, ?, ?, ?)'
  ).run(email, ip, success ? 1 : 0, Date.now());
  if (success) {
    db.prepare('DELETE FROM login_attempts WHERE identifier = ? AND ip = ? AND success = 0').run(
      email,
      ip
    );
  }
}

function createSession(userId: number): { token: string; expiresAt: number } {
  const token = generateOpaqueToken();
  const tokenHash = hashToken(token);
  const expiresAt = Date.now() + SESSION_TTL_MS;
  db.prepare(
    'INSERT INTO sessions (user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)'
  ).run(userId, tokenHash, expiresAt, nowJakartaISO());
  return { token, expiresAt };
}

function toPublicItem(row: Record<string, unknown>, viewer?: AuthUser) {
  const isAdmin = viewer?.role === 'admin';
  const isOwner = viewer && row.reporter_user_id === viewer.id;
  return {
    id: row.id,
    tracking_code: row.tracking_code,
    reporter_name: row.reporter_name,
    reporter_contact: isAdmin || isOwner ? row.reporter_contact : 'Tersedia setelah klaim disetujui',
    report_type: row.report_type,
    title: row.title,
    category: row.category,
    location: row.location,
    incident_date: row.incident_date,
    description: row.description,
    verification_hint: row.verification_hint,
    image_path: sanitizeImagePath(row.image_path as string | null),
    status: row.status,
    moderation_status: row.moderation_status,
    created_at: row.created_at,
    updated_at: row.updated_at,
    is_owner: Boolean(isOwner),
  };
}

// ---------- Validation schemas ----------
const registerSchema = z.object({
  name: z.string().trim().min(2, 'Nama minimal 2 karakter.').max(80, 'Nama maksimal 80 karakter.'),
  email: z.string().trim().toLowerCase().email('Format email tidak valid.').max(120),
  phone: z.string().trim().max(25).optional().default(''),
  student_id: z.string().trim().max(30).optional().default(''),
  password: z.string().min(8, 'Kata sandi minimal 8 karakter.').max(128),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Format email tidak valid.'),
  password: z.string().min(1, 'Kata sandi wajib diisi.'),
});

const createItemSchema = z.object({
  report_type: z.enum(REPORT_TYPES),
  title: z.string().trim().min(4, 'Judul barang minimal 4 karakter.').max(100, 'Judul maksimal 100 karakter.'),
  category: z.enum(CATEGORIES),
  location: z.enum(LOCATIONS),
  incident_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal kejadian harus berformat YYYY-MM-DD.'),
  description: z.string().trim().min(10, 'Deskripsi minimal 10 karakter.').max(1200, 'Deskripsi maksimal 1200 karakter.'),
  verification_hint: z.string().trim().max(300).optional().default(''),
  reporter_contact: z.string().trim().min(5, 'Kontak pelapor minimal 5 karakter.').max(120),
  image_path: z.string().trim().nullable().optional(),
});

const createClaimSchema = z.object({
  claimant_contact: z.string().trim().min(5, 'Nomor telepon/kontak minimal 5 karakter.').max(120),
  proof_description: z.string().trim().min(15, 'Uraian bukti kepemilikan minimal 15 karakter.').max(1000),
  secret_detail: z.string().trim().min(4, 'Ciri khusus barang minimal 4 karakter.').max(400),
});

const moderateSchema = z.object({
  moderation_status: z.enum(['disetujui', 'ditolak']),
  note: z.string().trim().max(400).optional().default(''),
});

const updateStatusSchema = z.object({
  status: z.enum(ITEM_STATUSES),
  note: z.string().trim().max(400).optional().default(''),
});

const reviewClaimSchema = z.object({
  decision: z.enum(['disetujui', 'ditolak']),
  admin_note: z.string().trim().max(400).optional().default(''),
  mark_returned: z.boolean().optional().default(true),
});

app.options('/api/*', (_req, res) => {
  res.status(204).end();
});

// ---------- Public metadata & CSRF ----------
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, timezone: TIMEZONE, now: nowJakartaISO() });
});

app.get('/api/csrf', (_req, res) => {
  const token = crypto.randomBytes(24).toString('base64url');
  const expiresAt = Date.now() + 6 * 60 * 60 * 1000;
  db.prepare('DELETE FROM csrf_tokens WHERE expires_at < ?').run(Date.now());
  db.prepare('INSERT OR REPLACE INTO csrf_tokens (token, expires_at) VALUES (?, ?)').run(token, expiresAt);
  res.json({ csrfToken: token });
});

app.get('/api/meta', (_req, res) => {
  res.json({
    timezone: TIMEZONE,
    categories: CATEGORIES,
    locations: LOCATIONS,
    reportTypes: REPORT_TYPES,
    itemStatuses: ITEM_STATUSES,
    placeholderImage: PLACEHOLDER_IMAGE,
    maxUploadBytes: MAX_UPLOAD_BYTES,
    adminConfigured: isAdminConfigured(),
  });
});

// Apply CSRF protection to all state-changing routes below
app.use('/api', requireCsrf);

// ---------- Authentication ----------
app.post('/api/auth/setup-admin', (req: AuthedRequest, res) => {
  if (isAdminConfigured() || Boolean(process.env.ADMIN_PASSWORD?.trim())) {
    res.status(409).json({ error: 'Akun administrator sudah aktif dan tidak dapat dibuat ulang melalui bootstrap.' });
    return;
  }

  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data tidak valid.' });
    return;
  }

  const { name, email, phone, student_id, password } = parsed.data;
  const now = nowJakartaISO();
  const passwordHash = hashPassword(password);

  try {
    const result = db
      .prepare(
        'INSERT INTO users (name, email, phone, student_id, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
      .run(name, email, phone, student_id || 'ADM-001', passwordHash, 'admin', now);

    const userId = Number(result.lastInsertRowid);
    const { token, expiresAt } = createSession(userId);
    const user: AuthUser = {
      id: userId,
      name,
      email,
      phone,
      student_id: student_id || 'ADM-001',
      role: 'admin',
      created_at: now,
    };
    res.status(201).json({ token, expiresAt, user });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : '';
    if (message.includes('UNIQUE')) {
      res.status(409).json({ error: 'Email tersebut sudah terdaftar.' });
      return;
    }
    res.status(500).json({ error: 'Gagal mengaktifkan akun administrator.' });
  }
});

app.post('/api/auth/register', (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data pendaftaran tidak valid.' });
    return;
  }
  const { name, email, phone, student_id, password } = parsed.data;
  const existing = db.prepare('SELECT id FROM users WHERE lower(email) = ?').get(email);
  if (existing) {
    res.status(409).json({ error: 'Email sudah terdaftar. Silakan gunakan email lain atau masuk.' });
    return;
  }
  const now = nowJakartaISO();
  const passwordHash = hashPassword(password);
  const result = db
    .prepare(
      'INSERT INTO users (name, email, phone, student_id, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    .run(name, email, phone, student_id, passwordHash, 'user', now);

  const userId = Number(result.lastInsertRowid);
  const { token, expiresAt } = createSession(userId);
  res.status(201).json({
    token,
    expiresAt,
    user: { id: userId, name, email, phone, student_id, role: 'user', created_at: now },
  });
});

app.post('/api/auth/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Email dan kata sandi wajib diisi.' });
    return;
  }

  const { email, password } = parsed.data;
  const ip = getClientIp(req);

  if (isLoginRateLimited(email, ip)) {
    res.setHeader('Retry-After', String(Math.ceil(RATE_LIMIT_WINDOW_MS / 1000)));
    res.status(429).json({
      error: 'Terlalu banyak percobaan masuk yang gagal. Demi keamanan, tunggu 15 menit sebelum mencoba lagi.',
    });
    return;
  }

  const userRow = db
    .prepare('SELECT id, name, email, phone, student_id, password_hash, role, created_at FROM users WHERE lower(email) = ?')
    .get(email) as (AuthUser & { password_hash: string }) | undefined;

  if (!userRow || !verifyPassword(password, userRow.password_hash)) {
    recordLoginAttempt(email, ip, false);
    res.status(401).json({ error: 'Email atau kata sandi tidak sesuai.' });
    return;
  }

  recordLoginAttempt(email, ip, true);
  const { token, expiresAt } = createSession(userRow.id);
  res.json({
    token,
    expiresAt,
    user: {
      id: userRow.id,
      name: userRow.name,
      email: userRow.email,
      phone: userRow.phone,
      student_id: userRow.student_id,
      role: userRow.role,
      created_at: userRow.created_at,
    },
  });
});

app.post('/api/auth/logout', (req: AuthedRequest, res) => {
  if (req.sessionTokenHash) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(req.sessionTokenHash);
  }
  res.json({ ok: true });
});

app.get('/api/auth/me', (req: AuthedRequest, res) => {
  res.json({ user: req.user ?? null, adminConfigured: isAdminConfigured() });
});

// ---------- Uploads (strict validation + isolated storage) ----------
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
});

app.post('/api/uploads', requireAuth, (req: AuthedRequest, res) => {
  upload.single('photo')(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(400).json({ error: 'Ukuran file melebihi batas maksimal 2 MB.' });
        return;
      }
      res.status(400).json({ error: 'Gagal memproses unggahan file.' });
      return;
    }
    if (err) {
      res.status(400).json({ error: 'Format unggahan tidak valid.' });
      return;
    }

    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Tidak ada file gambar yang dipilih.' });
      return;
    }

    const ext = path.extname(file.originalname).toLowerCase();
    if (!(ALLOWED_UPLOAD_EXTS as readonly string[]).includes(ext)) {
      res.status(400).json({
        error: 'Ekstensi file tidak diizinkan. Gunakan hanya JPG, JPEG, PNG, atau WEBP.',
      });
      return;
    }

    if (!(ALLOWED_UPLOAD_MIMES as readonly string[]).includes(file.mimetype)) {
      res.status(400).json({
        error: 'Tipe MIME file tidak valid. Hanya gambar JPG, PNG, atau WEBP yang diperbolehkan.',
      });
      return;
    }

    const detected = detectImageTypeFromBuffer(file.buffer);
    if (!detected) {
      res.status(400).json({
        error: 'Isi file tidak dikenali sebagai gambar asli (validasi magic byte gagal).',
      });
      return;
    }

    const filename = `${crypto.randomUUID()}${detected.ext}`;
    const safeTarget = resolveSafeUploadPath(filename);
    if (!safeTarget) {
      res.status(500).json({ error: 'Gagal menentukan lokasi penyimpanan gambar.' });
      return;
    }

    try {
      fs.writeFileSync(safeTarget, file.buffer, { flag: 'wx' });
      res.status(201).json({
        image_path: `/api/uploads/${filename}`,
        filename,
        mime: detected.mime,
        size: file.size,
      });
    } catch {
      res.status(500).json({ error: 'Gagal menyimpan file gambar di server.' });
    }
  });
});

app.get('/api/uploads/:filename', (req, res) => {
  const safePath = resolveSafeUploadPath(req.params.filename);
  if (!safePath || !fs.existsSync(safePath)) {
    res.status(404).json({ error: 'File gambar tidak ditemukan.' });
    return;
  }
  res.setHeader('Content-Type', contentTypeForFilename(req.params.filename));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', 'inline');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.sendFile(safePath);
});

// ---------- Public stats & catalog ----------
app.get('/api/stats', (req: AuthedRequest, res) => {
  const row = db
    .prepare(`
      SELECT
        COUNT(*) as total_published,
        SUM(CASE WHEN report_type = 'hilang' THEN 1 ELSE 0 END) as total_hilang,
        SUM(CASE WHEN report_type = 'ditemukan' THEN 1 ELSE 0 END) as total_ditemukan,
        SUM(CASE WHEN status = 'dalam_klaim' THEN 1 ELSE 0 END) as total_dalam_klaim,
        SUM(CASE WHEN status = 'dikembalikan' THEN 1 ELSE 0 END) as total_dikembalikan
      FROM items
      WHERE moderation_status = 'disetujui'
    `)
    .get() as Record<string, number | null>;

  let pendingModeration = 0;
  let pendingClaims = 0;
  if (req.user?.role === 'admin') {
    const modRow = db
      .prepare("SELECT COUNT(*) as count FROM items WHERE moderation_status = 'menunggu'")
      .get() as { count: number };
    const claimRow = db
      .prepare("SELECT COUNT(*) as count FROM claims WHERE status = 'menunggu'")
      .get() as { count: number };
    pendingModeration = modRow.count;
    pendingClaims = claimRow.count;
  }

  res.json({
    total_published: Number(row.total_published ?? 0),
    total_hilang: Number(row.total_hilang ?? 0),
    total_ditemukan: Number(row.total_ditemukan ?? 0),
    total_dalam_klaim: Number(row.total_dalam_klaim ?? 0),
    total_dikembalikan: Number(row.total_dikembalikan ?? 0),
    ...(req.user?.role === 'admin'
      ? { pending_moderation: pendingModeration, pending_claims: pendingClaims }
      : {}),
  });
});

app.get('/api/items', (req: AuthedRequest, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const type = typeof req.query.type === 'string' ? req.query.type.trim() : '';
  const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
  const location = typeof req.query.location === 'string' ? req.query.location.trim() : '';
  const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';

  const clauses: string[] = ["moderation_status = 'disetujui'"];
  const params: (string | number)[] = [];

  if (q) {
    const like = `%${q}%`;
    clauses.push('(title LIKE ? OR description LIKE ? OR tracking_code LIKE ? OR location LIKE ?)');
    params.push(like, like, like, like);
  }
  if (type && (REPORT_TYPES as readonly string[]).includes(type)) {
    clauses.push('report_type = ?');
    params.push(type);
  }
  if (category && (CATEGORIES as readonly string[]).includes(category)) {
    clauses.push('category = ?');
    params.push(category);
  }
  if (location && (LOCATIONS as readonly string[]).includes(location)) {
    clauses.push('location = ?');
    params.push(location);
  }
  if (status && (ITEM_STATUSES as readonly string[]).includes(status)) {
    clauses.push('status = ?');
    params.push(status);
  }

  const sql = `
    SELECT *
    FROM items
    WHERE ${clauses.join(' AND ')}
    ORDER BY created_at DESC, id DESC
    LIMIT 100
  `;
  const rows = db.prepare(sql).all(...params) as Record<string, unknown>[];
  res.json({ items: rows.map((row) => toPublicItem(row, req.user)) });
});

app.get('/api/items/:idOrCode', (req: AuthedRequest, res) => {
  const raw = req.params.idOrCode.trim();
  const isNumericId = /^\d+$/.test(raw);
  const row = (
    isNumericId
      ? db.prepare('SELECT * FROM items WHERE id = ?').get(Number(raw))
      : db.prepare('SELECT * FROM items WHERE upper(tracking_code) = ?').get(raw.toUpperCase())
  ) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'Laporan barang tidak ditemukan atau ID tidak valid.' });
    return;
  }

  const isAdmin = req.user?.role === 'admin';
  const isOwner = req.user && row.reporter_user_id === req.user.id;
  if (row.moderation_status !== 'disetujui' && !isAdmin && !isOwner) {
    res.status(404).json({ error: 'Laporan barang belum tayang atau tidak tersedia.' });
    return;
  }

  const logs = db
    .prepare(
      'SELECT id, action, from_status, to_status, note, actor_name, created_at FROM status_logs WHERE item_id = ? ORDER BY id ASC'
    )
    .all(Number(row.id)) as Record<string, unknown>[];

  const claimCountRow = db
    .prepare("SELECT COUNT(*) as count FROM claims WHERE item_id = ? AND status IN ('menunggu', 'disetujui')")
    .get(Number(row.id)) as { count: number };

  let userClaim: Record<string, unknown> | null = null;
  if (req.user) {
    const existingClaim = db
      .prepare(
        'SELECT id, claim_code, status, admin_note, created_at, reviewed_at FROM claims WHERE item_id = ? AND claimant_user_id = ? ORDER BY id DESC LIMIT 1'
      )
      .get(Number(row.id), req.user.id) as Record<string, unknown> | undefined;
    userClaim = existingClaim ?? null;
  }

  res.json({
    item: toPublicItem(row, req.user),
    active_claims_count: claimCountRow.count,
    logs,
    user_claim: userClaim,
  });
});

app.post('/api/items', requireAuth, (req: AuthedRequest, res) => {
  const parsed = createItemSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Formulir laporan tidak valid.' });
    return;
  }

  const data = parsed.data;
  const safeImg = data.image_path ? sanitizeImagePath(data.image_path) : null;
  if (data.image_path && !safeImg) {
    res.status(400).json({ error: 'Path gambar tidak valid. Unggah gambar melalui formulir resmi.' });
    return;
  }

  const trackingCode = generateTrackingCode('TB');
  const now = nowJakartaISO();
  const isAdmin = req.user!.role === 'admin';
  const moderationStatus = isAdmin ? 'disetujui' : 'menunggu';

  const result = db
    .prepare(`
      INSERT INTO items (
        tracking_code, reporter_user_id, reporter_name, reporter_contact,
        report_type, title, category, location, incident_date, description,
        verification_hint, image_path, status, moderation_status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'aktif', ?, ?, ?)
    `)
    .run(
      trackingCode,
      req.user!.id,
      req.user!.name,
      data.reporter_contact,
      data.report_type,
      data.title,
      data.category,
      data.location,
      data.incident_date,
      data.description,
      data.verification_hint,
      safeImg,
      moderationStatus,
      now,
      now
    );

  const itemId = Number(result.lastInsertRowid);
  db.prepare(
    'INSERT INTO status_logs (item_id, claim_id, actor_user_id, actor_name, action, from_status, to_status, note, created_at) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    itemId,
    req.user!.id,
    req.user!.name,
    'Laporan dibuat',
    '',
    moderationStatus,
    isAdmin
      ? 'Laporan dibuat oleh admin dan langsung tayang di katalog publik.'
      : 'Menunggu peninjauan moderasi admin sebelum tayang di katalog publik.',
    now
  );

  const created = db.prepare('SELECT * FROM items WHERE id = ?').get(itemId) as Record<string, unknown>;
  res.status(201).json({
    item: toPublicItem(created, req.user),
    message: isAdmin
      ? `Laporan berhasil diterbitkan dengan kode ${trackingCode}.`
      : `Laporan diterima dengan kode ${trackingCode} dan menunggu moderasi admin.`,
  });
});

// ---------- Claims ----------
app.post('/api/items/:id/claims', requireAuth, (req: AuthedRequest, res) => {
  const itemId = Number(req.params.id);
  if (!Number.isInteger(itemId) || itemId <= 0) {
    res.status(400).json({ error: 'ID barang tidak valid.' });
    return;
  }

  const parsed = createClaimSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data pengajuan klaim tidak valid.' });
    return;
  }

  const item = db.prepare('SELECT * FROM items WHERE id = ?').get(itemId) as Record<string, unknown> | undefined;
  if (!item || item.moderation_status !== 'disetujui') {
    res.status(404).json({ error: 'Laporan barang tidak ditemukan atau belum disetujui.' });
    return;
  }
  if (item.status === 'dikembalikan' || item.status === 'ditutup') {
    res.status(409).json({ error: 'Barang ini sudah dikembalikan atau laporan telah ditutup.' });
    return;
  }
  if (item.reporter_user_id === req.user!.id) {
    res.status(400).json({ error: 'Anda tidak dapat mengajukan klaim pada laporan Anda sendiri.' });
    return;
  }

  const duplicate = db
    .prepare("SELECT id, claim_code FROM claims WHERE item_id = ? AND claimant_user_id = ? AND status IN ('menunggu', 'disetujui')")
    .get(itemId, req.user!.id) as { id: number; claim_code: string } | undefined;

  if (duplicate) {
    res.status(409).json({
      error: `Anda sudah memiliki klaim aktif (${duplicate.claim_code}) untuk barang ini. Sistem mencegah klaim ganda.`,
    });
    return;
  }

  const claimCode = generateTrackingCode('KL');
  const now = nowJakartaISO();
  const data = parsed.data;

  try {
    db.exec('BEGIN IMMEDIATE');
    const claimResult = db
      .prepare(`
        INSERT INTO claims (
          claim_code, item_id, claimant_user_id, claimant_name, claimant_contact,
          proof_description, secret_detail, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'menunggu', ?)
      `)
      .run(
        claimCode,
        itemId,
        req.user!.id,
        req.user!.name,
        data.claimant_contact,
        data.proof_description,
        data.secret_detail,
        now
      );

    const claimId = Number(claimResult.lastInsertRowid);
    const prevStatus = String(item.status);
    if (prevStatus === 'aktif') {
      db.prepare("UPDATE items SET status = 'dalam_klaim', updated_at = ? WHERE id = ?").run(now, itemId);
    }

    db.prepare(
      'INSERT INTO status_logs (item_id, claim_id, actor_user_id, actor_name, action, from_status, to_status, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      itemId,
      claimId,
      req.user!.id,
      req.user!.name,
      'Klaim diajukan',
      prevStatus,
      prevStatus === 'aktif' ? 'dalam_klaim' : prevStatus,
      `Pengajuan klaim ${claimCode} menunggu verifikasi admin.`,
      now
    );

    db.exec('COMMIT');
    res.status(201).json({
      claim: {
        id: claimId,
        claim_code: claimCode,
        item_id: itemId,
        status: 'menunggu',
        created_at: now,
      },
      message: `Klaim berhasil dikirim dengan kode pelacakan ${claimCode}.`,
    });
  } catch (err: unknown) {
    db.exec('ROLLBACK');
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('UNIQUE')) {
      res.status(409).json({ error: 'Klaim ganda terdeteksi. Anda sudah mengajukan klaim aktif untuk barang ini.' });
      return;
    }
    res.status(500).json({ error: 'Gagal menyimpan pengajuan klaim.' });
  }
});

// ---------- Public status tracker & personal dashboard ----------
app.get('/api/track/:code', (req, res) => {
  const code = req.params.code.trim().toUpperCase();
  if (!/^(TB|KL)-[A-Z0-9]{8}-[A-Z0-9]{4}$/.test(code)) {
    res.status(400).json({ error: 'Format kode pelacakan tidak valid. Contoh: TB-20261226-KTM1 atau KL-20261229-XXXX.' });
    return;
  }

  if (code.startsWith('KL-')) {
    const claim = db
      .prepare(`
        SELECT c.id, c.claim_code, c.status, c.admin_note, c.created_at, c.reviewed_at,
               i.id as item_id, i.tracking_code, i.title as item_title, i.report_type,
               i.location, i.status as item_status, i.moderation_status
        FROM claims c
        JOIN items i ON i.id = c.item_id
        WHERE upper(c.claim_code) = ?
      `)
      .get(code) as Record<string, unknown> | undefined;

    if (!claim) {
      res.status(404).json({ error: `Kode klaim ${code} tidak ditemukan.` });
      return;
    }

    const logs = db
      .prepare(
        'SELECT id, action, from_status, to_status, note, actor_name, created_at FROM status_logs WHERE item_id = ? ORDER BY id ASC'
      )
      .all(Number(claim.item_id));

    res.json({ kind: 'claim', claim, logs });
    return;
  }

  const item = db
    .prepare(`
      SELECT id, tracking_code, title, report_type, category, location, incident_date,
             status, moderation_status, created_at, updated_at
      FROM items
      WHERE upper(tracking_code) = ?
    `)
    .get(code) as Record<string, unknown> | undefined;

  if (!item) {
    res.status(404).json({ error: `Kode laporan ${code} tidak ditemukan.` });
    return;
  }

  const logs = db
    .prepare(
      'SELECT id, action, from_status, to_status, note, actor_name, created_at FROM status_logs WHERE item_id = ? ORDER BY id ASC'
    )
    .all(Number(item.id));

  res.json({ kind: 'item', item, logs });
});

app.get('/api/my/reports', requireAuth, (req: AuthedRequest, res) => {
  const rows = db
    .prepare('SELECT * FROM items WHERE reporter_user_id = ? ORDER BY created_at DESC, id DESC')
    .all(req.user!.id) as Record<string, unknown>[];
  res.json({ items: rows.map((r) => toPublicItem(r, req.user)) });
});

app.get('/api/my/claims', requireAuth, (req: AuthedRequest, res) => {
  const rows = db
    .prepare(`
      SELECT c.id, c.claim_code, c.item_id, c.proof_description, c.secret_detail,
             c.status, c.admin_note, c.reviewed_at, c.created_at,
             i.tracking_code, i.title as item_title, i.report_type, i.location,
             i.status as item_status, i.reporter_contact as item_contact
      FROM claims c
      JOIN items i ON i.id = c.item_id
      WHERE c.claimant_user_id = ?
      ORDER BY c.created_at DESC, c.id DESC
    `)
    .all(req.user!.id) as Record<string, unknown>[];

  res.json({
    claims: rows.map((r) => ({
      ...r,
      // Only expose reporter contact after the claim is approved
      item_contact: r.status === 'disetujui' ? r.item_contact : 'Terbuka setelah klaim disetujui',
    })),
  });
});

// ---------- Admin panel API ----------
app.get('/api/admin/items', requireAdmin, (_req, res) => {
  const rows = db
    .prepare('SELECT * FROM items ORDER BY CASE moderation_status WHEN \'menunggu\' THEN 0 ELSE 1 END, created_at DESC, id DESC')
    .all() as Record<string, unknown>[];
  res.json({
    items: rows.map((r) => ({
      id: r.id,
      tracking_code: r.tracking_code,
      reporter_name: r.reporter_name,
      reporter_contact: r.reporter_contact,
      report_type: r.report_type,
      title: r.title,
      category: r.category,
      location: r.location,
      incident_date: r.incident_date,
      description: r.description,
      verification_hint: r.verification_hint,
      image_path: sanitizeImagePath(r.image_path as string | null),
      status: r.status,
      moderation_status: r.moderation_status,
      created_at: r.created_at,
      updated_at: r.updated_at,
    })),
  });
});

app.patch('/api/admin/items/:id/moderate', requireAdmin, (req: AuthedRequest, res) => {
  const itemId = Number(req.params.id);
  if (!Number.isInteger(itemId) || itemId <= 0) {
    res.status(400).json({ error: 'ID laporan tidak valid.' });
    return;
  }
  const parsed = moderateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Keputusan moderasi tidak valid.' });
    return;
  }

  const item = db.prepare('SELECT * FROM items WHERE id = ?').get(itemId) as Record<string, unknown> | undefined;
  if (!item) {
    res.status(404).json({ error: 'Laporan tidak ditemukan.' });
    return;
  }

  const now = nowJakartaISO();
  const { moderation_status, note } = parsed.data;
  const fromMod = String(item.moderation_status);

  db.prepare('UPDATE items SET moderation_status = ?, updated_at = ? WHERE id = ?').run(
    moderation_status,
    now,
    itemId
  );

  db.prepare(
    'INSERT INTO status_logs (item_id, claim_id, actor_user_id, actor_name, action, from_status, to_status, note, created_at) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    itemId,
    req.user!.id,
    req.user!.name,
    moderation_status === 'disetujui' ? 'Laporan disetujui' : 'Laporan ditolak',
    fromMod,
    moderation_status,
    note || (moderation_status === 'disetujui' ? 'Tayang di katalog publik.' : 'Ditolak saat moderasi.'),
    now
  );

  const updated = db.prepare('SELECT * FROM items WHERE id = ?').get(itemId) as Record<string, unknown>;
  res.json({ item: toPublicItem(updated, req.user) });
});

app.patch('/api/admin/items/:id/status', requireAdmin, (req: AuthedRequest, res) => {
  const itemId = Number(req.params.id);
  if (!Number.isInteger(itemId) || itemId <= 0) {
    res.status(400).json({ error: 'ID laporan tidak valid.' });
    return;
  }
  const parsed = updateStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Status barang tidak valid.' });
    return;
  }

  const item = db.prepare('SELECT * FROM items WHERE id = ?').get(itemId) as Record<string, unknown> | undefined;
  if (!item) {
    res.status(404).json({ error: 'Laporan tidak ditemukan.' });
    return;
  }

  const now = nowJakartaISO();
  const fromStatus = String(item.status);
  const { status, note } = parsed.data;

  db.prepare('UPDATE items SET status = ?, updated_at = ? WHERE id = ?').run(status, now, itemId);
  db.prepare(
    'INSERT INTO status_logs (item_id, claim_id, actor_user_id, actor_name, action, from_status, to_status, note, created_at) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    itemId,
    req.user!.id,
    req.user!.name,
    'Status barang diperbarui',
    fromStatus,
    status,
    note || `Status diubah dari ${fromStatus} menjadi ${status}.`,
    now
  );

  const updated = db.prepare('SELECT * FROM items WHERE id = ?').get(itemId) as Record<string, unknown>;
  res.json({ item: toPublicItem(updated, req.user) });
});

app.get('/api/admin/claims', requireAdmin, (_req, res) => {
  const rows = db
    .prepare(`
      SELECT c.*, i.tracking_code, i.title as item_title, i.report_type, i.location, i.status as item_status
      FROM claims c
      JOIN items i ON i.id = c.item_id
      ORDER BY CASE c.status WHEN 'menunggu' THEN 0 ELSE 1 END, c.created_at DESC, c.id DESC
    `)
    .all();
  res.json({ claims: rows });
});

app.patch('/api/admin/claims/:id/review', requireAdmin, (req: AuthedRequest, res) => {
  const claimId = Number(req.params.id);
  if (!Number.isInteger(claimId) || claimId <= 0) {
    res.status(400).json({ error: 'ID klaim tidak valid.' });
    return;
  }
  const parsed = reviewClaimSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Keputusan klaim tidak valid.' });
    return;
  }

  const claim = db.prepare('SELECT * FROM claims WHERE id = ?').get(claimId) as Record<string, unknown> | undefined;
  if (!claim) {
    res.status(404).json({ error: 'Pengajuan klaim tidak ditemukan.' });
    return;
  }
  if (claim.status !== 'menunggu') {
    res.status(409).json({ error: 'Klaim ini sudah ditinjau sebelumnya.' });
    return;
  }

  const item = db.prepare('SELECT * FROM items WHERE id = ?').get(Number(claim.item_id)) as Record<string, unknown>;
  const now = nowJakartaISO();
  const { decision, admin_note, mark_returned } = parsed.data;

  try {
    db.exec('BEGIN IMMEDIATE');
    db.prepare(
      'UPDATE claims SET status = ?, admin_note = ?, reviewed_by_user_id = ?, reviewed_at = ? WHERE id = ?'
    ).run(decision, admin_note, req.user!.id, now, claimId);

    const itemId = Number(item.id);
    const prevItemStatus = String(item.status);
    let nextItemStatus = prevItemStatus;

    if (decision === 'disetujui') {
      // Automatically reject competing pending claims for the same item
      db.prepare(
        "UPDATE claims SET status = 'ditolak', admin_note = 'Klaim lain untuk barang ini telah disetujui.', reviewed_by_user_id = ?, reviewed_at = ? WHERE item_id = ? AND id != ? AND status = 'menunggu'"
      ).run(req.user!.id, now, itemId, claimId);

      nextItemStatus = mark_returned ? 'dikembalikan' : 'dalam_klaim';
      db.prepare('UPDATE items SET status = ?, updated_at = ? WHERE id = ?').run(
        nextItemStatus,
        now,
        itemId
      );
    } else {
      const remaining = db
        .prepare("SELECT COUNT(*) as count FROM claims WHERE item_id = ? AND status = 'menunggu'")
        .get(itemId) as { count: number };
      if (remaining.count === 0 && prevItemStatus === 'dalam_klaim') {
        nextItemStatus = 'aktif';
        db.prepare("UPDATE items SET status = 'aktif', updated_at = ? WHERE id = ?").run(now, itemId);
      }
    }

    db.prepare(
      'INSERT INTO status_logs (item_id, claim_id, actor_user_id, actor_name, action, from_status, to_status, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      itemId,
      claimId,
      req.user!.id,
      req.user!.name,
      decision === 'disetujui' ? 'Klaim disetujui' : 'Klaim ditolak',
      prevItemStatus,
      nextItemStatus,
      admin_note ||
        (decision === 'disetujui'
          ? `Klaim ${String(claim.claim_code)} disetujui. Silakan proses serah-terima.`
          : `Klaim ${String(claim.claim_code)} ditolak karena bukti belum mencukupi.`),
      now
    );

    db.exec('COMMIT');
    res.json({ ok: true, status: decision, item_status: nextItemStatus });
  } catch {
    db.exec('ROLLBACK');
    res.status(500).json({ error: 'Gagal memproses keputusan klaim.' });
  }
});

app.get('/api/admin/logs', requireAdmin, (_req, res) => {
  const logs = db
    .prepare(`
      SELECT l.*, i.tracking_code, i.title as item_title
      FROM status_logs l
      JOIN items i ON i.id = l.item_id
      ORDER BY l.id DESC
      LIMIT 60
    `)
    .all();
  res.json({ logs });
});

// Unknown API routes return clean JSON 404
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
});

// Global error handler — always return clean JSON for API errors (e.g. invalid JSON, DB errors)
app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400) {
    res.status(400).json({ error: 'Format permintaan JSON tidak valid.' });
    return;
  }
  console.error(`[TemuBalik API Error] ${req.method} ${req.originalUrl}:`, err);
  if (req.originalUrl.startsWith('/api')) {
    res.status(500).json({ error: 'Terjadi gangguan sementara pada server. Silakan coba lagi.' });
    return;
  }
  next(err);
});

// ---------- Frontend dev / static server ----------
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TemuBalik server running at http://localhost:${PORT} (TZ: ${TIMEZONE})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start TemuBalik server:', err);
  process.exit(1);
});
