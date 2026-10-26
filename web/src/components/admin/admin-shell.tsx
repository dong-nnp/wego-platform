'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { useRef, useState } from 'react';

import { useAdminAuth } from '@/features/admin/auth/admin-auth-provider';
import { adminLabel } from '@/features/admin/lib/admin-labels';
import { invalidateAdminQueries } from '@/features/admin/store/admin-query-store';
import type { AdminIconName } from './admin-icon';
import { AdminIcon } from './admin-icon';

const navigation: Array<{ href: string; label: string; icon: AdminIconName }> = [
  { href: '/admin/dashboard', label: 'Tổng quan', icon: 'dashboard' },
  { href: '/admin/users', label: 'Người dùng', icon: 'users' },
  { href: '/admin/places', label: 'Địa điểm', icon: 'map-pin' },
  { href: '/admin/statistics', label: 'Thống kê', icon: 'chart' },
  { href: '/admin/payments', label: 'Thanh toán', icon: 'card' },
  { href: '/admin/audit-logs', label: 'Nhật ký quản trị', icon: 'history' },
];

const pageTitles: Record<string, string> = {
  dashboard: 'Tổng quan vận hành',
  users: 'Quản lý người dùng',
  places: 'Quản lý địa điểm',
  statistics: 'Thống kê truy cập',
  payments: 'Quản lý thanh toán',
  'audit-logs': 'Nhật ký quản trị',
};

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { session, logout } = useAdminAuth();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const loggingOutRef = useRef(false);
  const segment = pathname.split('/')[2] || 'dashboard';
  const pageTitle = pageTitles[segment] ?? 'Cổng Điều Hành Du Lịch';

  return (
    <div className="min-h-screen bg-[#f7f8ff] text-slate-900">
      {open && (
        <button
          aria-label="Đóng menu"
          className="fixed inset-0 z-30 bg-slate-950/45 lg:hidden"
          onClick={() => setOpen(false)}
          type="button"
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[260px] flex-col bg-[#19243a] text-slate-100 shadow-xl transition-transform lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/8 px-5">
          <Link
            className="flex items-center gap-3"
            href="/admin/dashboard"
            onClick={() => setOpen(false)}
          >
            <span className="flex flex-col items-start">
              <Image
                alt="WeGo"
                className="h-10 w-auto object-contain"
                height={73}
                priority
                src="/admin/images/wego-logo-white.png"
                width={215}
              />
              <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-sky-300">
                Điều hành
              </span>
            </span>
          </Link>
        </div>

        <div className="px-5 pb-2 pt-6 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
          Quản trị hệ thống
        </div>
        <nav className="flex-1 space-y-1 px-3">
          {navigation.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
                  active
                    ? 'bg-sky-700 font-semibold text-white shadow-sm'
                    : 'text-slate-300 hover:bg-white/7 hover:text-white'
                }`}
                href={item.href}
                key={item.href}
                onClick={(event) => {
                  setOpen(false);
                  if (
                    item.href === '/admin/dashboard' &&
                    pathname === item.href &&
                    !event.ctrlKey &&
                    !event.metaKey &&
                    !event.shiftKey &&
                    !event.altKey
                  )
                    invalidateAdminQueries('dashboard');
                }}
              >
                <AdminIcon className="size-[18px]" name={item.icon} />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </aside>

      <div className="lg:pl-[260px]">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200/80 bg-white/95 px-4 shadow-sm backdrop-blur md:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              onClick={() => setOpen(true)}
              type="button"
            >
              <AdminIcon className="size-5" name="menu" />
            </button>
            <div className="hidden items-center gap-2 text-xs text-slate-500 sm:flex">
              <span className="font-medium">Hệ thống WeGo</span>
              <span>/</span>
              <strong className="truncate text-slate-800">{pageTitle}</strong>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden text-right md:block">
              <p className="text-xs font-semibold text-slate-800">{session?.fullName}</p>
              <p className="text-[10px] font-semibold text-sky-700">
                {session ? adminLabel(session.role) : ''}
              </p>
            </div>
            <span className="grid size-9 place-items-center rounded-full bg-sky-100 text-xs font-bold text-sky-700 ring-2 ring-slate-100">
              {session?.fullName.split(' ').at(-1)?.charAt(0) ?? 'A'}
            </span>
            <button
              aria-label="Đăng xuất"
              className="rounded-lg p-2 text-rose-600 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={loggingOut}
              onClick={() => {
                if (loggingOutRef.current) return;
                loggingOutRef.current = true;
                setLoggingOut(true);
                void logout()
                  .catch(() => undefined)
                  .finally(() => {
                    loggingOutRef.current = false;
                    router.replace('/admin/login');
                    setLoggingOut(false);
                  });
              }}
              type="button"
            >
              <AdminIcon className={`size-5 ${loggingOut ? 'animate-pulse' : ''}`} name="logout" />
            </button>
          </div>
        </header>
        <main>{children}</main>
      </div>
    </div>
  );
}
