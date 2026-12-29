import type { Claim, Item, ItemStatus, ModerationStatus, ReportType, StatusLog, User } from '../types.ts';
import { PLACEHOLDER_IMAGE } from './format.ts';

const STORAGE_KEY = 'temubalik_static_store_v1';
const TIMEZONE = 'Asia/Jakarta';
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX = 5;

const CATEGORIES = [
  'Kartu Identitas',
  'Dompet & Tas',
  'Kunci',
  'Botol & Perlengkapan',
  'Elektronik',
  'Buku & Dokumen',
  'Aksesori',
  'Lainnya',
] as const;

const LOCATIONS = [
  'Perpustakaan Pusat',
  'Taman Tengah Kampus',
  'Parkir Utara Gedung B',
  'Ruang Baca Lantai 2',
  'Kantin Utama',
  'Gedung Kuliah Umum 302',
  'Laboratorium Komputer',
  'Masjid Kampus',
  'Halte Utama',
  'Lainnya',
] as const;

const REPORT_TYPES: ReportType[] = ['hilang', 'ditemukan'];
const ITEM_STATUSES: ItemStatus[] = ['aktif', 'dalam_klaim', 'dikembalikan', 'ditutup'];

interface StoredUser extends User {
  password_hash: string;
}

interface StoredItem extends Item {
  reporter_user_id: number | null;
}

interface StoredClaim extends Claim {
  claimant_user_id: number;
  reviewed_by_user_id: number | null;
}

interface StoredLog extends StatusLog {
  item_id: number;
  claim_id: number | null;
  actor_user_id: number | null;
}

interface LoginAttempt {
  email: string;
  at: number;
}

interface LocalStore {
  nextUserId: number;
  nextItemId: number;
  nextClaimId: number;
  nextLogId: number;
  users: StoredUser[];
  items: StoredItem[];
  claims: StoredClaim[];
  logs: StoredLog[];
  loginAttempts: LoginAttempt[];
}

function nowJakartaISO(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;
  const h = map.hour === '24' ? '00' : map.hour;
  return `${map.year}-${map.month}-${map.day} ${h}:${map.minute}:${map.second}`;
}

function todayCompact(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;
  return `${map.year}${map.month}${map.day}`;
}

function genCode(prefix: 'TB' | 'KL'): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const buf = new Uint8Array(4);
  crypto.getRandomValues(buf);
  let suffix = '';
  for (let i = 0; i < 4; i++) suffix += alphabet[buf[i] % alphabet.length];
  return `${prefix}-${todayCompact()}-${suffix}`;
}

