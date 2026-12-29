import type { PageRoute } from '../types.ts';

interface GuidePageProps {
  onNavigate: (route: PageRoute) => void;
}

export function GuidePage({ onNavigate }: GuidePageProps) {
  const sections = [
    {
      num: '01.',
      title: 'Alur Pelaporan Barang',
      items: [
        'Masuk atau daftar akun agar setiap laporan memiliki penanggung jawab yang jelas.',
        'Isi detail barang: jenis (Hilang / Ditemukan), kategori, lokasi, tanggal kejadian (WIB), dan ciri umum.',
        'Hindari menuliskan data sensitif pada deskripsi publik (misalnya nomor KTP, NIM penuh, atau isi lengkap dompet).',
        'Unggah foto berformat JPG, PNG, atau WEBP maksimal 2 MB. Jika tidak ada foto, katalog menampilkan placeholder standar.',
        'Laporan pengguna akan diperiksa admin sebelum tayang di katalog publik.',
      ],
    },
    {
      num: '02.',
      title: 'Syarat Verifikasi Klaim',
      items: [
        'Pengaju klaim wajib masuk terlebih dahulu dan menyebutkan ciri khusus yang tidak tercantum di katalog publik.',
        'Sistem membatasi satu klaim aktif per pengguna untuk setiap barang guna mencegah spam dan klaim ganda.',
        'Kontak pelapor atau titik pengambilan hanya dibuka setelah admin menyetujui klaim.',
        'Admin berhak menolak klaim apabila bukti yang disampaikan belum mencukupi atau bertentangan.',
      ],
    },
    {
      num: '03.',
      title: 'Etika Serah-Terima Barang',
      items: [
        'Lakukan serah-terima di tempat terbuka atau pos resmi seperti Perpustakaan Pusat atau Pos Keamanan.',
        'Bawa identitas diri yang sah (KTM/KTP) untuk pencocokan ulang saat pengambilan.',
        'Pastikan kedua pihak memeriksa kondisi barang sebelum status diubah menjadi Dikembalikan.',
        'Tidak diperbolehkan meminta imbalan paksa atas pengembalian barang temuan.',
      ],
    },
    {
      num: '04.',
      title: 'Aturan Keamanan & Privasi',
      items: [
        'Seluruh waktu pencatatan menggunakan zona waktu Asia/Jakarta (WIB).',
        'File gambar pengguna divalidasi ekstensi, MIME type, serta tanda tangan file (magic byte) dan disimpan terpisah dari aset statis.',
        'Gunakan kode TB-XXXX atau KL-XXXX pada halaman Cek Status untuk memantau perkembangan secara transparan.',
      ],
    },
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div className="pb-6 border-b border-slate-200">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">Panduan Penggunaan TemuBalik</h1>
        <p className="mt-2 text-base text-slate-600 leading-relaxed">
          Pedoman pelaporan, verifikasi kepemilikan, dan etika serah-terima agar proses pengembalian barang berlangsung aman dan adil.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {sections.map((section) => (
          <section key={section.num} className="bg-white border border-slate-200 rounded-xl p-6">
            <h2 className="text-lg font-semibold text-slate-900 mb-3">
              {section.num} {section.title}
            </h2>
            <ul className="space-y-2.5 text-sm text-slate-600 leading-relaxed list-disc pl-5">
              {section.items.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Siap melaporkan atau mencari barang?</h3>
          <p className="text-sm text-slate-600 mt-0.5">Kembali ke katalog atau kirim laporan baru sekarang.</p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate({ page: 'catalog' })}
            className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Lihat Katalog
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ page: 'report' })}
            className="px-4 py-2 text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
          >
            Buat Laporan
          </button>
        </div>
      </div>
    </div>
  );
}
