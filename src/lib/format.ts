import type { ClaimStatus, ItemStatus, ModerationStatus, ReportType } from '../types.ts';

export const PLACEHOLDER_IMAGE = '/src/assets/images/item_placeholder_1798557998828.jpg';

export function labelReportType(type: ReportType): string {
  return type === 'hilang' ? 'Hilang' : 'Ditemukan';
}

export function labelItemStatus(status: ItemStatus): string {
  switch (status) {
    case 'aktif':
      return 'Aktif';
    case 'dalam_klaim':
      return 'Dalam Verifikasi';
    case 'dikembalikan':
      return 'Dikembalikan';
    case 'ditutup':
      return 'Ditutup';
  }
}

export function labelModeration(status: ModerationStatus): string {
  switch (status) {
    case 'menunggu':
      return 'Menunggu Moderasi';
    case 'disetujui':
      return 'Tayang';
    case 'ditolak':
      return 'Ditolak';
  }
}

export function labelClaimStatus(status: ClaimStatus): string {
  switch (status) {
    case 'menunggu':
      return 'Menunggu Tinjauan';
    case 'disetujui':
      return 'Disetujui';
    case 'ditolak':
      return 'Ditolak';
  }
}

const MONTHS_ID = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

/** Format "YYYY-MM-DD HH:mm:ss" (already stored in Asia/Jakarta) into readable Indonesian WIB format. */
export function formatJakartaDateTime(value: string | null | undefined): string {
  if (!value) return '-';
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{2}):(\d{2}))?/);
  if (!match) return value;
  const [, y, m, d, hh, mm] = match;
  const monthName = MONTHS_ID[Number(m) - 1] ?? m;
  if (hh && mm) {
    return `${Number(d)} ${monthName} ${y}, ${hh}:${mm} WIB`;
  }
  return `${Number(d)} ${monthName} ${y}`;
}

export function formatJakartaDate(value: string | null | undefined): string {
  if (!value) return '-';
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return value;
  const [, y, m, d] = match;
  const monthName = MONTHS_ID[Number(m) - 1] ?? m;
  return `${Number(d)} ${monthName} ${y}`;
}

export function safeImageSrc(src: string | null | undefined): string {
  if (!src) return PLACEHOLDER_IMAGE;
  if (
    src.startsWith('/src/assets/images/') ||
    src.startsWith('/api/uploads/') ||
    /^data:image\/(jpeg|png|webp);base64,/.test(src)
  ) {
    return src;
  }
  return PLACEHOLDER_IMAGE;
}

export function todayInputValue(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const map: Record<string, string> = {};
  for (const part of parts) {
    map[part.type] = part.value;
  }
  return `${map.year}-${map.month}-${map.day}`;
}
