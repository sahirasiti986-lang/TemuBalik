import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import {
  DB_PATH,
  SEED_IMAGES,
  STORAGE_DIR,
  UPLOAD_DIR,
  nowJakartaISO,
} from './config.ts';
import { hashPassword } from './security.ts';

fs.mkdirSync(STORAGE_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;
  PRAGMA busy_timeout = 5000;
`);

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL DEFAULT '',
      student_id TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tracking_code TEXT NOT NULL UNIQUE,
      reporter_user_id INTEGER,
      reporter_name TEXT NOT NULL,
      reporter_contact TEXT NOT NULL DEFAULT '',
      report_type TEXT NOT NULL CHECK (report_type IN ('hilang', 'ditemukan')),
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      location TEXT NOT NULL,
      incident_date TEXT NOT NULL,
      description TEXT NOT NULL,
      verification_hint TEXT NOT NULL DEFAULT '',
      image_path TEXT,
      status TEXT NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif', 'dalam_klaim', 'dikembalikan', 'ditutup')),
      moderation_status TEXT NOT NULL DEFAULT 'menunggu' CHECK (moderation_status IN ('menunggu', 'disetujui', 'ditolak')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (reporter_user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_items_status ON items(status);
    CREATE INDEX IF NOT EXISTS idx_items_moderation ON items(moderation_status);
    CREATE INDEX IF NOT EXISTS idx_items_type ON items(report_type);
    CREATE INDEX IF NOT EXISTS idx_items_category ON items(category);

    CREATE TABLE IF NOT EXISTS claims (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      claim_code TEXT NOT NULL UNIQUE,
      item_id INTEGER NOT NULL,
      claimant_user_id INTEGER NOT NULL,
      claimant_name TEXT NOT NULL,
      claimant_contact TEXT NOT NULL,
      proof_description TEXT NOT NULL,
      secret_detail TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'menunggu' CHECK (status IN ('menunggu', 'disetujui', 'ditolak')),
      admin_note TEXT NOT NULL DEFAULT '',
      reviewed_by_user_id INTEGER,
      reviewed_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE,
      FOREIGN KEY (claimant_user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (reviewed_by_user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_claims_unique_active
      ON claims(item_id, claimant_user_id)
      WHERE status IN ('menunggu', 'disetujui');

    CREATE TABLE IF NOT EXISTS status_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id INTEGER NOT NULL,
      claim_id INTEGER,
      actor_user_id INTEGER,
      actor_name TEXT NOT NULL,
      action TEXT NOT NULL,
      from_status TEXT NOT NULL DEFAULT '',
      to_status TEXT NOT NULL DEFAULT '',
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE,
      FOREIGN KEY (claim_id) REFERENCES claims(id) ON DELETE SET NULL,
      FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_logs_item_id ON status_logs(item_id);

    CREATE TABLE IF NOT EXISTS login_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      identifier TEXT NOT NULL,
      ip TEXT NOT NULL,
      success INTEGER NOT NULL,
      attempted_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_login_attempts_lookup
      ON login_attempts(identifier, ip, attempted_at);

    CREATE TABLE IF NOT EXISTS csrf_tokens (
      token TEXT PRIMARY KEY,
      expires_at INTEGER NOT NULL
    );
  `);

  syncEnvAdmin();
  seedInitialData();
}

