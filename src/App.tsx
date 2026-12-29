import { useEffect, useState } from 'react';
import { apiFetch, setAuthToken } from './lib/api.ts';
import type { MetaConfig, PageRoute, User } from './types.ts';
import { Header } from './components/Header.tsx';
import { BrandLogo } from './components/BrandLogo.tsx';
import { CatalogPage } from './pages/CatalogPage.tsx';
import { ItemDetailPage } from './pages/ItemDetailPage.tsx';
import { ReportPage } from './pages/ReportPage.tsx';
import { StatusPage } from './pages/StatusPage.tsx';
import { GuidePage } from './pages/GuidePage.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import { AdminPage } from './pages/AdminPage.tsx';

export default function App() {
  const [route, setRoute] = useState<PageRoute>({ page: 'catalog' });
  const [user, setUser] = useState<User | null>(null);
  const [meta, setMeta] = useState<MetaConfig | null>(null);

  const loadMeta = async () => {
    try {
      const data = await apiFetch<MetaConfig>('/api/meta');
      setMeta(data);
    } catch {
      // Non-fatal; individual pages handle API errors visibly
    }
  };

  useEffect(() => {
    void loadMeta();
  }, []);

  const navigate = (next: PageRoute) => {
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLogout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session state even if network logout fails
    } finally {
      setAuthToken(null);
      setUser(null);
      navigate({ page: 'catalog' });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f7f8fa] text-slate-900">
      <Header route={route} user={user} onNavigate={navigate} onLogout={handleLogout} />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-8">
        {route.page === 'catalog' && <CatalogPage meta={meta} onNavigate={navigate} />}
        {route.page === 'detail' && (
          <ItemDetailPage idOrCode={route.idOrCode} user={user} onNavigate={navigate} />
        )}
        {route.page === 'report' && (
          <ReportPage
            key={route.defaultType ?? 'default'}
            meta={meta}
            user={user}
            defaultType={route.defaultType}
            onNavigate={navigate}
          />
        )}
        {route.page === 'status' && (
          <StatusPage initialCode={route.code} user={user} onNavigate={navigate} />
        )}
        {route.page === 'guide' && <GuidePage onNavigate={navigate} />}
        {route.page === 'auth' && (
          <AuthPage
            initialMode={route.mode}
            meta={meta}
            onAuthSuccess={(u) => setUser(u)}
            onAdminClaimed={() => {
              void loadMeta();
            }}
            onNavigate={navigate}
          />
        )}
        {route.page === 'admin' && <AdminPage user={user} onNavigate={navigate} />}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <BrandLogo size="sm" />
            <p className="text-xs text-slate-500">
              Menghubungkan pelapor dan pemilik secara aman &amp; terverifikasi · Zona waktu WIB
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-slate-600">
            <button type="button" onClick={() => navigate({ page: 'catalog' })} className="hover:text-teal-700 cursor-pointer">
              Katalog
            </button>
            <button type="button" onClick={() => navigate({ page: 'report' })} className="hover:text-teal-700 cursor-pointer">
              Buat Laporan
            </button>
            <button type="button" onClick={() => navigate({ page: 'status' })} className="hover:text-teal-700 cursor-pointer">
              Cek Status
            </button>
            <button type="button" onClick={() => navigate({ page: 'guide' })} className="hover:text-teal-700 cursor-pointer">
              Panduan
            </button>
            <button
              type="button"
              onClick={() =>
                navigate(
                  user?.role === 'admin'
                    ? { page: 'admin' }
                    : { page: 'auth', mode: meta && !meta.adminConfigured ? 'setup-admin' : 'login' }
                )
              }
              className="hover:text-teal-700 cursor-pointer"
            >
              {user?.role === 'admin' ? 'Panel Admin' : meta && !meta.adminConfigured ? 'Setup Admin' : 'Masuk'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
