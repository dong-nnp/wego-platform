'use client';

import Link from 'next/link';

import { Content, ErrorState, LoadingState, PageHeader, StatCard } from '@/components/admin';

import { getAdminDashboard } from '../api/admin-dashboard.api';
import { DashboardCharts } from '../components/dashboard-charts';
import { useAdminQuery } from '../hooks/use-admin-query';
import { adminErrorMessage } from '../lib/api-error';

export function DashboardScreen() {
  const { data, error, loading, refetch } = useAdminQuery('dashboard', getAdminDashboard, {
    refreshOnMount: true,
  });

  return (
    <>
      <PageHeader
        description="Các số liệu vận hành hiện tại được tổng hợp trực tiếp từ hệ thống WeGo."
        eyebrow="Trực vận hành"
        icon="dashboard"
        title="Tổng quan vận hành"
      />
      <Content>
        {loading && <LoadingState variant="cards" label="Đang tải số liệu vận hành…" />}
        {error && <ErrorState message={adminErrorMessage(error)} onRetry={refetch} />}
        {data && (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              icon="refresh"
              label="Thanh toán cần đối soát"
              note="Giao dịch chờ thanh toán cần kiểm tra"
              value={data.pendingPayments}
            />
            <StatCard
              icon="alert"
              label="Lỗi chuyến đi 24h"
              note="Chuyến đi tạo không thành công"
              tone="slate"
              value={data.failedTripsLast24Hours}
            />
            <StatCard
              icon="user"
              label="Tài khoản bị khóa"
              note="Tổng tài khoản đã bị khóa"
              tone="red"
              value={data.bannedUsers}
            />
            <Link
              href="/admin/statistics"
              className="rounded-xl transition hover:ring-2 hover:ring-sky-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 [&>div]:h-full"
            >
              <StatCard
                icon="chart"
                label="Thống kê truy cập"
                value="Facebook / TikTok"
                note="Xem nguồn truy cập landing page →"
              />
            </Link>
          </div>
        )}
        <DashboardCharts />
      </Content>
    </>
  );
}