function syncEnvAdmin(): void {
  const envEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const envPassword = process.env.ADMIN_PASSWORD?.trim();
  if (!envEmail || !envPassword || envPassword.length < 8) {
    return;
  }

  const existing = db
    .prepare('SELECT id FROM users WHERE lower(email) = ?')
    .get(envEmail) as { id: number } | undefined;

  const passwordHash = hashPassword(envPassword);
  const now = nowJakartaISO();

  if (existing) {
    db.prepare('UPDATE users SET role = ?, password_hash = ? WHERE id = ?').run(
      'admin',
      passwordHash,
      existing.id
    );
  } else {
    db.prepare(
      'INSERT INTO users (name, email, phone, student_id, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run('Administrator TemuBalik', envEmail, '', 'ADM-001', passwordHash, 'admin', now);
  }
}

export function isAdminConfigured(): boolean {
  const row = db
    .prepare("SELECT COUNT(*) as count FROM users WHERE role = 'admin'")
    .get() as { count: number };
  return row.count > 0;
}

function seedInitialData(): void {
  const countRow = db.prepare('SELECT COUNT(*) as count FROM items').get() as { count: number };
  if (countRow.count > 0) return;

  const seedItems = [
    {
      tracking_code: 'TB-20261226-KTM1',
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
      image_path: SEED_IMAGES.kartuMahasiswa,
      status: 'aktif',
      moderation_status: 'disetujui',
      created_at: '2026-12-26 09:15:00',
    },
    {
      tracking_code: 'TB-20261227-DMP2',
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
      image_path: SEED_IMAGES.dompetHitam,
      status: 'dalam_klaim',
      moderation_status: 'disetujui',
      created_at: '2026-12-27 16:40:00',
    },
    {
      tracking_code: 'TB-20261228-KNC3',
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
      image_path: SEED_IMAGES.kunciMotor,
      status: 'aktif',
      moderation_status: 'disetujui',
      created_at: '2026-12-28 11:20:00',
    },
    {
      tracking_code: 'TB-20261228-BTL4',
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
      image_path: SEED_IMAGES.botolMinumBiru,
      status: 'aktif',
      moderation_status: 'disetujui',
      created_at: '2026-12-28 14:05:00',
    },
    {
      tracking_code: 'TB-20261229-PYG5',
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
    },
    {
      tracking_code: 'TB-20261225-BKU6',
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
    },
  ];

  const insertItem = db.prepare(`
    INSERT INTO items (
      tracking_code, reporter_user_id, reporter_name, reporter_contact,
      report_type, title, category, location, incident_date, description,
      verification_hint, image_path, status, moderation_status, created_at, updated_at
    ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertLog = db.prepare(`
    INSERT INTO status_logs (
      item_id, claim_id, actor_user_id, actor_name, action, from_status, to_status, note, created_at
    ) VALUES (?, NULL, NULL, ?, ?, ?, ?, ?, ?)
  `);

  for (const item of seedItems) {
    const res = insertItem.run(
      item.tracking_code,
      item.reporter_name,
      item.reporter_contact,
      item.report_type,
      item.title,
      item.category,
      item.location,
      item.incident_date,
      item.description,
      item.verification_hint,
      item.image_path,
      item.status,
      item.moderation_status,
      item.created_at,
      item.created_at
    );

    const itemId = Number(res.lastInsertRowid);
    insertLog.run(
      itemId,
      item.reporter_name,
      'Laporan dibuat',
      '',
      'menunggu',
      `Laporan ${item.report_type} diterima di ${item.location}.`,
      item.created_at
    );
    insertLog.run(
      itemId,
      'Tim Moderasi TemuBalik',
      'Laporan disetujui',
      'menunggu',
      'aktif',
      'Laporan telah diverifikasi dan tayang di katalog publik.',
      item.created_at
    );

    if (item.status === 'dalam_klaim') {
      insertLog.run(
        itemId,
        'Sistem Verifikasi',
        'Klaim masuk',
        'aktif',
        'dalam_klaim',
        'Pengajuan klaim kepemilikan sedang ditinjau oleh admin.',
        '2026-12-28 09:20:00'
      );
    }

    if (item.status === 'dikembalikan') {
      insertLog.run(
        itemId,
        'Tim Moderasi TemuBalik',
        'Serah-terima selesai',
        'dalam_klaim',
        'dikembalikan',
        'Kepemilikan terverifikasi dan barang telah diterima pemilik.',
        '2026-12-26 15:45:00'
      );
    }
  }
}

export function clearExpiredSessions(): void {
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
}
