import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowLeft, Check, CheckCircle2, Copy, ShieldAlert } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api.ts';
import { formatJakartaDate, formatJakartaDateTime } from '../lib/format.ts';
import type { Claim, Item, PageRoute, StatusLog, User } from '../types.ts';
import { ItemImage } from '../components/ItemImage.tsx';
import { ClaimStatusText, ItemStatusText, ModerationText, ReportTypeText } from '../components/StatusText.tsx';

interface ItemDetailPageProps {
  idOrCode: string;
  user: User | null;
  onNavigate: (route: PageRoute) => void;
}

export function ItemDetailPage({ idOrCode, user, onNavigate }: ItemDetailPageProps) {
  const [item, setItem] = useState<Item | null>(null);
  const [logs, setLogs] = useState<StatusLog[]>([]);
  const [userClaim, setUserClaim] = useState<Claim | null>(null);
  const [activeClaimsCount, setActiveClaimsCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const [contact, setContact] = useState(user?.phone || user?.email || '');
  const [proof, setProof] = useState('');
  const [secretDetail, setSecretDetail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [claimError, setClaimError] = useState('');
  const [claimSuccess, setClaimSuccess] = useState('');

  const loadDetail = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{
        item: Item;
        logs: StatusLog[];
        active_claims_count: number;
        user_claim: Claim | null;
      }>(`/api/items/${encodeURIComponent(idOrCode)}`);
      setItem(res.item);
      setLogs(res.logs);
      setActiveClaimsCount(res.active_claims_count);
      setUserClaim(res.user_claim);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Laporan tidak ditemukan.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDetail();
  }, [idOrCode, user?.id]);

  useEffect(() => {
    if (user && !contact) {
      setContact(user.phone || user.email);
    }
  }, [user]);

  const handleCopyCode = async () => {
    if (!item) return;
    try {
      await navigator.clipboard.writeText(item.tracking_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be restricted in some iframes
    }
  };

  const handleClaimSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!item) return;
    setClaimError('');
    setClaimSuccess('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string; claim: Claim }>(`/api/items/${item.id}/claims`, {
        method: 'POST',
        body: JSON.stringify({
          claimant_contact: contact,
          proof_description: proof,
          secret_detail: secretDetail,
        }),
      });
      setClaimSuccess(res.message);
      setProof('');
      setSecretDetail('');
      await loadDetail();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onNavigate({ page: 'auth', mode: 'login' });
        return;
      }
      setClaimError(err instanceof Error ? err.message : 'Gagal mengirim klaim.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-6 animate-pulse space-y-4">
        <div className="h-4 w-32 bg-slate-200 rounded" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="aspect-[4/3] bg-slate-200 rounded-xl" />
          <div className="space-y-3">
            <div className="h-7 w-3/4 bg-slate-200 rounded" />
            <div className="h-4 w-full bg-slate-100 rounded" />
            <div className="h-4 w-5/6 bg-slate-100 rounded" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !item) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center max-w-xl mx-auto">
        <h1 className="text-xl font-bold text-slate-900">Barang tidak ditemukan</h1>
        <p className="mt-2 text-sm text-slate-600">
          {error || 'Kode atau ID barang tidak valid atau laporan belum ditayangkan.'}
        </p>
        <button
          type="button"
          onClick={() => onNavigate({ page: 'catalog' })}
          className="mt-6 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Kembali ke Katalog
        </button>
      </div>
    );
  }

  const canClaim =
    item.moderation_status === 'disetujui' &&
    item.status !== 'dikembalikan' &&
    item.status !== 'ditutup' &&
    !item.is_owner &&
    (!userClaim || userClaim.status === 'ditolak');

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => onNavigate({ page: 'catalog' })}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-teal-800 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Kembali ke Katalog
        </button>

        <button
          type="button"
          onClick={() => void handleCopyCode()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:border-teal-300 hover:text-teal-800 transition-colors cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'Kode Tersalin' : `Salin ${item.tracking_code}`}
        </button>
      </div>

      {/* Main Detail Card */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-6 border-b lg:border-b-0 lg:border-r border-slate-200">
          <ItemImage src={item.image_path} alt={item.title} className="w-full h-full min-h-[280px] aspect-[4/3]" />
        </div>

        <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 mb-3">
              <ReportTypeText type={item.report_type} />
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span>{item.category}</span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="font-mono tabular-nums text-slate-700">{item.tracking_code}</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 leading-tight">
              {item.title}
            </h1>

            <p className="mt-4 text-sm sm:text-base text-slate-700 leading-relaxed whitespace-pre-line">
              {item.description}
            </p>
          </div>

          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 pt-5 border-t border-slate-100 text-sm">
            <div>
              <dt className="text-xs text-slate-500">Status Barang</dt>
              <dd className="mt-1"><ItemStatusText status={item.status} /></dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Moderasi</dt>
              <dd className="mt-1"><ModerationText status={item.moderation_status} /></dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Lokasi</dt>
              <dd className="mt-1 font-medium text-slate-900">{item.location}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Tanggal Kejadian</dt>
              <dd className="mt-1 font-medium text-slate-900 tabular-nums">{formatJakartaDate(item.incident_date)}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Pelapor</dt>
              <dd className="mt-1 font-medium text-slate-900">{item.reporter_name}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Kontak / Titik Ambil</dt>
              <dd className="mt-1 text-slate-700">{item.reporter_contact}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Dilaporkan Pada</dt>
              <dd className="mt-1 text-slate-700 tabular-nums">{formatJakartaDateTime(item.created_at)}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Klaim Aktif</dt>
              <dd className="mt-1 font-medium text-slate-900 tabular-nums">{activeClaimsCount} pengajuan</dd>
            </div>
          </dl>
        </div>
      </div>

      {/* Claim Section & Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6">
          <h2 className="text-lg font-semibold text-slate-900">Pengajuan Klaim Kepemilikan</h2>
          {item.verification_hint && (
            <p className="mt-2 text-sm text-slate-600 bg-teal-50/60 border border-teal-100 rounded-lg px-3.5 py-2.5">
              Petunjuk verifikasi: <span className="font-medium text-slate-800">{item.verification_hint}</span>
            </p>
          )}

          {claimSuccess && (
            <div role="status" className="mt-4 flex items-start gap-2.5 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3 text-sm text-emerald-900">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
              <span>{claimSuccess}</span>
            </div>
          )}

          {userClaim && userClaim.status !== 'ditolak' ? (
            <div className="mt-5 p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs text-slate-700">{userClaim.claim_code}</span>
                <ClaimStatusText status={userClaim.status} />
              </div>
              <p className="text-slate-600">
                Anda sudah mengajukan klaim aktif untuk barang ini. Sistem mencegah klaim ganda sampai admin selesai meninjau.
              </p>
              {userClaim.admin_note && (
                <p className="text-slate-800 pt-1">Catatan admin: {userClaim.admin_note}</p>
              )}
              <button
                type="button"
                onClick={() => onNavigate({ page: 'status', code: userClaim.claim_code })}
                className="mt-2 text-sm font-medium text-teal-700 hover:underline cursor-pointer"
              >
                Lacak status klaim ini
              </button>
            </div>
          ) : !user ? (
            <div className="mt-5 p-5 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <p className="text-sm text-slate-700">
                Untuk mencegah spam dan klaim palsu, silakan masuk atau daftar terlebih dahulu sebelum mengajukan klaim.
              </p>
              <button
                type="button"
                onClick={() => onNavigate({ page: 'auth', mode: 'login' })}
                className="px-4 py-2 text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Masuk untuk Klaim
              </button>
            </div>
          ) : !canClaim ? (
            <div className="mt-5 flex items-start gap-2.5 p-4 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-700">
              <ShieldAlert className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
              <span>
                {item.is_owner
                  ? 'Anda adalah pelapor barang ini sehingga tidak dapat mengajukan klaim pada laporan sendiri.'
                  : item.status === 'dikembalikan'
                  ? 'Barang ini telah dikembalikan kepada pemilik yang terverifikasi.'
                  : 'Laporan ini saat ini tidak menerima pengajuan klaim baru.'}
              </span>
            </div>
          ) : (
            <form onSubmit={handleClaimSubmit} className="mt-5 space-y-4">
              {userClaim?.status === 'ditolak' && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
                  Klaim sebelumnya ({userClaim.claim_code}) ditolak. Anda dapat mengajukan ulang dengan bukti yang lebih kuat.
                </div>
              )}

              <div>
                <label htmlFor="claim-contact" className="block text-sm font-medium text-slate-800 mb-1">
                  Kontak aktif (WhatsApp / Email)
                </label>
                <input
                  id="claim-contact"
                  type="text"
                  required
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="Contoh: 0812-3456-7890"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div>
                <label htmlFor="claim-secret" className="block text-sm font-medium text-slate-800 mb-1">
                  Ciri khusus / jawaban verifikasi
                </label>
                <input
                  id="claim-secret"
                  type="text"
                  required
                  minLength={4}
                  value={secretDetail}
                  onChange={(e) => setSecretDetail(e.target.value)}
                  placeholder="Ciri yang hanya diketahui pemilik asli"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div>
                <label htmlFor="claim-proof" className="block text-sm font-medium text-slate-800 mb-1">
                  Uraian bukti kepemilikan
                </label>
                <textarea
                  id="claim-proof"
                  required
                  minLength={15}
                  rows={3}
                  value={proof}
                  onChange={(e) => setProof(e.target.value)}
                  placeholder="Jelaskan kronologi kehilangan, waktu terakhir terlihat, dan bukti pendukung (minimal 15 karakter)."
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              {claimError && (
                <div role="alert" className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-sm text-rose-800">
                  {claimError}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {submitting ? 'Mengirim klaim...' : 'Kirim Pengajuan Klaim'}
              </button>
            </form>
          )}
        </section>

        {/* Status History Timeline */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6">
          <h2 className="text-lg font-semibold text-slate-900 mb-4">Riwayat Status</h2>
          {logs.length === 0 ? (
            <p className="text-sm text-slate-500">Belum ada riwayat perubahan status.</p>
          ) : (
            <ol className="space-y-4">
              {logs.map((log, idx) => (
                <li key={log.id} className="relative pl-5">
                  {idx < logs.length - 1 && (
                    <span aria-hidden="true" className="absolute left-[5px] top-3 bottom-[-16px] w-px bg-slate-200" />
                  )}
                  <span aria-hidden="true" className="absolute left-0 top-1.5 w-2.5 h-2.5 rounded-full bg-teal-600 border-2 border-white ring-1 ring-teal-200" />
                  <div className="text-sm font-semibold text-slate-900">{log.action}</div>
                  {log.note && <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{log.note}</p>}
                  <div className="text-xs text-slate-500 mt-1 tabular-nums">
                    {log.actor_name} · {formatJakartaDateTime(log.created_at)}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
