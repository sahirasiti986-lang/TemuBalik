import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Search } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { formatJakartaDateTime } from '../lib/format.ts';
import type { Claim, Item, PageRoute, StatusLog, User } from '../types.ts';
import { ClaimStatusText, ItemStatusText, ModerationText, ReportTypeText } from '../components/StatusText.tsx';

interface StatusPageProps {
  initialCode?: string;
  user: User | null;
  onNavigate: (route: PageRoute) => void;
}

type TrackResult =
  | { kind: 'item'; item: Item; logs: StatusLog[] }
  | { kind: 'claim'; claim: Claim; logs: StatusLog[] };

export function StatusPage({ initialCode = '', user, onNavigate }: StatusPageProps) {
  const [code, setCode] = useState(initialCode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<TrackResult | null>(null);

  const [myReports, setMyReports] = useState<Item[]>([]);
  const [myClaims, setMyClaims] = useState<Claim[]>([]);
  const [loadingMy, setLoadingMy] = useState(false);

  const runTrack = async (targetCode: string) => {
    const trimmed = targetCode.trim().toUpperCase();
    if (!trimmed) return;
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const data = await apiFetch<TrackResult>(`/api/track/${encodeURIComponent(trimmed)}`);
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kode pelacakan tidak ditemukan.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialCode) {
      setCode(initialCode);
      void runTrack(initialCode);
    }
  }, [initialCode]);

  useEffect(() => {
    if (!user) {
      setMyReports([]);
      setMyClaims([]);
      return;
    }
    setLoadingMy(true);
    Promise.all([
      apiFetch<{ items: Item[] }>('/api/my/reports'),
      apiFetch<{ claims: Claim[] }>('/api/my/claims'),
    ])
      .then(([reportsRes, claimsRes]) => {
        setMyReports(reportsRes.items);
        setMyClaims(claimsRes.claims);
      })
      .catch(() => {
        // Keep page usable even if personal fetch fails
      })
      .finally(() => setLoadingMy(false));
  }, [user?.id]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runTrack(code);
  };

  return (
    <div className="space-y-8 max-w-4xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">Cek Status Laporan &amp; Klaim</h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Masukkan kode laporan (<span className="font-mono">TB-...</span>) atau kode klaim (<span className="font-mono">KL-...</span>) untuk memantau progres verifikasi.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="Contoh: TB-20261226-KTM1"
            aria-label="Kode pelacakan"
            className="w-full pl-10 pr-4 py-2.5 text-sm font-mono uppercase bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
          />
        </div>
        <button
          type="submit"
          disabled={loading || !code.trim()}
          className="px-5 py-2.5 text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {loading ? 'Mencari...' : 'Lacak Status'}
        </button>
      </form>

      {error && (
        <div role="alert" className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {result && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          {result.kind === 'item' ? (
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-600 mb-1.5">
                  <span className="font-mono font-medium text-slate-800">{result.item.tracking_code}</span>
                  <span>·</span>
                  <ReportTypeText type={result.item.report_type} />
                  <span>·</span>
                  <span>{result.item.location}</span>
                </div>
                <h2 className="text-xl font-bold text-slate-900">{result.item.title}</h2>
              </div>
              <div className="flex flex-col sm:items-end gap-1 text-sm shrink-0">
                <ItemStatusText status={result.item.status} />
                <ModerationText status={result.item.moderation_status} />
              </div>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-600 mb-1.5">
                  <span className="font-mono font-medium text-slate-800">{result.claim.claim_code}</span>
                  <span>·</span>
                  <span>Barang: {result.claim.tracking_code}</span>
                </div>
                <h2 className="text-xl font-bold text-slate-900">{result.claim.item_title}</h2>
                {result.claim.admin_note && (
                  <p className="mt-1.5 text-sm text-slate-700">Catatan admin: {result.claim.admin_note}</p>
                )}
              </div>
              <div className="shrink-0">
                <ClaimStatusText status={result.claim.status} />
              </div>
            </div>
          )}

          <div>
            <h3 className="text-sm font-semibold text-slate-900 mb-3">Riwayat Perubahan</h3>
            <ol className="space-y-3">
              {result.logs.map((log) => (
                <li key={log.id} className="text-sm border-b border-slate-100 last:border-0 pb-3 last:pb-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-medium text-slate-900">{log.action}</span>
                    <span className="text-xs text-slate-500 tabular-nums">{formatJakartaDateTime(log.created_at)}</span>
                  </div>
                  {log.note && <p className="text-xs text-slate-600 mt-0.5">{log.note}</p>}
                </li>
              ))}
            </ol>
          </div>
        </section>
      )}

      {/* Personal History when signed in */}
      {user && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <section className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="text-base font-semibold text-slate-900 mb-3">Laporan Saya</h2>
            {loadingMy ? (
              <p className="text-sm text-slate-500">Memuat...</p>
            ) : myReports.length === 0 ? (
              <p className="text-sm text-slate-500">Belum ada laporan yang Anda kirim.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {myReports.map((item) => (
                  <li key={item.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onNavigate({ page: 'detail', idOrCode: item.tracking_code })}
                        className="text-sm font-semibold text-slate-900 hover:text-teal-700 text-left truncate block w-full cursor-pointer"
                      >
                        {item.title}
                      </button>
                      <div className="text-xs text-slate-500 font-mono mt-0.5">{item.tracking_code}</div>
                    </div>
                    <div className="text-xs shrink-0">
                      <ModerationText status={item.moderation_status} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="text-base font-semibold text-slate-900 mb-3">Klaim Saya</h2>
            {loadingMy ? (
              <p className="text-sm text-slate-500">Memuat...</p>
            ) : myClaims.length === 0 ? (
              <p className="text-sm text-slate-500">Belum ada pengajuan klaim.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {myClaims.map((claim) => (
                  <li key={claim.id} className="py-3 space-y-1">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">{claim.item_title}</div>
                        <div className="text-xs text-slate-500 font-mono">{claim.claim_code}</div>
                      </div>
                      <div className="text-xs shrink-0">
                        <ClaimStatusText status={claim.status} />
                      </div>
                    </div>
                    {claim.status === 'disetujui' && (
                      <div className="text-xs text-emerald-800">
                        Kontak serah-terima: <span className="font-medium">{claim.item_contact}</span>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