async function hashPassword(password: string, existingSalt?: string): Promise<string> {
  const saltBytes = existingSalt
    ? Uint8Array.from(existingSalt.match(/.{1,2}/g)!.map((b) => parseInt(b, 16)))
    : crypto.getRandomValues(new Uint8Array(16));
  const saltHex = Array.from(saltBytes).map((b) => b.toString(16).padStart(2, '0')).join('');
  const enc = new TextEncoder();
  const data = enc.encode(`${saltHex}:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const hashHex = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
  return `sha256$${saltHex}$${hashHex}`;
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'sha256') return false;
  const candidate = await hashPassword(password, parts[1]);
  return candidate === stored;
}

function createSeedStore(): LocalStore {
  const seedItems: Omit<StoredItem, 'id' | 'is_owner'>[] = [
    {
      tracking_code: 'TB-20261226-KTM1',
      reporter_user_id: null,
      reporter_name: 'Nadia Pratama',
      reporter_contact: 'Pos Keamanan Perpustakaan',
      report_type: 'ditemukan',
      title: 'Kartu Mahasiswa Biru dengan Lanyard',
      category: 'Kartu Identitas',
      location: 'Perpustakaan Pusat',
      incident_date: '2026-12-26',
      description:
        'Ditemukan di meja baca lantai 1 dekat jendela sisi timur. Kartu masih utuh lengkap dengan tali lanyard biru dongker. Demi privasi, nama dan NIM disembunyikan dari katalog publik.',
      verification_hint: 'Sebutkan nama lengkap, NIM, dan program studi yang tertera pada kartu.',
      image_path: '/src/assets/images/kartu_mahasiswa_1798557997528.jpg',
      status: 'aktif',
      moderation_status: 'disetujui',
      created_at: '2026-12-26 09:15:00',
      updated_at: '2026-12-26 09:15:00',
    },
    {
      tracking_code: 'TB-20261227-DMP2',
      reporter_user_id: null,
      reporter_name: 'Raka Mahendra',
      reporter_contact: 'Unit Kemahasiswaan Gedung A',
      report_type: 'ditemukan',
      title: 'Dompet Kulit Hitam Lipat',
      category: 'Dompet & Tas',
      location: 'Taman Tengah Kampus',
      incident_date: '2026-12-27',
      description:
        'Dompet kulit warna hitam polos model lipat dua ditemukan di bangku beton taman tengah menjelang sore. Saat ini diamankan di loket layanan barang temuan.',
      verification_hint: 'Jelaskan isi kartu/dokumen atau ciri goresan khusus di bagian dalam dompet.',
      image_path: '/src/assets/images/dompet_hitam_1798557997377.jpg',
      status: 'dalam_klaim',
      moderation_status: 'disetujui',
      created_at: '2026-12-27 16:40:00',
      updated_at: '2026-12-27 16:40:00',
    },
    {
      tracking_code: 'TB-20261228-KNC3',
      reporter_user_id: null,
      reporter_name: 'Dimas Saputra',
      reporter_contact: 'Pos Parkir Utara',
      report_type: 'ditemukan',
      title: 'Kunci Motor Tali Anyam Hijau Tua',
      category: 'Kunci',
      location: 'Parkir Utara Gedung B',
      incident_date: '2026-12-28',
      description:
        'Satu set kunci motor dengan remote hitam dan tali pergelangan tangan warna hijau tua (teal). Ditemukan tergantung di dekat gerbang keluar parkir utara.',
      verification_hint: 'Sebutkan merek/tipe kendaraan dan ciri tombol pada remote kunci.',
      image_path: '/src/assets/images/kunci_motor_1798558000326.jpg',
      status: 'aktif',
      moderation_status: 'disetujui',
      created_at: '2026-12-28 11:20:00',
      updated_at: '2026-12-28 11:20:00',
    },
    {
      tracking_code: 'TB-20261228-BTL4',
      reporter_user_id: null,
      reporter_name: 'Siti Rahma',
      reporter_contact: 'Hubungi melalui form klaim',
      report_type: 'hilang',
      title: 'Botol Minum Biru Stainless 750ml',
      category: 'Botol & Perlengkapan',
      location: 'Ruang Baca Lantai 2',
      incident_date: '2026-12-28',
      description:
        'Tertinggal di meja dekat colokan listrik sisi jendela setelah diskusi kelompok siang hari. Warna biru doff dengan tutup ulir hitam.',
      verification_hint: 'Sebutkan tanda goresan atau stiker kecil di bagian dasar botol.',
      image_path: '/src/assets/images/botol_minum_biru_1798557999185.jpg',
      status: 'aktif',
      moderation_status: 'disetujui',
      created_at: '2026-12-28 14:05:00',
      updated_at: '2026-12-28 14:05:00',
    },
    {
      tracking_code: 'TB-20261229-PYG5',
      reporter_user_id: null,
      reporter_name: 'Bagas Kurniawan',
      reporter_contact: 'Meja Informasi Kantin',
      report_type: 'ditemukan',
      title: 'Payung Lipat Hitam Polos',
      category: 'Lainnya',
      location: 'Kantin Utama',
      incident_date: '2026-12-29',
      description:
        'Payung lipat otomatis warna hitam tanpa sarung ditemukan di bawah kursi meja nomor 12 setelah hujan reda. Belum sempat difoto sehingga menggunakan gambar placeholder.',
      verification_hint: 'Sebutkan bentuk gagang dan kondisi pengait tombol buka payung.',
      image_path: null,
      status: 'aktif',
      moderation_status: 'disetujui',
      created_at: '2026-12-29 08:10:00',
      updated_at: '2026-12-29 08:10:00',
    },
    {
      tracking_code: 'TB-20261225-BKU6',
      reporter_user_id: null,
      reporter_name: 'Laras Wulandari',
      reporter_contact: 'Sekretariat Fakultas',
      report_type: 'ditemukan',
      title: 'Buku Catatan Kuliah Algoritma',
      category: 'Buku & Dokumen',
      location: 'Gedung Kuliah Umum 302',
      incident_date: '2026-12-25',
      description:
        'Buku catatan bersampul abu-abu berisi ringkasan struktur data dan grafik. Telah berhasil diverifikasi dan diserahkan kembali kepada pemiliknya.',
      verification_hint: 'Sebutkan bab terakhir yang ditulis pada buku catatan.',
      image_path: null,
      status: 'dikembalikan',
      moderation_status: 'disetujui',
      created_at: '2026-12-25 13:30:00',
      updated_at: '2026-12-25 13:30:00',
    },
  ];

  const items: StoredItem[] = seedItems.map((it, idx) => ({ ...it, id: idx + 1 }));
  const logs: StoredLog[] = [];
  let logId = 1;

  for (const item of items) {
    logs.push({
      id: logId++,
      item_id: item.id,
      claim_id: null,
      actor_user_id: null,
      actor_name: item.reporter_name,
      action: 'Laporan dibuat',
      from_status: '',
      to_status: 'menunggu',
      note: `Laporan ${item.report_type} diterima di ${item.location}.`,
      created_at: item.created_at,
    });
    logs.push({
      id: logId++,
      item_id: item.id,
      claim_id: null,
      actor_user_id: null,
      actor_name: 'Tim Moderasi TemuBalik',
      action: 'Laporan disetujui',
      from_status: 'menunggu',
      to_status: 'aktif',
      note: 'Laporan telah diverifikasi dan tayang di katalog publik.',
      created_at: item.created_at,
    });
    if (item.status === 'dalam_klaim') {
      logs.push({
        id: logId++,
        item_id: item.id,
        claim_id: null,
        actor_user_id: null,
        actor_name: 'Sistem Verifikasi',
        action: 'Klaim masuk',
        from_status: 'aktif',
        to_status: 'dalam_klaim',
        note: 'Pengajuan klaim kepemilikan sedang ditinjau oleh admin.',
        created_at: '2026-12-28 09:20:00',
      });
    }
    if (item.status === 'dikembalikan') {
      logs.push({
        id: logId++,
        item_id: item.id,
        claim_id: null,
        actor_user_id: null,
        actor_name: 'Tim Moderasi TemuBalik',
        action: 'Serah-terima selesai',
        from_status: 'dalam_klaim',
        to_status: 'dikembalikan',
        note: 'Kepemilikan terverifikasi dan barang telah diterima pemilik.',
        created_at: '2026-12-26 15:45:00',
      });
    }
  }

  return {
    nextUserId: 1,
    nextItemId: items.length + 1,
    nextClaimId: 1,
    nextLogId: logId,
    users: [],
    items,
    claims: [],
    logs,
    loginAttempts: [],
  };
}

function loadStore(): LocalStore {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as LocalStore;
    }
  } catch {
    // Fallback to clean seed if storage unavailable/corrupt
  }
  const seeded = createSeedStore();
  saveStore(seeded);
  return seeded;
}

function saveStore(store: LocalStore): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore quota errors cleanly
  }
}

// Active session lives strictly in memory
const sessionUsers = new Map<string, number>();

function makeSessionToken(userId: number): { token: string; expiresAt: number } {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const token = 'local_' + Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
  sessionUsers.set(token, userId);
  return { token, expiresAt: Date.now() + 12 * 60 * 60 * 1000 };
}

function getViewer(store: LocalStore, authToken: string | null): StoredUser | null {
  if (!authToken) return null;
  const uid = sessionUsers.get(authToken);
  if (!uid) return null;
  return store.users.find((u) => u.id === uid) ?? null;
}

function sanitizeUser(u: StoredUser): User {
  const { password_hash: _p, ...rest } = u;
  return rest;
}

function toPublicItem(item: StoredItem, viewer: StoredUser | null): Item {
  const isAdmin = viewer?.role === 'admin';
  const isOwner = Boolean(viewer && item.reporter_user_id === viewer.id);
  return {
    id: item.id,
    tracking_code: item.tracking_code,
    reporter_name: item.reporter_name,
    reporter_contact: isAdmin || isOwner ? item.reporter_contact : 'Tersedia setelah klaim disetujui',
    report_type: item.report_type,
    title: item.title,
    category: item.category,
    location: item.location,
    incident_date: item.incident_date,
    description: item.description,
    verification_hint: item.verification_hint,
    image_path: item.image_path,
    status: item.status,
    moderation_status: item.moderation_status,
    created_at: item.created_at,
    updated_at: item.updated_at,
    is_owner: isOwner,
  };
}

function detectImageType(bytes: Uint8Array): { ext: string; mime: string } | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { ext: '.jpg', mime: 'image/jpeg' };
  }
  if (
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) {
    return { ext: '.png', mime: 'image/png' };
  }
  const riff = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  const webp = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
  if (riff === 'RIFF' && webp === 'WEBP') {
    return { ext: '.webp', mime: 'image/webp' };
  }
  return null;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
}

function makeError(message: string, status: number): never {
  const err = new Error(message) as Error & { status: number };
  err.status = status;
  throw err;
}

export async function handleLocalApi<T>(
  url: string,
  options: RequestInit,
  authToken: string | null
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const parsedUrl = new URL(url, window.location.origin);
  const path = parsedUrl.pathname;
  const query = parsedUrl.searchParams;
  const store = loadStore();
  const viewer = getViewer(store, authToken);

  const parseBody = () => {
    if (!options.body || typeof options.body !== 'string') return {};
    try {
      return JSON.parse(options.body) as Record<string, unknown>;
    } catch {
      return {};
    }
  };

  // Meta & Stats
  if (method === 'GET' && path === '/api/meta') {
    return {
      timezone: TIMEZONE,
      categories: [...CATEGORIES],
      locations: [...LOCATIONS],
      reportTypes: REPORT_TYPES,
      itemStatuses: ITEM_STATUSES,
      placeholderImage: PLACEHOLDER_IMAGE,
      maxUploadBytes: MAX_UPLOAD_BYTES,
      adminConfigured: store.users.some((u) => u.role === 'admin'),
    } as T;
  }

  if (method === 'GET' && path === '/api/stats') {
    const approved = store.items.filter((i) => i.moderation_status === 'disetujui');
    return {
      total_published: approved.length,
      total_hilang: approved.filter((i) => i.report_type === 'hilang').length,
      total_ditemukan: approved.filter((i) => i.report_type === 'ditemukan').length,
      total_dalam_klaim: approved.filter((i) => i.status === 'dalam_klaim').length,
      total_dikembalikan: approved.filter((i) => i.status === 'dikembalikan').length,
      ...(viewer?.role === 'admin'
        ? {
            pending_moderation: store.items.filter((i) => i.moderation_status === 'menunggu').length,
            pending_claims: store.claims.filter((c) => c.status === 'menunggu').length,
          }
        : {}),
    } as T;
  }

  // Auth
  if (method === 'POST' && path === '/api/auth/setup-admin') {
    if (store.users.some((u) => u.role === 'admin')) {
      makeError('Akun administrator sudah aktif.', 409);
    }
    const b = parseBody();
    const name = String(b.name || '').trim();
    const email = String(b.email || '').trim().toLowerCase();
    const password = String(b.password || '');
    if (name.length < 2 || !email.includes('@') || password.length < 8) {
      makeError('Lengkapi nama, email valid, dan kata sandi minimal 8 karakter.', 400);
    }
    if (store.users.some((u) => u.email === email)) {
      makeError('Email tersebut sudah terdaftar.', 409);
    }
    const user: StoredUser = {
      id: store.nextUserId++,
      name,
      email,
      phone: String(b.phone || '').trim(),
      student_id: String(b.student_id || 'ADM-001').trim(),
      role: 'admin',
      password_hash: await hashPassword(password),
      created_at: nowJakartaISO(),
    };
    store.users.push(user);
    saveStore(store);
    const { token, expiresAt } = makeSessionToken(user.id);
    return { token, expiresAt, user: sanitizeUser(user) } as T;
  }

  if (method === 'POST' && path === '/api/auth/register') {
    const b = parseBody();
    const name = String(b.name || '').trim();
    const email = String(b.email || '').trim().toLowerCase();
    const password = String(b.password || '');
    if (name.length < 2 || !email.includes('@') || password.length < 8) {
      makeError('Lengkapi nama, email valid, dan kata sandi minimal 8 karakter.', 400);
    }
    if (store.users.some((u) => u.email === email)) {
      makeError('Email sudah terdaftar. Silakan masuk atau gunakan email lain.', 409);
    }
    const user: StoredUser = {
      id: store.nextUserId++,
      name,
      email,
      phone: String(b.phone || '').trim(),
      student_id: String(b.student_id || '').trim(),
      role: 'user',
      password_hash: await hashPassword(password),
      created_at: nowJakartaISO(),
    };
    store.users.push(user);
    saveStore(store);
    const { token, expiresAt } = makeSessionToken(user.id);
    return { token, expiresAt, user: sanitizeUser(user) } as T;
  }

  if (method === 'POST' && path === '/api/auth/login') {
    const b = parseBody();
    const email = String(b.email || '').trim().toLowerCase();
    const password = String(b.password || '');
    const since = Date.now() - RATE_LIMIT_WINDOW_MS;
    const recentFails = store.loginAttempts.filter((a) => a.email === email && a.at >= since);
    if (recentFails.length >= RATE_LIMIT_MAX) {
      makeError('Terlalu banyak percobaan gagal. Tunggu 15 menit lalu coba lagi.', 429);
    }
    const user = store.users.find((u) => u.email === email);
    if (!user || !(await verifyPassword(password, user.password_hash))) {
      store.loginAttempts.push({ email, at: Date.now() });
      saveStore(store);
      makeError('Email atau kata sandi tidak sesuai.', 401);
    }
    store.loginAttempts = store.loginAttempts.filter((a) => a.email !== email);
    saveStore(store);
    const { token, expiresAt } = makeSessionToken(user.id);
    return { token, expiresAt, user: sanitizeUser(user) } as T;
  }

  if (method === 'POST' && path === '/api/auth/logout') {
    if (authToken) sessionUsers.delete(authToken);
    return { ok: true } as T;
  }

  if (method === 'GET' && path === '/api/auth/me') {
    return { user: viewer ? sanitizeUser(viewer) : null, adminConfigured: store.users.some((u) => u.role === 'admin') } as T;
  }

  // Upload (magic-byte validated raster data URL for static hosting preview)
  if (method === 'POST' && path === '/api/uploads') {
    if (!viewer) makeError('Silakan masuk terlebih dahulu.', 401);
    const form = options.body instanceof FormData ? options.body : null;
    const file = form?.get('photo');
    if (!(file instanceof File)) makeError('Tidak ada file gambar yang dipilih.', 400);
    if (file.size > MAX_UPLOAD_BYTES) makeError('Ukuran file melebihi batas maksimal 2 MB.', 400);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      makeError('Tipe MIME file tidak valid. Gunakan JPG, PNG, atau WEBP.', 400);
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const detected = detectImageType(bytes);
    if (!detected) makeError('Isi file tidak dikenali sebagai gambar asli.', 400);
    const dataUrl = await fileToDataUrl(file);
    return {
      image_path: dataUrl,
      filename: `${crypto.randomUUID()}${detected.ext}`,
      mime: detected.mime,
      size: file.size,
    } as T;
  }

  // Items
  if (method === 'GET' && path === '/api/items') {
    const q = (query.get('q') || '').trim().toLowerCase();
    const type = query.get('type') || '';
    const category = query.get('category') || '';
    const location = query.get('location') || '';
    const status = query.get('status') || '';

    const filtered = store.items
      .filter((it) => it.moderation_status === 'disetujui')
      .filter((it) => !type || it.report_type === type)
      .filter((it) => !category || it.category === category)
      .filter((it) => !location || it.location === location)
      .filter((it) => !status || it.status === status)
      .filter((it) => {
        if (!q) return true;
        return (
          it.title.toLowerCase().includes(q) ||
          it.description.toLowerCase().includes(q) ||
          it.tracking_code.toLowerCase().includes(q) ||
          it.location.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id)
      .map((it) => toPublicItem(it, viewer));

    return { items: filtered } as T;
  }

  const itemDetailMatch = path.match(/^\/api\/items\/([^/]+)$/);
  if (method === 'GET' && itemDetailMatch) {
    const raw = decodeURIComponent(itemDetailMatch[1]).trim();
    const item = /^\d+$/.test(raw)
      ? store.items.find((i) => i.id === Number(raw))
      : store.items.find((i) => i.tracking_code.toUpperCase() === raw.toUpperCase());
    if (!item) makeError('Laporan barang tidak ditemukan atau ID tidak valid.', 404);
    const isAdmin = viewer?.role === 'admin';
    const isOwner = Boolean(viewer && item.reporter_user_id === viewer.id);
    if (item.moderation_status !== 'disetujui' && !isAdmin && !isOwner) {
      makeError('Laporan barang belum tayang atau tidak tersedia.', 404);
    }
    const logs = store.logs.filter((l) => l.item_id === item.id);
    const activeClaims = store.claims.filter((c) => c.item_id === item.id && (c.status === 'menunggu' || c.status === 'disetujui'));
    const userClaim = viewer
      ? store.claims.filter((c) => c.item_id === item.id && c.claimant_user_id === viewer.id).slice(-1)[0] ?? null
      : null;
    return {
      item: toPublicItem(item, viewer),
      active_claims_count: activeClaims.length,
      logs,
      user_claim: userClaim,
    } as T;
  }

  if (method === 'POST' && path === '/api/items') {
    if (!viewer) makeError('Silakan masuk terlebih dahulu.', 401);
    const b = parseBody();
    const title = String(b.title || '').trim();
    const description = String(b.description || '').trim();
    const contact = String(b.reporter_contact || '').trim();
    if (title.length < 4 || description.length < 10 || contact.length < 5) {
      makeError('Lengkapi judul, deskripsi (min. 10 karakter), dan kontak pelapor.', 400);
    }
    const now = nowJakartaISO();
    const trackingCode = genCode('TB');
    const isAdmin = viewer.role === 'admin';
    const moderation: ModerationStatus = isAdmin ? 'disetujui' : 'menunggu';
    const rawImg = typeof b.image_path === 'string' ? b.image_path : null;
    const safeImg =
      rawImg && (rawImg.startsWith('/src/assets/images/') || /^data:image\/(jpeg|png|webp);base64,/.test(rawImg))
        ? rawImg
        : null;

    const item: StoredItem = {
      id: store.nextItemId++,
      tracking_code: trackingCode,
      reporter_user_id: viewer.id,
      reporter_name: viewer.name,
      reporter_contact: contact,
      report_type: b.report_type === 'hilang' ? 'hilang' : 'ditemukan',
      title,
      category: String(b.category || 'Lainnya'),
      location: String(b.location || 'Lainnya'),
      incident_date: String(b.incident_date || now.slice(0, 10)),
      description,
      verification_hint: String(b.verification_hint || '').trim(),
      image_path: safeImg,
      status: 'aktif',
      moderation_status: moderation,
      created_at: now,
      updated_at: now,
    };
    store.items.push(item);
    store.logs.push({
      id: store.nextLogId++,
      item_id: item.id,
      claim_id: null,
      actor_user_id: viewer.id,
      actor_name: viewer.name,
      action: 'Laporan dibuat',
      from_status: '',
      to_status: moderation,
      note: isAdmin
        ? 'Laporan dibuat oleh admin dan langsung tayang.'
        : 'Menunggu peninjauan moderasi admin sebelum tayang.',
      created_at: now,
    });
    saveStore(store);
    return {
      item: toPublicItem(item, viewer),
      message: isAdmin
        ? `Laporan berhasil diterbitkan dengan kode ${trackingCode}.`
        : `Laporan diterima dengan kode ${trackingCode} dan menunggu moderasi admin.`,
    } as T;
  }

  // Claims
  const claimMatch = path.match(/^\/api\/items\/(\d+)\/claims$/);
  if (method === 'POST' && claimMatch) {
    if (!viewer) makeError('Silakan masuk terlebih dahulu.', 401);
    const itemId = Number(claimMatch[1]);
    const item = store.items.find((i) => i.id === itemId);
    if (!item || item.moderation_status !== 'disetujui') makeError('Laporan tidak ditemukan.', 404);
    if (item.status === 'dikembalikan' || item.status === 'ditutup') {
      makeError('Barang sudah dikembalikan atau laporan ditutup.', 409);
    }
    if (item.reporter_user_id === viewer.id) {
      makeError('Anda tidak dapat mengajukan klaim pada laporan Anda sendiri.', 400);
    }
    const dup = store.claims.find(
      (c) => c.item_id === itemId && c.claimant_user_id === viewer.id && (c.status === 'menunggu' || c.status === 'disetujui')
    );
    if (dup) makeError(`Anda sudah memiliki klaim aktif (${dup.claim_code}) untuk barang ini.`, 409);
    const b = parseBody();
    const contact = String(b.claimant_contact || '').trim();
    const proof = String(b.proof_description || '').trim();
    const secret = String(b.secret_detail || '').trim();
    if (contact.length < 5 || proof.length < 15 || secret.length < 4) {
      makeError('Lengkapi kontak, ciri khusus, dan uraian bukti (min. 15 karakter).', 400);
    }
    const now = nowJakartaISO();
    const claimCode = genCode('KL');
    const claim: StoredClaim = {
      id: store.nextClaimId++,
      claim_code: claimCode,
      item_id: itemId,
      claimant_user_id: viewer.id,
      claimant_name: viewer.name,
      claimant_contact: contact,
      proof_description: proof,
      secret_detail: secret,
      status: 'menunggu',
      admin_note: '',
      reviewed_by_user_id: null,
      reviewed_at: null,
      created_at: now,
    };
    store.claims.push(claim);
    const prevStatus = item.status;
    if (item.status === 'aktif') {
      item.status = 'dalam_klaim';
      item.updated_at = now;
    }
    store.logs.push({
      id: store.nextLogId++,
      item_id: itemId,
      claim_id: claim.id,
      actor_user_id: viewer.id,
      actor_name: viewer.name,
      action: 'Klaim diajukan',
      from_status: prevStatus,
      to_status: item.status,
      note: `Pengajuan klaim ${claimCode} menunggu verifikasi admin.`,
      created_at: now,
    });
    saveStore(store);
    return {
      claim,
      message: `Klaim berhasil dikirim dengan kode pelacakan ${claimCode}.`,
    } as T;
  }

  // Tracking
  const trackMatch = path.match(/^\/api\/track\/([^/]+)$/);
  if (method === 'GET' && trackMatch) {
    const code = decodeURIComponent(trackMatch[1]).trim().toUpperCase();
    if (!/^(TB|KL)-[A-Z0-9]{8}-[A-Z0-9]{4}$/.test(code)) {
      makeError('Format kode pelacakan tidak valid. Contoh: TB-20261226-KTM1.', 400);
    }
    if (code.startsWith('KL-')) {
      const claim = store.claims.find((c) => c.claim_code.toUpperCase() === code);
      if (!claim) makeError(`Kode klaim ${code} tidak ditemukan.`, 404);
      const item = store.items.find((i) => i.id === claim.item_id);
      return {
        kind: 'claim',
        claim: {
          ...claim,
          tracking_code: item?.tracking_code,
          item_title: item?.title,
          item_status: item?.status,
        },
        logs: store.logs.filter((l) => l.item_id === claim.item_id),
      } as T;
    }
    const item = store.items.find((i) => i.tracking_code.toUpperCase() === code);
    if (!item) makeError(`Kode laporan ${code} tidak ditemukan.`, 404);
    return {
      kind: 'item',
      item: toPublicItem(item, viewer),
      logs: store.logs.filter((l) => l.item_id === item.id),
    } as T;
  }

  // Personal dashboard
  if (method === 'GET' && path === '/api/my/reports') {
    if (!viewer) makeError('Silakan masuk terlebih dahulu.', 401);
    return {
      items: store.items
        .filter((i) => i.reporter_user_id === viewer.id)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map((i) => toPublicItem(i, viewer)),
    } as T;
  }

  if (method === 'GET' && path === '/api/my/claims') {
    if (!viewer) makeError('Silakan masuk terlebih dahulu.', 401);
    const claims = store.claims
      .filter((c) => c.claimant_user_id === viewer.id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((c) => {
        const item = store.items.find((i) => i.id === c.item_id);
        return {
          ...c,
          tracking_code: item?.tracking_code,
          item_title: item?.title,
          report_type: item?.report_type,
          location: item?.location,
          item_status: item?.status,
          item_contact: c.status === 'disetujui' ? item?.reporter_contact : 'Terbuka setelah klaim disetujui',
        };
      });
    return { claims } as T;
  }

  // Admin routes
  if (path.startsWith('/api/admin/')) {
    if (!viewer) makeError('Silakan masuk sebagai administrator.', 401);
    if (viewer.role !== 'admin') makeError('Akses ditolak. Fitur khusus administrator.', 403);

    if (method === 'GET' && path === '/api/admin/items') {
      const items = [...store.items].sort((a, b) => {
        const aWait = a.moderation_status === 'menunggu' ? 0 : 1;
        const bWait = b.moderation_status === 'menunggu' ? 0 : 1;
        return aWait - bWait || b.created_at.localeCompare(a.created_at);
      });
      return { items } as T;
    }

    const modMatch = path.match(/^\/api\/admin\/items\/(\d+)\/moderate$/);
    if (method === 'PATCH' && modMatch) {
      const item = store.items.find((i) => i.id === Number(modMatch[1]));
      if (!item) makeError('Laporan tidak ditemukan.', 404);
      const b = parseBody();
      const decision: ModerationStatus = b.moderation_status === 'ditolak' ? 'ditolak' : 'disetujui';
      const from = item.moderation_status;
      item.moderation_status = decision;
      item.updated_at = nowJakartaISO();
      store.logs.push({
        id: store.nextLogId++,
        item_id: item.id,
        claim_id: null,
        actor_user_id: viewer.id,
        actor_name: viewer.name,
        action: decision === 'disetujui' ? 'Laporan disetujui' : 'Laporan ditolak',
        from_status: from,
        to_status: decision,
        note: decision === 'disetujui' ? 'Tayang di katalog publik.' : 'Ditolak saat moderasi.',
        created_at: item.updated_at,
      });
      saveStore(store);
      return { item } as T;
    }

    const statusMatch = path.match(/^\/api\/admin\/items\/(\d+)\/status$/);
    if (method === 'PATCH' && statusMatch) {
      const item = store.items.find((i) => i.id === Number(statusMatch[1]));
      if (!item) makeError('Laporan tidak ditemukan.', 404);
      const b = parseBody();
      const next = String(b.status) as ItemStatus;
      if (!ITEM_STATUSES.includes(next)) makeError('Status barang tidak valid.', 400);
      const from = item.status;
      item.status = next;
      item.updated_at = nowJakartaISO();
      store.logs.push({
        id: store.nextLogId++,
        item_id: item.id,
        claim_id: null,
        actor_user_id: viewer.id,
        actor_name: viewer.name,
        action: 'Status barang diperbarui',
        from_status: from,
        to_status: next,
        note: `Status diubah dari ${from} menjadi ${next}.`,
        created_at: item.updated_at,
      });
      saveStore(store);
      return { item } as T;
    }

    if (method === 'GET' && path === '/api/admin/claims') {
      const claims = [...store.claims]
        .sort((a, b) => {
          const aWait = a.status === 'menunggu' ? 0 : 1;
          const bWait = b.status === 'menunggu' ? 0 : 1;
          return aWait - bWait || b.created_at.localeCompare(a.created_at);
        })
        .map((c) => {
          const item = store.items.find((i) => i.id === c.item_id);
          return {
            ...c,
            tracking_code: item?.tracking_code,
            item_title: item?.title,
            report_type: item?.report_type,
            location: item?.location,
            item_status: item?.status,
          };
        });
      return { claims } as T;
    }

    const reviewMatch = path.match(/^\/api\/admin\/claims\/(\d+)\/review$/);
    if (method === 'PATCH' && reviewMatch) {
      const claim = store.claims.find((c) => c.id === Number(reviewMatch[1]));
      if (!claim) makeError('Klaim tidak ditemukan.', 404);
      if (claim.status !== 'menunggu') makeError('Klaim ini sudah ditinjau sebelumnya.', 409);
      const item = store.items.find((i) => i.id === claim.item_id);
      if (!item) makeError('Barang terkait tidak ditemukan.', 404);
      const b = parseBody();
      const decision = b.decision === 'disetujui' ? 'disetujui' : 'ditolak';
      const now = nowJakartaISO();
      claim.status = decision;
      claim.admin_note = String(b.admin_note || '').trim();
      claim.reviewed_by_user_id = viewer.id;
      claim.reviewed_at = now;
      const prevStatus = item.status;
      if (decision === 'disetujui') {
        for (const other of store.claims) {
          if (other.item_id === item.id && other.id !== claim.id && other.status === 'menunggu') {
            other.status = 'ditolak';
            other.admin_note = 'Klaim lain untuk barang ini telah disetujui.';
            other.reviewed_by_user_id = viewer.id;
            other.reviewed_at = now;
          }
        }
        item.status = b.mark_returned === false ? 'dalam_klaim' : 'dikembalikan';
        item.updated_at = now;
      } else {
        const remaining = store.claims.filter((c) => c.item_id === item.id && c.status === 'menunggu').length;
        if (remaining === 0 && item.status === 'dalam_klaim') {
          item.status = 'aktif';
          item.updated_at = now;
        }
      }
      store.logs.push({
        id: store.nextLogId++,
        item_id: item.id,
        claim_id: claim.id,
        actor_user_id: viewer.id,
        actor_name: viewer.name,
        action: decision === 'disetujui' ? 'Klaim disetujui' : 'Klaim ditolak',
        from_status: prevStatus,
        to_status: item.status,
        note: claim.admin_note || `Klaim ${claim.claim_code} ${decision}.`,
        created_at: now,
      });
      saveStore(store);
      return { ok: true, status: decision, item_status: item.status } as T;
    }

    if (method === 'GET' && path === '/api/admin/logs') {
      const logs = [...store.logs]
        .sort((a, b) => b.id - a.id)
        .slice(0, 60)
        .map((l) => {
          const item = store.items.find((i) => i.id === l.item_id);
          return { ...l, tracking_code: item?.tracking_code, item_title: item?.title };
        });
      return { logs } as T;
    }
  }

  makeError('Endpoint API tidak ditemukan.', 404);
}
