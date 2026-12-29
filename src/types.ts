export type ReportType = 'hilang' | 'ditemukan';
export type ItemStatus = 'aktif' | 'dalam_klaim' | 'dikembalikan' | 'ditutup';
export type ModerationStatus = 'menunggu' | 'disetujui' | 'ditolak';
export type ClaimStatus = 'menunggu' | 'disetujui' | 'ditolak';
export type UserRole = 'user' | 'admin';

export type PageRoute =
  | { page: 'catalog' }
  | { page: 'detail'; idOrCode: string }
  | { page: 'report'; defaultType?: ReportType }
  | { page: 'status'; code?: string }
  | { page: 'guide' }
  | { page: 'auth'; mode?: 'login' | 'register' | 'setup-admin' }
  | { page: 'admin' };

export interface User {
  id: number;
  name: string;
  email: string;
  phone: string;
  student_id: string;
  role: UserRole;
  created_at: string;
}

export interface Item {
  id: number;
  tracking_code: string;
  reporter_name: string;
  reporter_contact: string;
  report_type: ReportType;
  title: string;
  category: string;
  location: string;
  incident_date: string;
  description: string;
  verification_hint: string;
  image_path: string | null;
  status: ItemStatus;
  moderation_status: ModerationStatus;
  created_at: string;
  updated_at: string;
  is_owner?: boolean;
}

export interface StatusLog {
  id: number;
  item_id?: number;
  tracking_code?: string;
  item_title?: string;
  action: string;
  from_status: string;
  to_status: string;
  note: string;
  actor_name: string;
  created_at: string;
}

export interface Claim {
  id: number;
  claim_code: string;
  item_id: number;
  claimant_user_id?: number;
  claimant_name?: string;
  claimant_contact?: string;
  proof_description?: string;
  secret_detail?: string;
  status: ClaimStatus;
  admin_note: string;
  reviewed_at: string | null;
  created_at: string;
  tracking_code?: string;
  item_title?: string;
  report_type?: ReportType;
  location?: string;
  item_status?: ItemStatus;
  item_contact?: string;
}

export interface Stats {
  total_published: number;
  total_hilang: number;
  total_ditemukan: number;
  total_dalam_klaim: number;
  total_dikembalikan: number;
  pending_moderation?: number;
  pending_claims?: number;
}

export interface MetaConfig {
  timezone: string;
  categories: string[];
  locations: string[];
  reportTypes: ReportType[];
  itemStatuses: ItemStatus[];
  placeholderImage: string;
  maxUploadBytes: number;
  adminConfigured: boolean;
}
