import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { PageRoute, User } from '../types.ts';
import { BrandLogo } from './BrandLogo.tsx';

interface HeaderProps {
  route: PageRoute;
  user: User | null;
  onNavigate: (route: PageRoute) => void;
  onLogout: () => void;
}

export function Header({ route, user, onNavigate, onLogout }: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  const navItems: { label: string; target: PageRoute; active: boolean }[] = [
    { label: 'Katalog', target: { page: 'catalog' }, active: route.page === 'catalog' || route.page === 'detail' },
    { label: 'Lapor', target: { page: 'report' }, active: route.page === 'report' },
    { label: 'Cek Status', target: { page: 'status' }, active: route.page === 'status' },
    { label: 'Panduan', target: { page: 'guide' }, active: route.page === 'guide' },
    ...(user?.role === 'admin'
      ? [{ label: 'Admin', target: { page: 'admin' as const }, active: route.page === 'admin' }]
      : []),
  ];

  const handleNav = (target: PageRoute) => {
    setMenuOpen(false);
    onNavigate(target);
  };

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200/90">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand logo & single-line wordmark */}
        <button
          type="button"
          onClick={() => handleNav({ page: 'catalog' })}
          className="cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 rounded-lg py-1"
          aria-label="Beranda TemuBalik"
        >
          <BrandLogo size="md" />
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav aria-label="Navigasi utama" className="hidden md:flex items-center gap-7">
          {navItems.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => handleNav(item.target)}
              className={`text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 rounded-t ${
                item.active
                  ? 'text-teal-700 border-teal-700'
                  : 'text-slate-600 border-transparent hover:text-slate-900 hover:border-slate-300'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="hidden md:flex items-center gap-3 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={onLogout}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 hover:border-slate-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title={`Keluar dari ${user.name} (${user.email})`}
            >
              Keluar
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleNav({ page: 'auth', mode: 'login' })}
              className="px-4 py-2 text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
            >
              Masuk
            </button>
          )}
        </div>

        {/* Mobile menu trigger */}
        <button
          type="button"
          onClick={() => setMenuOpen((o) => !o)}
          aria-label={menuOpen ? 'Tutup menu' : 'Buka menu'}
          className="md:hidden p-2 text-slate-700 hover:text-slate-900 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 cursor-pointer"
        >
          {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {menuOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1 shadow-lg">
          {navItems.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => handleNav(item.target)}
              className={`block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium cursor-pointer transition-colors ${
                item.active ? 'bg-teal-50 text-teal-800' : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              {item.label}
            </button>
          ))}
          <div className="pt-2 mt-1 border-t border-slate-100">
            {user ? (
              <div className="flex items-center justify-between px-3 py-2">
                <span className="text-xs font-medium text-slate-700 truncate pr-3">
                  Halo, {user.name.split(' ')[0]}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onLogout();
                  }}
                  className="text-sm font-medium text-rose-700 hover:text-rose-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Keluar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => handleNav({ page: 'auth', mode: 'login' })}
                className="w-full py-2.5 text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
              >
                Masuk / Daftar
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
