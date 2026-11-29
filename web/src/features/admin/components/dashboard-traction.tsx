'use client';

import { useState } from 'react';

import {
  ErrorState,
  LoadingState,
  Panel,
  PanelHeader,
  StatCard,
  TextLink,
} from '@/components/admin';

import { getAdminTractionMetrics } from '../api/admin-dashboard.api';
import { useAdminQuery } from '../hooks/use-admin-query';
import { adminErrorMessage } from '../lib/api-error';
import { formatVnd } from '../lib/format';

type PresetKey = 'all' | '35d' | '7d' | 'custom';

const number = (value: number) => new Intl.NumberFormat('vi-VN').format(value);

function getVnIsoDate(offsetDays = 0): string {
  const vnNow = new Date(Date.now() + 7 * 60 * 60 * 1000 + offsetDays * 24 * 60 * 60 * 1000);
  return vnNow.toISOString().slice(0, 10);
}

export function DashboardTraction() {
  const [preset, setPreset] = useState<PresetKey>('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const applyPreset = (next: PresetKey) => {
    setPreset(next);
    if (next === 'all') {
      setFrom('');
      setTo('');
    } else if (next === '35d') {
      setFrom(getVnIsoDate(-34));
      setTo(getVnIsoDate(0));
    } else if (next === '7d') {
      setFrom(getVnIsoDate(-6));
      setTo(getVnIsoDate(0));
    }
  };

  const queryKey = `dashboard:traction:${from}:${to}`;
  const { data, error, loading, refetch } = useAdminQuery(queryKey, (signal) =>
    getAdminTractionMetrics({ from: from || undefined, to: to || undefined }, signal),
  );

  const maxTrendValue = data?.trend.reduce(
    (max, item) => Math.max(max, item.newUsers, item.tripsCreated, item.successfulPayments),
    1,
  ) ?? 1;

  return (
    <section aria-label="Báo cáo tăng trưởng và chuyển đổi" className="space-y-4">
      <Panel className="overflow-hidden">
        <PanelHeader
          title="Tăng trưởng & Chuyển đổi (Traction & Conversion)"
          description="Số liệu dùng làm minh chứng Activation → Usage → Conversion theo giai đoạn chiến dịch."
          action={
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  ['all', 'Toàn thời gian'],
                  ['35d', '5 tuần (35 ngày)'],
                  ['7d', '7 ngày qua'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => applyPreset(key)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                    preset === key
                      ? 'bg-sky-600 text-white'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {label}
                </button>
              ))}
              <div className="flex items-center gap-1.5 text-xs">
                <input
                  aria-label="Từ ngày"
                  type="date"
                  value={from}
                  onChange={(e) => {
                    setPreset('custom');
                    setFrom(e.target.value);
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700"
                />
                <span className="text-slate-400">–</span>
                <input
                  aria-label="Đến ngày"
                  type="date"
                  value={to}
                  onChange={(e) => {
                    setPreset('custom');
                    setTo(e.target.value);
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700"
                />
              </div>
            </div>
          }
        />

        {loading && <LoadingState label="Đang tổng hợp số liệu tăng trưởng…" />}
        {!data && error && <ErrorState message={adminErrorMessage(error)} onRetry={refetch} />}

        {data && (
          <div className="space-y-5 p-5">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              <StatCard
                icon="users"
                label="Tài khoản đăng ký (Activation)"
                note={`${number(data.activation.verifiedAccounts)} tài khoản đã xác thực`}
                value={number(data.activation.totalAccounts)}
              />
              <StatCard
                icon="map-pin"
                label="Tạo lịch trình AI (Conversion)"
                note={`${data.activation.activationRatePercent}% tổng tài khoản đã tạo chuyến đi`}
                tone="amber"
                value={number(data.activation.activatedUsers)}
              />
              <StatCard
                icon="refresh"
                label="Người dùng quay lại (≥2 chuyến)"
                note="Dùng sản phẩm thường xuyên"
                value={number(data.activation.returningUsers)}
              />
              <StatCard
                icon="card"
                label="Khách hàng trả tiền"
                note={`${data.conversion.conversionRatePercent}% tổng user · ${data.conversion.activationToConversionPercent}% từ người tạo chuyến`}
                tone="slate"
                value={number(data.conversion.payingCustomers)}
              />
              <StatCard
                icon="wallet"
                label="Doanh thu (VND)"
                note={`${number(data.conversion.successfulTransactions)} giao dịch thành công`}
                tone="slate"
                value={formatVnd(data.conversion.totalRevenueVnd)}
              />
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Mức độ sử dụng sản phẩm
                  </h3>
                  <TextLink href="/admin/users" icon="chevron-right">
                    Danh sách User
                  </TextLink>
                </div>
                <dl className="mt-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between rounded-lg bg-white px-3 py-2.5 shadow-xs">
                    <dt className="text-slate-600">Chuyến đi AI tạo thành công</dt>
                    <dd className="text-sm font-bold text-slate-900">
                      {number(data.productUsage.tripsCreated)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between rounded-lg bg-white px-3 py-2.5 shadow-xs">
                    <dt className="text-slate-600">Tin nhắn tư vấn với AI</dt>
                    <dd className="text-sm font-bold text-slate-900">
                      {number(data.productUsage.aiMessages)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between rounded-lg bg-white px-3 py-2.5 shadow-xs">
                    <dt className="text-slate-600">Bài viết cộng đồng</dt>
                    <dd className="text-sm font-bold text-slate-900">
                      {number(data.productUsage.communityPosts)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between rounded-lg bg-white px-3 py-2.5 shadow-xs">
                    <dt className="text-slate-600">Đánh giá địa điểm</dt>
                    <dd className="text-sm font-bold text-slate-900">
                      {number(data.productUsage.placeReviews)}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Biểu đồ tăng trưởng theo{' '}
                      {data.range.granularity === 'week' ? 'tuần' : 'ngày'}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      Theo dõi User mới, Chuyến đi và Giao dịch thành công
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-[11px] text-slate-600">
                    <span className="flex items-center gap-1.5">
                      <span className="size-2.5 rounded-sm bg-sky-500" /> User mới
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="size-2.5 rounded-sm bg-amber-500" /> Chuyến đi
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="size-2.5 rounded-sm bg-emerald-500" /> Thanh toán
                    </span>
                  </div>
                </div>

                {data.trend.length === 0 ? (
                  <p className="py-12 text-center text-xs text-slate-400">
                    Chưa có dữ liệu trong khoảng thời gian đã chọn.
                  </p>
                ) : (
                  <div className="mt-4 flex h-44 items-end gap-2 overflow-x-auto pb-1">
                    {data.trend.map((point) => {
                      const hUser = Math.round((point.newUsers / maxTrendValue) * 100);
                      const hTrip = Math.round((point.tripsCreated / maxTrendValue) * 100);
                      const hPay = Math.round((point.successfulPayments / maxTrendValue) * 100);
                      return (
                        <div
                          key={point.label}
                          className="flex min-w-[44px] flex-1 flex-col items-center gap-1.5"
                          title={`${point.label}: ${point.newUsers} user, ${point.tripsCreated} chuyến, ${point.successfulPayments} đơn (${formatVnd(point.revenueVnd)})`}
                        >
                          <div className="flex h-32 w-full items-end justify-center gap-1">
                            <div
                              className="w-2 rounded-t bg-sky-500 transition-all"
                              style={{ height: `${Math.max(point.newUsers ? 6 : 2, hUser)}%` }}
                            />
                            <div
                              className="w-2 rounded-t bg-amber-500 transition-all"
                              style={{ height: `${Math.max(point.tripsCreated ? 6 : 2, hTrip)}%` }}
                            />
                            <div
                              className="w-2 rounded-t bg-emerald-500 transition-all"
                              style={{
                                height: `${Math.max(point.successfulPayments ? 6 : 2, hPay)}%`,
                              }}
                            />
                          </div>
                          <span className="text-[10px] font-medium text-slate-500">
                            {point.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </Panel>
    </section>
  );
}
