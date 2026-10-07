'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import { AdminIcon } from '@/components/admin';

import { useAdminAuth } from '../auth/admin-auth-provider';
import { adminErrorMessage } from '../lib/api-error';

export function LoginScreen() {
  const router = useRouter();
  const { session, loading: sessionLoading, login } = useAdminAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const submittingRef = useRef(false);

  useEffect(() => {
    if (!sessionLoading && session) router.replace('/admin/dashboard');
  }, [router, session, sessionLoading]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submittingRef.current) return;
    submittingRef.current = true;
    setLoading(true);
    setError('');
    try {
      await login(email.trim(), password);
      const redirect = new URLSearchParams(window.location.search).get('redirect');
      router.replace(redirect?.startsWith('/admin/') ? redirect : '/admin/dashboard');
    } catch (loginError) {
      setError(adminErrorMessage(loginError));
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  return (
    <main className="relative grid min-h-screen place-items-center overflow-hidden bg-[#f8f8ff] px-4 py-10">
      <div className="absolute inset-x-0 bottom-0 h-72 bg-[radial-gradient(circle_at_50%_100%,rgba(2,132,199,0.13),transparent_68%)]" />
      <div className="relative w-full max-w-md">
        <section className="rounded-2xl border border-slate-200 bg-white p-7 shadow-[0_22px_70px_rgba(15,23,42,0.15)]">
          <div className="text-center">
            <span className="mx-auto grid size-12 place-items-center rounded-xl bg-sky-700 text-white shadow-lg shadow-sky-200">
              <AdminIcon className="size-6" name="map-pin" />
            </span>
            <p className="mt-4 text-2xl font-bold tracking-tight text-slate-950">WeGo</p>
            <span className="inline-flex rounded bg-sky-50 px-2 py-0.5 text-[9px] font-bold tracking-widest text-sky-700">
              OPS PORTAL
            </span>
            <h1 className="mt-5 text-lg font-bold text-slate-950">Đăng nhập Quản trị viên</h1>
            <p className="mt-1 text-xs text-slate-500">
              Hệ thống vận hành và điều phối nội bộ WeGo
            </p>
          </div>
          <form className="mt-6 space-y-4" onSubmit={submit}>
            <label className="block">
              <span className="text-xs font-semibold text-slate-700">Email quản trị</span>
              <div className="relative mt-1.5">
                <AdminIcon
                  className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                  name="user"
                />
                <input
                  className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 pl-10 pr-3 text-sm outline-none focus:border-sky-500 focus:bg-white focus:ring-2 focus:ring-sky-100"
                  autoComplete="username"
                  disabled={loading}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  type="email"
                  value={email}
                />
              </div>
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-slate-700">Mật khẩu</span>
              <div className="relative mt-1.5">
                <AdminIcon
                  className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                  name="shield"
                />
                <input
                  className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 pl-10 pr-10 text-sm outline-none focus:border-sky-500 focus:bg-white focus:ring-2 focus:ring-sky-100"
                  autoComplete="current-password"
                  disabled={loading}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                />
                <button
                  aria-label="Hiện mật khẩu"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                  disabled={loading}
                  onClick={() => setShowPassword((value) => !value)}
                  type="button"
                >
                  <AdminIcon className="size-4" name="eye" />
                </button>
              </div>
            </label>
            {error && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                {error}
              </div>
            )}
            <button
              className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-sky-700 text-sm font-bold text-white shadow-md transition hover:bg-sky-800 disabled:opacity-60"
              disabled={loading}
              type="submit"
            >
              <AdminIcon
                className={`size-4 ${loading ? 'animate-spin' : ''}`}
                name={loading ? 'refresh' : 'shield'}
              />
              {loading ? 'Đang xác thực...' : 'Đăng nhập vào hệ thống'}
            </button>
          </form>
        </section>
        <p className="mt-6 text-center text-[11px] leading-5 text-slate-500">
          Chỉ dành riêng cho nhân viên vận hành WeGo. Nghiêm cấm mọi hành vi truy cập trái phép.
        </p>
      </div>
    </main>
  );
}
