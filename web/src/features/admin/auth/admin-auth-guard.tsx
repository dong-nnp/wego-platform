'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';

import { useAdminAuth } from './admin-auth-provider';

export function AdminAuthGuard({ children }: { children: React.ReactNode }) {
  const { session, loading } = useAdminAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !session) {
      router.replace(`/admin/login?redirect=${encodeURIComponent(pathname)}`);
    }
  }, [loading, pathname, router, session]);

  if (loading || !session) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#f7f8ff] text-sm text-slate-500">
        Đang xác thực phiên quản trị…
      </div>
    );
  }

  return children;
}
