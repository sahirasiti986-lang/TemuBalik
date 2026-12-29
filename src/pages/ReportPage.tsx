import { useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { CheckCircle2, Upload, X } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { todayInputValue } from '../lib/format.ts';
import type { Item, MetaConfig, PageRoute, ReportType, User } from '../types.ts';

interface ReportPageProps {
  meta: MetaConfig | null;
  user: User | null;
  defaultType?: ReportType;
  onNavigate: (route: PageRoute) => void;
}

export function ReportPage({ meta, user, defaultType = 'ditemukan', onNavigate }: ReportPageProps) {
  const [reportType, setReportType] = useState<ReportType>(defaultType);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(meta?.categories[0] ?? 'Kartu Identitas');
  const [location, setLocation] = useState(meta?.locations[0] ?? 'Perpustakaan Pusat');
  const [incidentDate, setIncidentDate] = useState(todayInputValue());
  const [description, setDescription] = useState('');
  const [verificationHint, setVerificationHint] = useState('');
  const [reporterContact, setReporterContact] = useState(user?.phone || user?.email || '');

  const [uploadedPath, setUploadedPath] = useState<string | null>(null);
  const [uploadName, setUploadName] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdItem, setCreatedItem] = useState<{ item: Item; message: string } | null>(null);

  if (!user) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-10 max-w-xl mx-auto text-center">
        <h1 className="text-2xl font-bold text-slate-900">Masuk untuk Membuat Laporan</h1>
        <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
          Setiap laporan barang hilang atau ditemukan tercatat atas nama akun terverifikasi agar mudah dilacak dan mencegah laporan spam.
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate({ page: 'auth', mode: 'login' })}
            className="px-5 py-2.5 text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
          >
            Masuk
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ page: 'auth', mode: 'register' })}
            className="px-5 py-2.5 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Daftar Akun
          </button>
        </div>
      </div>
    );
  }

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');

    const maxBytes = meta?.maxUploadBytes ?? 2 * 1024 * 1024;
    if (file.size > maxBytes) {
      setUploadError('Ukuran foto maksimal 2 MB.');
      e.target.value = '';
      return;
    }

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setUploadError('Format foto harus JPG, PNG, atau WEBP.');
      e.target.value = '';
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('photo', file);
      const res = await apiFetch<{ image_path: string; filename: string }>('/api/uploads', {
        method: 'POST',
        body: formData,
      });
      setUploadedPath(res.image_path);
      setUploadName(file.name);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Gagal mengunggah foto.');
      setUploadedPath(null);
      setUploadName('');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ item: Item; message: string }>('/api/items', {
        method: 'POST',
        body: JSON.stringify({
          report_type: reportType,
          title,
          category,
          location,
          incident_date: incidentDate,
          description,
          verification_hint: verificationHint,
          reporter_contact: reporterContact,
          image_path: uploadedPath,
        }),
      });
      setCreatedItem(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim laporan.');
    } finally {
      setSubmitting(false);
    }
  };

  if (createdItem) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 max-w-xl mx-auto space-y-4">
        <div className="flex items-center gap-2.5 text-emerald-700 font-semibold">
          <CheckCircle2 className="w-5 h-5" />
          Laporan Berhasil Tercatat
        </div>
        <h1 className="text-2xl font-bold text-slate-900">{createdItem.item.title}</h1>
        <p className="text-sm text-slate-600">{createdItem.message}</p>
        <div className="p-4 bg-teal-50/60 border border-teal-200 rounded-xl">
          <div className="text-xs text-teal-800">Simpan kode pelacakan Anda</div>
          <div className="mt-1 text-xl font-mono font-semibold text-slate-900 tabular-nums">
            {createdItem.item.tracking_code}
          </div>
        </div>
        <div className="flex flex-wrap gap-3 pt-2">
          <button
            type="button"
            onClick={() => onNavigate({ page: 'status', code: createdItem.item.tracking_code })}
            className="px-4 py-2 text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
          >
            Cek Status Laporan
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ page: 'catalog' })}
            className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Kembali ke Katalog
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">Buat Laporan Baru</h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Lengkapi informasi barang dengan jujur. Laporan pengguna baru akan dimoderasi admin sebelum tampil di katalog publik.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5">
        <div>
          <span className="block text-sm font-medium text-slate-800 mb-2">Jenis laporan</span>
          <div className="inline-flex p-1 bg-slate-100 rounded-xl">
            {(['ditemukan', 'hilang'] as ReportType[]).map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => setReportType(val)}
                className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                  reportType === val ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {val === 'ditemukan' ? 'Saya Menemukan Barang' : 'Saya Kehilangan Barang'}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label htmlFor="report-title" className="block text-sm font-medium text-slate-800 mb-1">
              Nama barang
            </label>
            <input
              id="report-title"
              type="text"
              required
              minLength={4}
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Kartu Mahasiswa Biru dengan Lanyard"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>

          <div>
            <label htmlFor="report-category" className="block text-sm font-medium text-slate-800 mb-1">
              Kategori
            </label>
            <select
              id="report-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              {(meta?.categories ?? []).map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="report-location" className="block text-sm font-medium text-slate-800 mb-1">
              Lokasi kejadian
            </label>
            <select
              id="report-location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              {(meta?.locations ?? []).map((loc) => (
                <option key={loc} value={loc}>{loc}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="report-date" className="block text-sm font-medium text-slate-800 mb-1">
              Tanggal kejadian (WIB)
            </label>
            <input
              id="report-date"
              type="date"
              required
              value={incidentDate}
              onChange={(e) => setIncidentDate(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 tabular-nums"
            />
          </div>

          <div>
            <label htmlFor="report-contact" className="block text-sm font-medium text-slate-800 mb-1">
              Kontak pelapor / titik titip
            </label>
            <input
              id="report-contact"
              type="text"
              required
              minLength={5}
              value={reporterContact}
              onChange={(e) => setReporterContact(e.target.value)}
              placeholder="Nomor WhatsApp / Pos Keamanan"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>
        </div>

        <div>
          <label htmlFor="report-desc" className="block text-sm font-medium text-slate-800 mb-1">
            Deskripsi barang (jangan cantumkan data sensitif)
          </label>
          <textarea
            id="report-desc"
            required
            minLength={10}
            maxLength={1200}
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Jelaskan warna, ukuran, kondisi, dan lokasi spesifik ditemukannya atau hilangnya barang."
            className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>

        <div>
          <label htmlFor="report-hint" className="block text-sm font-medium text-slate-800 mb-1">
            Pertanyaan verifikasi pemilik (opsional)
          </label>
          <input
            id="report-hint"
            type="text"
            maxLength={300}
            value={verificationHint}
            onChange={(e) => setVerificationHint(e.target.value)}
            placeholder="Contoh: Sebutkan stiker di bagian bawah botol atau isi kartu."
            className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>

        {/* Upload foto */}
        <div>
          <span className="block text-sm font-medium text-slate-800 mb-1">
            Foto barang (opsional, JPG / PNG / WEBP maks. 2 MB)
          </span>
          {uploadedPath ? (
            <div className="flex items-center gap-4 p-3 border border-slate-200 rounded-xl bg-slate-50">
              <img
                src={uploadedPath}
                alt="Pratinjau foto unggahan"
                className="w-20 h-16 object-cover rounded-lg border border-slate-200"
              />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium text-slate-800 truncate">{uploadName}</div>
                <div className="text-xs text-emerald-700">Foto tervalidasi dan tersimpan aman di server.</div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setUploadedPath(null);
                  setUploadName('');
                }}
                aria-label="Hapus foto"
                className="p-1.5 text-slate-500 hover:text-rose-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <label className="flex flex-col items-center justify-center px-4 py-6 border border-dashed border-slate-300 rounded-xl bg-slate-50 hover:bg-teal-50/40 hover:border-teal-300 transition-colors cursor-pointer">
              <Upload className="w-5 h-5 text-teal-700 mb-1.5" />
              <span className="text-sm font-medium text-slate-800">
                {uploading ? 'Memvalidasi dan mengunggah...' : 'Pilih foto barang'}
              </span>
              <span className="text-xs text-slate-500 mt-0.5">
                Jika tanpa foto, katalog akan menampilkan gambar placeholder standar.
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                disabled={uploading}
                className="sr-only"
              />
            </label>
          )}
          {uploadError && (
            <p role="alert" className="mt-2 text-xs text-rose-700 font-medium">{uploadError}</p>
          )}
        </div>

        {error && (
          <div role="alert" className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-sm text-rose-800">
            {error}
          </div>
        )}

        <div className="flex items-center gap-3 pt-2">
          <button
            type="submit"
            disabled={submitting || uploading}
            className="px-5 py-2.5 text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {submitting ? 'Menyimpan laporan...' : 'Kirim Laporan'}
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ page: 'catalog' })}
            className="px-4 py-2.5 text-sm font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
          >
            Batal
          </button>
        </div>
      </form>
    </div>
  );
}
