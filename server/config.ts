import path from 'node:path';

export const TIMEZONE = 'Asia/Jakarta';
export const PORT = Number(process.env.PORT) || 3000;
export const STORAGE_DIR = path.resolve(process.cwd(), 'storage');
export const UPLOAD_DIR = path.resolve(STORAGE_DIR, 'uploads');
export const DB_PATH = path.resolve(STORAGE_DIR, 'temubalik.sqlite');

export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB
export const ALLOWED_UPLOAD_EXTS = ['.jpg', '.jpeg', '.png', '.webp'] as const;
export const ALLOWED_UPLOAD_MIMES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export const PLACEHOLDER_IMAGE = '/src/assets/images/item_placeholder_1798557998828.jpg';

export const SEED_IMAGES = {
  kartuMahasiswa: '/src/assets/images/kartu_mahasiswa_1798557997528.jpg',
  dompetHitam: '/src/assets/images/dompet_hitam_1798557997377.jpg',
  kunciMotor: '/src/assets/images/kunci_motor_1798558000326.jpg',
  botolMinumBiru: '/src/assets/images/botol_minum_biru_1798557999185.jpg',
} as const;

export const CATEGORIES = [
  'Kartu Identitas',
  'Dompet & Tas',
  'Kunci',
  'Botol & Perlengkapan',
  'Elektronik',
  'Buku & Dokumen',
  'Aksesori',
  'Lainnya',
] as const;

export const LOCATIONS = [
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

export const REPORT_TYPES = ['hilang', 'ditemukan'] as const;
export const ITEM_STATUSES = ['aktif', 'dalam_klaim', 'dikembalikan', 'ditutup'] as const;
export const MODERATION_STATUSES = ['menunggu', 'disetujui', 'ditolak'] as const;
export const CLAIM_STATUSES = ['menunggu', 'disetujui', 'ditolak'] as const;

export type ReportType = (typeof REPORT_TYPES)[number];
export type ItemStatus = (typeof ITEM_STATUSES)[number];
export type ModerationStatus = (typeof MODERATION_STATUSES)[number];
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];
export type UserRole = 'user' | 'admin';

export function nowJakartaISO(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const map: Record<string, string> = {};
  for (const part of parts) {
    map[part.type] = part.value;
  }
  const hour = map.hour === '24' ? '00' : map.hour;
  return `${map.year}-${map.month}-${map.day} ${hour}:${map.minute}:${map.second}`;
}

export function todayJakartaCompact(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const map: Record<string, string> = {};
  for (const part of parts) {
    map[part.type] = part.value;
  }
  return `${map.year}${map.month}${map.day}`;
}
