'use client';

import {
  AdminIcon,
  EmptyState,
  ErrorState,
  LoadingState,
  Panel,
  PanelHeader,
  TextLink,
} from '@/components/admin';
import { getDashboardPaymentCounts, getDashboardUserCounts } from '../api/dashboard-charts.api';
import { useAdminQuery } from '../hooks/use-admin-query';
import { adminLabel } from '../lib/admin-labels';
import { adminErrorMessage } from '../lib/api-error';
import type { PaymentStatus, UserStatus } from '../types/admin.types';

const number = (value: number) => new Intl.NumberFormat('vi-VN').format(value);
const userColors: Record<UserStatus, string> = {
  ACTIVE: '#0284c7',
  BANNED: '#f43f5e',
  DELETED: '#94a3b8',
};
const paymentColors: Record<PaymentStatus, string> = {
  SUCCESS: '#10b981',
  PENDING: '#f59e0b',
  FAILED: '#f43f5e',
  CANCELLED: '#94a3b8',
  EXPIRED: '#a78bfa',
  REFUNDED: '#38bdf8',
};

function ChartErrorNote({ error }: { error: Error | null }) {
  return error ? (
    <p role="status" className="px-5 pb-4 text-xs text-amber-700">
      Chưa cập nhật được số liệu mới. Đang hiển thị dữ liệu đã lưu.
    </p>
  ) : null;
}

function UserStatusChart() {
  const { data, error, loading, refetch } = useAdminQuery(
    'dashboard:users-chart',
    getDashboardUserCounts,
    { refreshOnMount: true },
  );
  const total = data?.reduce((sum, item) => sum + item.count, 0) ?? 0;
  const gradient = data
    ?.map((item, index) => {
      const preceding = data.slice(0, index).reduce((sum, entry) => sum + entry.count, 0);
      const start = total ? (preceding / total) * 100 : 0;
      const end = total ? ((preceding + item.count) / total) * 100 : 0;
      return `${userColors[item.status]} ${start}% ${end}%`;
    })
    .join(', ');

  return (
    <Panel className="overflow-hidden">
      <PanelHeader
        title="Cơ cấu người dùng"
        description="Số tài khoản theo trạng thái · toàn bộ thời gian"
        action={
          <TextLink href="/admin/users" icon="chevron-right">
            Quản lý người dùng
          </TextLink>
        }
      />
      {loading && <LoadingState variant="chart" label="Đang tải thống kê người dùng…" />}
      {!data && error && <ErrorState message={adminErrorMessage(error)} onRetry={refetch} />}
      {data && total === 0 && (
        <EmptyState
          icon="users"
          title="Chưa có người dùng"
          description="Biểu đồ sẽ hiển thị khi hệ thống có tài khoản."
        />
      )}
      {data && total > 0 && (
        <div className="flex min-h-[320px] flex-col items-center justify-center gap-7 p-6 sm:flex-row">
          <figure
            className="relative size-52 shrink-0 rounded-full"
            style={{ background: `conic-gradient(${gradient})` }}
            aria-label={`Cơ cấu ${number(total)} tài khoản. ${data.map((item) => `${adminLabel(item.status)}: ${number(item.count)}`).join('. ')}`}
          >
            <div className="absolute inset-7 flex flex-col items-center justify-center rounded-full bg-white">
              <AdminIcon className="mb-2 size-5 text-slate-400" name="users" />
              <strong className="text-3xl tracking-tight text-slate-900">{number(total)}</strong>
              <span className="mt-1 text-xs text-slate-500">Tổng tài khoản</span>
            </div>
          </figure>
          <ul className="w-full max-w-64 space-y-5">
            {data.map((item) => (
              <li key={item.status} className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: userColors[item.status] }}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-slate-600">{adminLabel(item.status)}</p>
                  <p className="mt-1 text-base font-bold text-slate-900">{number(item.count)}</p>
                </div>
                <span className="rounded-md bg-slate-50 px-2 py-1 text-xs font-medium text-slate-500">
                  {((item.count / total) * 100).toLocaleString('vi-VN', {
                    maximumFractionDigits: 1,
                  })}
                  %
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {data && <ChartErrorNote error={error} />}
    </Panel>
  );
}

function PaymentStatusChart() {
  const { data, error, loading, refetch } = useAdminQuery(
    'dashboard:payments-chart',
    getDashboardPaymentCounts,
    { refreshOnMount: true },
  );
  const total = data?.reduce((sum, item) => sum + item.count, 0) ?? 0;
  const max = Math.max(1, ...(data?.map((item) => item.count) ?? []));

  return (
    <Panel className="overflow-hidden">
      <PanelHeader
        title="Trạng thái thanh toán"
        description="Số giao dịch theo trạng thái · toàn bộ thời gian"
        action={
          <TextLink href="/admin/payments" icon="chevron-right">
            Quản lý thanh toán
          </TextLink>
        }
      />
      {loading && <LoadingState variant="chart" label="Đang tải thống kê thanh toán…" />}
      {!data && error && <ErrorState message={adminErrorMessage(error)} onRetry={refetch} />}
      {data && total === 0 && (
        <EmptyState
          icon="card"
          title="Chưa có giao dịch"
          description="Biểu đồ sẽ hiển thị khi hệ thống có giao dịch thanh toán."
        />
      )}
      {data && total > 0 && (
        <div className="min-h-[320px] p-5">
          <div className="mb-5 flex items-center gap-2 text-xs text-slate-500">
            <span className="grid size-8 place-items-center rounded-lg bg-emerald-50 text-emerald-600">
              <AdminIcon className="size-4" name="card" />
            </span>
            <strong className="text-xl text-slate-900">{number(total)}</strong> giao dịch
          </div>
          <ul className="space-y-4" aria-label="Biểu đồ số giao dịch theo trạng thái">
            {data.map((item) => (
              <li
                key={item.status}
                className="grid grid-cols-[100px_1fr_48px] items-center gap-3 text-xs"
              >
                <span className="text-slate-600">{adminLabel(item.status)}</span>
                <span className="h-3 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                  <span
                    className="block h-full rounded-full"
                    style={{
                      width: `${(item.count / max) * 100}%`,
                      backgroundColor: paymentColors[item.status],
                    }}
                  />
                </span>
                <span className="text-right font-bold tabular-nums text-slate-900">
                  {number(item.count)}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-5 text-[11px] text-slate-400">
            Độ dài thanh biểu thị số lượng giao dịch, không phải doanh thu.
          </p>
        </div>
      )}
      {data && <ChartErrorNote error={error} />}
    </Panel>
  );
}

export function DashboardCharts() {
  return (
    <div className="mt-6 grid gap-4 xl:grid-cols-2">
      <UserStatusChart />
      <PaymentStatusChart />
    </div>
  );
}
