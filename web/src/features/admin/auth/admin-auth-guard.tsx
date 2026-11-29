'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { LoadingState } from '@/components/admin/loading-state';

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
      <div className="min-h-screen bg-[#f7f8ff]">
        <div className="mx-auto max-w-[1500px] p-4 md:p-7">
          <LoadingState variant="statistics" label="Đang xác thực phiên quản trị…" />
        </div>
      </div>
    );
  }

  return children;
}
