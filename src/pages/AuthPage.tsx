import { useState } from 'react';
import type { FormEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { apiFetch, setAuthToken } from '../lib/api.ts';
import type { MetaConfig, PageRoute, User } from '../types.ts';
import { BrandLogo } from '../components/BrandLogo.tsx';

interface AuthPageProps {
  initialMode?: 'login' | 'register' | 'setup-admin';
  meta: MetaConfig | null;
  onAuthSuccess: (user: User) => void;
  onAdminClaimed: () => void;
  onNavigate: (route: PageRoute) => void;
}

export function AuthPage({
  initialMode = 'login',
  meta,
  onAuthSuccess,
  onAdminClaimed,
  onNavigate,
}: AuthPageProps) {
  const adminUnconfigured = meta !== null && !meta.adminConfigured;
  const [mode, setMode] = useState<'login' | 'register' | 'setup-admin'>(
    initialMode === 'setup-admin' && adminUnconfigured ? 'setup-admin' : initialMode === 'register' ? 'register' : 'login'
  );

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [studentId, setStudentId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const endpoint =
        mode === 'login'
          ? '/api/auth/login'
          : mode === 'setup-admin'
          ? '/api/auth/setup-admin'
          : '/api/auth/register';

      const payload =
        mode === 'login'
          ? { email, password }
          : { name, email, phone, student_id: studentId, password };

      const res = await apiFetch<{ token: string; user: User }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      setAuthToken(res.token);
      if (mode === 'setup-admin') {
        onAdminClaimed();
      }
      onAuthSuccess(res.user);
      onNavigate({ page: res.user.role === 'admin' ? 'admin' : 'catalog' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Autentikasi gagal.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto py-4 space-y-5">
      <div className="text-center flex flex-col items-center">
        <BrandLogo size="lg" showWordmark={false} className="mb-3" />
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          {mode === 'login'
            ? 'Masuk ke TemuBalik'
            : mode === 'setup-admin'
            ? 'Aktifkan Administrator Pertama'
            : 'Daftar Akun Baru'}
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 max-w-sm">
          {mode === 'login'
            ? 'Kelola laporan, pengajuan klaim, atau moderasi admin.'
            : mode === 'setup-admin'
            ? 'Belum ada admin yang terdaftar. Form ini terkunci otomatis setelah akun admin pertama dibuat.'
            : 'Daftar untuk melaporkan barang hilang atau mengajukan klaim kepemilikan.'}
        </p>
      </div>

      {/* Mode Tabs */}
      <div className="flex p-1 bg-slate-200/70 rounded-xl">
        <button
          type="button"
          onClick={() => { setMode('login'); setError(''); }}
          className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
            mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Masuk
        </button>
        <button
          type="button"
          onClick={() => { setMode('register'); setError(''); }}
          className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
            mode === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Daftar
        </button>
        {adminUnconfigured && (
          <button
            type="button"
            onClick={() => { setMode('setup-admin'); setError(''); }}
            className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              mode === 'setup-admin' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Setup Admin
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        {mode !== 'login' && (
          <>
            <div>
              <label htmlFor="auth-name" className="block text-sm font-medium text-slate-800 mb-1">
                Nama lengkap
              </label>
              <input
                id="auth-name"
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="auth-nim" className="block text-sm font-medium text-slate-800 mb-1">
                  NIM / ID (opsional)
                </label>
                <input
                  id="auth-nim"
                  type="text"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
              <div>
                <label htmlFor="auth-phone" className="block text-sm font-medium text-slate-800 mb-1">
                  No. HP (opsional)
                </label>
                <input
                  id="auth-phone"
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            </div>
          </>
        )}

        <div>
          <label htmlFor="auth-email" className="block text-sm font-medium text-slate-800 mb-1">
            Email
          </label>
          <input
            id="auth-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>

        <div>
          <label htmlFor="auth-password" className="block text-sm font-medium text-slate-800 mb-1">
            Kata sandi
          </label>
          <div className="relative">
            <input
              id="auth-password"
              type={showPassword ? 'text' : 'password'}
              required
              minLength={mode === 'login' ? 1 : 8}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'login' ? '' : 'Minimal 8 karakter'}
              className="w-full pl-3.5 pr-10 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {error && (
          <div role="alert" className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-sm text-rose-800">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-2.5 text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer"
        >
          {submitting
            ? 'Memproses...'
            : mode === 'login'
            ? 'Masuk'
            : mode === 'setup-admin'
            ? 'Buat Akun Administrator'
            : 'Daftar'}
        </button>
      </form>
    </div>
  );
}
