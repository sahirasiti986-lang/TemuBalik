import { useEffect, useRef, useState } from 'react';
import { ArrowRight, RotateCcw, Search } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { Item, MetaConfig, PageRoute, Stats } from '../types.ts';
import { ItemCard } from '../components/ItemCard.tsx';

const HERO_IMAGE = '/src/assets/images/hero_temubalik_1798558289586.jpg';

interface CatalogPageProps {
  meta: MetaConfig | null;
  onNavigate: (route: PageRoute) => void;
}

export function CatalogPage({ meta, onNavigate }: CatalogPageProps) {
  const [items, setItems] = useState<Item[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [category, setCategory] = useState('');
  const [location, setLocation] = useState('');
  const [status, setStatus] = useState('');

  const catalogRef = useRef<HTMLElement | null>(null);

  const fetchCatalog = async (filters: {
    q: string;
    type: string;
    category: string;
    location: string;
    status: string;
  }) => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (filters.q.trim()) params.set('q', filters.q.trim());
      if (filters.type) params.set('type', filters.type);
      if (filters.category) params.set('category', filters.category);
      if (filters.location) params.set('location', filters.location);
      if (filters.status) params.set('status', filters.status);

      const [itemsRes, statsRes] = await Promise.all([
        apiFetch<{ items: Item[] }>(`/api/items?${params.toString()}`),
        apiFetch<Stats>('/api/stats'),
      ]);
      setItems(itemsRes.items);
      setStats(statsRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat katalog barang.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchCatalog({ q, type, category, location, status });
    }, 180);
    return () => clearTimeout(timer);
  }, [q, type, category, location, status]);

  const hasFilters = Boolean(q.trim() || type || category || location || status);

  const resetFilters = () => {
    setQ('');
    setType('');
    setCategory('');
    setLocation('');
    setStatus('');
  };

  const scrollToCatalog = () => {
    catalogRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const quickCategories = (meta?.categories ?? []).slice(0, 5);

  return (
    <div className="space-y-8">
      {/* Welcoming Split Hero Section */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-center">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 leading-[1.15]">
            Barang hilang lebih cepat ketemu, barang temuan lebih aman kembali.
          </h1>
          <p className="mt-3 text-base text-slate-600 leading-relaxed max-w-xl">
            Platform resmi pelaporan barang hilang dan ditemukan dengan verifikasi kepemilikan yang jujur dan pelacakan status yang transparan.
          </p>

          {/* Friendly inline hero search */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              scrollToCatalog();
            }}
            className="mt-6 flex flex-col sm:flex-row gap-2.5 max-w-xl"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Cari dompet, kunci, botol, atau kode TB-..."
                aria-label="Cari barang dari beranda"
                className="w-full pl-10 pr-4 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white transition-colors"
              />
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 text-sm font-medium text-white bg-teal-700 rounded-xl hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Cari Barang
            </button>
          </form>

          {/* Clear everyday quick actions */}
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate({ page: 'report', defaultType: 'ditemukan' })}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-800 hover:text-teal-900 underline decoration-teal-300 underline-offset-4 cursor-pointer"
            >
              Saya Menemukan Barang
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <button
              type="button"
              onClick={() => onNavigate({ page: 'report', defaultType: 'hilang' })}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700 hover:text-slate-900 underline decoration-slate-300 underline-offset-4 cursor-pointer"
            >
              Saya Kehilangan Barang
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 relative min-h-[220px] lg:min-h-full bg-slate-100 border-t lg:border-t-0 lg:border-l border-slate-200">
          <img
            src={HERO_IMAGE}
            alt="Meja informasi kampus TemuBalik yang terang dan rapi"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-slate-950/10 to-transparent" />
          <div className="absolute bottom-4 left-4 right-4 text-white">
            <p className="text-xs font-medium text-teal-100">Layanan Terverifikasi · Zona Waktu WIB</p>
            <p className="text-sm font-semibold mt-0.5 leading-snug">
              Setiap klaim diperiksa admin sebelum kontak serah-terima dibuka.
            </p>
          </div>
        </div>
      </section>

      {/* Simple KPI Summary Row */}
      <section aria-label="Ringkasan laporan" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Laporan Tayang', value: stats?.total_published ?? 0, tone: 'text-slate-900', sub: 'Sudah dimoderasi' },
          { label: 'Barang Hilang', value: stats?.total_hilang ?? 0, tone: 'text-rose-700', sub: 'Masih dicari' },
          { label: 'Barang Ditemukan', value: stats?.total_ditemukan ?? 0, tone: 'text-teal-700', sub: 'Menunggu pemilik' },
          { label: 'Sudah Dikembalikan', value: stats?.total_dikembalikan ?? 0, tone: 'text-emerald-700', sub: 'Selesai serah-terima' },
        ].map((metric) => (
          <div key={metric.label} className="bg-white border border-slate-200 rounded-2xl px-5 py-4">
            <div className="text-xs font-medium text-slate-500">{metric.label}</div>
            <div className={`mt-1 text-2xl sm:text-3xl font-bold tabular-nums ${metric.tone}`}>
              {stats ? metric.value : '—'}
            </div>
            <div className="mt-0.5 text-xs text-slate-500">{metric.sub}</div>
          </div>
        ))}
      </section>

      {/* 3-Step "Cara Kerja" Strip for first-time friendliness */}
      <section aria-label="Cara kerja TemuBalik" className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          {
            step: '01.',
            title: 'Laporkan Barang',
            desc: 'Tulis lokasi, tanggal, dan ciri umum. Foto opsional membantu pemilik mengenali barang lebih cepat.',
          },
          {
            step: '02.',
            title: 'Verifikasi Kepemilikan',
            desc: 'Pemilik asli mengajukan klaim dengan menyebutkan ciri khusus yang tidak ditampilkan di publik.',
          },
          {
            step: '03.',
            title: 'Serah-Terima Aman',
            desc: 'Setelah admin menyetujui klaim, kontak dibuka agar barang bisa diambil di pos resmi.',
          },
        ].map((item) => (
          <div key={item.step} className="bg-teal-50/60 border border-teal-100 rounded-2xl p-5">
            <div className="text-sm font-bold text-teal-800">{item.step} {item.title}</div>
            <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{item.desc}</p>
          </div>
        ))}
      </section>

      {/* Search & Filters */}
      <section ref={catalogRef} aria-label="Pencarian dan filter" className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 scroll-mt-20">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Interactive segmented control for report type */}
          <div role="tablist" aria-label="Jenis laporan" className="inline-flex items-center p-1 bg-slate-100 rounded-xl shrink-0 self-start">
            {[
              { value: '', label: 'Semua' },
              { value: 'ditemukan', label: 'Ditemukan' },
              { value: 'hilang', label: 'Hilang' },
            ].map((tab) => (
              <button
                key={tab.value || 'all'}
                role="tab"
                type="button"
                aria-selected={type === tab.value}
                onClick={() => setType(tab.value)}
                className={`px-4 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                  type === tab.value
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="text-xs text-slate-500 tabular-nums">
            Menampilkan <span className="font-semibold text-slate-800">{items.length}</span> laporan
          </div>
        </div>

        {/* One-click quick category buttons */}
        {quickCategories.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-500 mr-1">Kategori cepat:</span>
            {quickCategories.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(active ? '' : cat)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-teal-700 text-white border-teal-700'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-teal-300 hover:text-teal-800'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-3 items-center pt-1">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Filter kategori"
            className="w-full px-3 py-2 text-sm text-slate-800 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            <option value="">Semua kategori</option>
            {(meta?.categories ?? []).map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>

          <select
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            aria-label="Filter lokasi"
            className="w-full px-3 py-2 text-sm text-slate-800 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            <option value="">Semua lokasi</option>
            {(meta?.locations ?? []).map((loc) => (
              <option key={loc} value={loc}>{loc}</option>
            ))}
          </select>

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            aria-label="Filter status barang"
            className="w-full px-3 py-2 text-sm text-slate-800 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            <option value="">Semua status</option>
            <option value="aktif">Aktif</option>
            <option value="dalam_klaim">Dalam Verifikasi</option>
            <option value="dikembalikan">Dikembalikan</option>
            <option value="ditutup">Ditutup</option>
          </select>

          {hasFilters ? (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Filter
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate({ page: 'status' })}
              className="inline-flex items-center justify-center px-3 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Cek Kode Laporan
            </button>
          )}
        </div>
      </section>

      {/* Error Banner */}
      {error && (
        <div role="alert" className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 text-sm text-rose-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void fetchCatalog({ q, type, category, location, status })}
            className="px-3 py-1.5 text-xs font-semibold text-rose-800 bg-white border border-rose-300 rounded-lg hover:bg-rose-100 whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {/* Catalog Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="bg-white border border-slate-200 rounded-2xl overflow-hidden animate-pulse">
              <div className="aspect-[4/3] bg-slate-200" />
              <div className="p-5 space-y-2.5">
                <div className="h-3 w-28 bg-slate-200 rounded" />
                <div className="h-5 w-3/4 bg-slate-200 rounded" />
                <div className="h-3.5 w-full bg-slate-100 rounded" />
                <div className="h-3.5 w-2/3 bg-slate-100 rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl px-6 py-14 text-center">
          <h2 className="text-lg font-semibold text-slate-900">Tidak ada barang yang cocok</h2>
          <p className="mt-1.5 text-sm text-slate-600 max-w-md mx-auto">
            {hasFilters
              ? 'Coba ubah kata kunci pencarian atau hapus beberapa filter untuk melihat laporan lainnya.'
              : 'Belum ada laporan yang tayang saat ini. Jadilah yang pertama melaporkan barang hilang atau ditemukan.'}
          </p>
          <div className="mt-5 flex items-center justify-center gap-3">
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Tampilkan Semua
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate({ page: 'report' })}
              className="px-4 py-2 text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
            >
              Buat Laporan Baru
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {items.map((item) => (
            <ItemCard
              key={item.id}
              item={item}
              onSelect={(selected) => onNavigate({ page: 'detail', idOrCode: selected.tracking_code })}
            />
          ))}
        </div>
      )}
    </div>
  );
}
