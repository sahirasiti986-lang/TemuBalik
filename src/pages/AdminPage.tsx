import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api.ts';
import { formatJakartaDateTime } from '../lib/format.ts';
import type { Claim, Item, ItemStatus, PageRoute, StatusLog, User } from '../types.ts';
import { ClaimStatusText, ItemStatusText, ModerationText, ReportTypeText } from '../components/StatusText.tsx';

interface AdminPageProps {
  user: User | null;
  onNavigate: (route: PageRoute) => void;
}

export function AdminPage({ user, onNavigate }: AdminPageProps) {
  const [tab, setTab] = useState<'items' | 'claims' | 'logs'>('items');
  const [items, setItems] = useState<Item[]>([]);
  const [claims, setClaims] = useState<Claim[]>([]);
  const [logs, setLogs] = useState<StatusLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const loadAll = async () => {
    setLoading(true);
    setError('');
    try {
      const [itemsRes, claimsRes, logsRes] = await Promise.all([
        apiFetch<{ items: Item[] }>('/api/admin/items'),
        apiFetch<{ claims: Claim[] }>('/api/admin/claims'),
        apiFetch<{ logs: StatusLog[] }>('/api/admin/logs'),
      ]);
      setItems(itemsRes.items);
      setClaims(claimsRes.claims);
      setLogs(logsRes.logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat panel admin.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.role === 'admin') {
      void loadAll();
    }
  }, [user?.role]);

  if (!user || user.role !== 'admin') {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 max-w-lg mx-auto text-center">
        <h1 className="text-xl font-bold text-slate-900">Akses Administrator Diperlukan</h1>
        <p className="mt-2 text-sm text-slate-600">
          Halaman ini hanya dapat diakses oleh akun administrator TemuBalik yang terautentikasi.
        </p>
        <button
          type="button"
          onClick={() => onNavigate({ page: 'auth', mode: 'login' })}
          className="mt-5 px-4 py-2 text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
        >
          Masuk sebagai Admin
        </button>
      </div>
    );
  }

  const handleModerate = async (itemId: number, moderation_status: 'disetujui' | 'ditolak') => {
    setFeedback('');
    setError('');
    try {
      await apiFetch(`/api/admin/items/${itemId}/moderate`, {
        method: 'PATCH',
        body: JSON.stringify({ moderation_status }),
      });
      setFeedback(`Laporan berhasil diubah menjadi ${moderation_status === 'disetujui' ? 'tayang' : 'ditolak'}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui moderasi.');
    }
  };

  const handleStatusChange = async (itemId: number, status: ItemStatus) => {
    setFeedback('');
    setError('');
    try {
      await apiFetch(`/api/admin/items/${itemId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setFeedback('Status barang berhasil diperbarui.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui status barang.');
    }
  };

  const handleReviewClaim = async (claimId: number, decision: 'disetujui' | 'ditolak') => {
    setFeedback('');
    setError('');
    try {
      await apiFetch(`/api/admin/claims/${claimId}/review`, {
        method: 'PATCH',
        body: JSON.stringify({
          decision,
          mark_returned: decision === 'disetujui',
          admin_note:
            decision === 'disetujui'
              ? 'Bukti kepemilikan cocok. Silakan lanjutkan serah-terima.'
              : 'Bukti belum cukup untuk memverifikasi kepemilikan.',
        }),
      });
      setFeedback(`Klaim berhasil ${decision === 'disetujui' ? 'disetujui' : 'ditolak'}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses klaim.');
    }
  };

  const pendingModCount = items.filter((i) => i.moderation_status === 'menunggu').length;
  const pendingClaimCount = claims.filter((c) => c.status === 'menunggu').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Panel Moderasi Admin</h1>
          <p className="mt-1 text-sm text-slate-600">
            Kelola persetujuan laporan, tinjau klaim kepemilikan, dan perbarui status serah-terima.
          </p>
        </div>

        <div className="inline-flex p-1 bg-slate-200/70 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setTab('items')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer ${
              tab === 'items' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Laporan ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('claims')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer ${
              tab === 'claims' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Klaim ({claims.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('logs')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer ${
              tab === 'logs' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Riwayat Audit
          </button>
        </div>
      </div>

      {/* Queue Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="text-xs text-slate-500">Menunggu Moderasi</div>
          <div className="mt-1 text-2xl font-bold text-amber-700 tabular-nums">{pendingModCount}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="text-xs text-slate-500">Klaim Menunggu</div>
          <div className="mt-1 text-2xl font-bold text-teal-700 tabular-nums">{pendingClaimCount}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="text-xs text-slate-500">Total Laporan</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">{items.length}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="text-xs text-slate-500">Total Log Audit</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">{logs.length}</div>
        </div>
      </div>

      {feedback && (
        <div role="status" className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 text-sm text-emerald-900">
          {feedback}
        </div>
      )}
      {error && (
        <div role="alert" className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
          Memuat data moderasi...
        </div>
      ) : tab === 'items' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-sm text-left min-w-[780px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Kode &amp; Barang</th>
                <th className="px-4 py-3">Jenis</th>
                <th className="px-4 py-3">Moderasi</th>
                <th className="px-4 py-3">Status Barang</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => onNavigate({ page: 'detail', idOrCode: item.tracking_code })}
                      className="font-semibold text-slate-900 hover:text-teal-700 text-left cursor-pointer"
                    >
                      {item.title}
                    </button>
                    <div className="text-xs text-slate-500 font-mono mt-0.5 tabular-nums">
                      {item.tracking_code} · {item.reporter_name}
                    </div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <ReportTypeText type={item.report_type} />
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-xs">
                    <ModerationText status={item.moderation_status} />
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <select
                      aria-label={`Status ${item.title}`}
                      value={item.status}
                      onChange={(e) => void handleStatusChange(item.id, e.target.value as ItemStatus)}
                      className="text-xs border border-slate-200 rounded-md px-2 py-1.5 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                    >
                      <option value="aktif">Aktif</option>
                      <option value="dalam_klaim">Dalam Verifikasi</option>
                      <option value="dikembalikan">Dikembalikan</option>
                      <option value="ditutup">Ditutup</option>
                    </select>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                    {item.moderation_status !== 'disetujui' && (
                      <button
                        type="button"
                        onClick={() => void handleModerate(item.id, 'disetujui')}
                        className="px-2.5 py-1 text-xs font-medium text-emerald-800 border border-emerald-300 rounded-md hover:bg-emerald-50 cursor-pointer"
                      >
                        Setujui
                      </button>
                    )}
                    {item.moderation_status !== 'ditolak' && (
                      <button
                        type="button"
                        onClick={() => void handleModerate(item.id, 'ditolak')}
                        className="px-2.5 py-1 text-xs font-medium text-rose-800 border border-rose-300 rounded-md hover:bg-rose-50 cursor-pointer"
                      >
                        Tolak
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : tab === 'claims' ? (
        claims.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
            Belum ada pengajuan klaim yang masuk.
          </div>
        ) : (
          <div className="space-y-3">
            {claims.map((claim) => (
              <div key={claim.id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-start justify-between gap-4">
                <div className="space-y-1.5 text-sm">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                    <span className="font-mono font-medium text-slate-800">{claim.claim_code}</span>
                    <span>·</span>
                    <span>{claim.tracking_code}</span>
                    <span>·</span>
                    <span className="tabular-nums">{formatJakartaDateTime(claim.created_at)}</span>
                  </div>
                  <div className="font-semibold text-slate-900">{claim.item_title}</div>
                  <div className="text-slate-700">
                    Pengaju: <span className="font-medium">{claim.claimant_name}</span> ({claim.claimant_contact})
                  </div>
                  <div className="text-slate-700">Ciri khusus: {claim.secret_detail}</div>
                  <div className="text-slate-600">Bukti: {claim.proof_description}</div>
                </div>

                <div className="flex flex-col items-start md:items-end gap-2 shrink-0">
                  <div className="text-xs">
                    <ClaimStatusText status={claim.status} />
                  </div>
                  {claim.status === 'menunggu' && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleReviewClaim(claim.id, 'disetujui')}
                        className="px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 cursor-pointer"
                      >
                        Setujui Klaim
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleReviewClaim(claim.id, 'ditolak')}
                        className="px-3 py-1.5 text-xs font-medium text-rose-800 border border-rose-300 rounded-md hover:bg-rose-50 cursor-pointer"
                      >
                        Tolak
                      </button>
                    </div>
                  )}
                  {claim.item_status && (
                    <div className="text-xs text-slate-500">
                      Status barang: <ItemStatusText status={claim.item_status} />
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-sm text-left min-w-[680px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Waktu (WIB)</th>
                <th className="px-4 py-3">Kode</th>
                <th className="px-4 py-3">Aksi</th>
                <th className="px-4 py-3">Pelaku</th>
                <th className="px-4 py-3">Catatan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((log) => (
                <tr key={log.id}>
                  <td className="px-4 py-2.5 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                    {formatJakartaDateTime(log.created_at)}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs text-slate-700 whitespace-nowrap">
                    {log.tracking_code}
                  </td>
                  <td className="px-4 py-2.5 text-xs font-medium text-slate-900 whitespace-nowrap">
                    {log.action}
                  </td>
                  <td className="px-4 py-2.5 text-xs text-slate-700 whitespace-nowrap">
                    {log.actor_name}
                  </td>
                  <td className="px-4 py-2.5 text-xs text-slate-600">
                    {log.note}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
