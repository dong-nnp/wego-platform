'use client';

import { useState } from 'react';

import {
  Content,
  ErrorState,
  LoadingState,
  PageHeader,
  Panel,
  PanelHeader,
  StatCard,
  TableScroll,
} from '@/components/admin';

import { getAdminTractionMetrics } from '../api/admin-dashboard.api';
import { useAdminQuery } from '../hooks/use-admin-query';
import { adminErrorMessage } from '../lib/api-error';
import { formatVnd } from '../lib/format';

type PresetKey = 'campaign' | 'all' | '7d' | 'custom';

const number = (value: number) => new Intl.NumberFormat('vi-VN').format(value);

function getVnIsoDate(offsetDays = 0): string {
  const vnNow = new Date(Date.now() + 7 * 60 * 60 * 1000 + offsetDays * 24 * 60 * 60 * 1000);
  return vnNow.toISOString().slice(0, 10);
}

export function StatisticsScreen() {
  const [preset, setPreset] = useState<PresetKey>('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const applyPreset = (next: PresetKey) => {
    setPreset(next);
    if (next === 'campaign') {
      setFrom('2026-10-26');
      setTo('2026-11-29');
    } else if (next === 'all') {
      setFrom('');
      setTo('');
    } else if (next === '7d') {
      setFrom(getVnIsoDate(-6));
      setTo(getVnIsoDate(0));
    }
  };

  const queryKey = `statistics:db:${from}:${to}`;
  const { data, error, loading, refetch } = useAdminQuery(queryKey, (signal) =>
    getAdminTractionMetrics({ from: from || undefined, to: to || undefined }, signal),
  );

  const funnelRows = data
    ? [
        {
          label: 'Đăng ký tài khoản (Activation)',
          count: data.activation.totalAccounts,
          percent: 100,
          color: '#0284c7',
        },
        {
          label: 'Tạo lịch trình AI (Conversion)',
          count: data.activation.activatedUsers,
          percent: data.activation.activationRatePercent,
          color: '#f59e0b',
        },
        {
          label: 'Quay lại tạo ≥ 2 chuyến',
          count: data.activation.returningUsers,
          percent: data.activation.totalAccounts
            ? Math.round((data.activation.returningUsers / data.activation.totalAccounts) * 1000) /
              10
            : 0,
          color: '#6366f1',
        },
        {
          label: 'Khách hàng trả tiền',
          count: data.conversion.payingCustomers,
          percent: data.conversion.conversionRatePercent,
          color: '#10b981',
        },
      ]
    : [];

  const usageRows = data
    ? [
        { label: 'Chuyến đi AI tạo thành công', value: data.productUsage.tripsCreated },
        { label: 'Tin nhắn tư vấn với AI', value: data.productUsage.aiMessages },
        { label: 'Bài viết cộng đồng', value: data.productUsage.communityPosts },
        { label: 'Đánh giá địa điểm', value: data.productUsage.placeReviews },
      ]
    : [];
  const maxUsage = Math.max(1, ...usageRows.map((r) => r.value));

  return (
    <>
      <PageHeader
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['campaign', 'Chiến dịch (26/10–29/11)'],
                ['all', 'Toàn thời gian'],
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
        description="Phễu chuyển đổi, mức độ sử dụng tính năng AI và thống kê chi tiết theo tuần từ Database WeGo."
        eyebrow="Hiệu quả sản phẩm"
        icon="chart"
        title="Thống kê chiến dịch & AI"
      />

      <Content>
        {loading && <LoadingState label="Đang tổng hợp thống kê chiến dịch…" />}
        {!data && error && <ErrorState message={adminErrorMessage(error)} onRetry={refetch} />}

        {data && (
          <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                icon="users"
                label="Tài khoản đăng ký (Activation)"
                note={`${number(data.activation.verifiedAccounts)} tài khoản đã xác thực`}
                value={number(data.activation.totalAccounts)}
              />
              <StatCard
                icon="calendar"
                label="Tạo lịch trình AI (Conversion)"
                note={`${data.activation.activationRatePercent}% tổng user đã tạo ít nhất 1 chuyến`}
                tone="amber"
                value={number(data.activation.activatedUsers)}
              />
              <StatCard
                icon="refresh"
                label="Người dùng quay lại (≥2 chuyến)"
                note={`${number(data.productUsage.tripsCreated)} chuyến đi AI tạo thành công`}
                value={number(data.activation.returningUsers)}
              />
              <StatCard
                icon="wallet"
                label="Doanh thu & Thanh toán"
                note={`${number(data.conversion.payingCustomers)} khách hàng · ${number(data.conversion.successfulTransactions)} đơn thành công`}
                tone="slate"
                value={formatVnd(data.conversion.totalRevenueVnd)}
              />
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <Panel className="overflow-hidden">
                <PanelHeader
                  title="Phễu chuyển đổi trong ứng dụng"
                  description="Tỷ lệ người dùng đi qua từng bước từ đăng ký đến tạo lịch trình AI và thanh toán."
                />
                <div className="space-y-4 p-5">
                  {funnelRows.map((step) => (
                    <div key={step.label} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700">{step.label}</span>
                        <span className="font-bold text-slate-900">
                          {number(step.count)} ({step.percent}%)
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${step.count === 0 ? 0 : Math.max(4, Math.min(100, step.percent))}%`,
                            backgroundColor: step.color,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </Panel>

              <Panel className="overflow-hidden">
                <PanelHeader
                  title="Mức độ sử dụng tính năng"
                  description="Tổng lượt tương tác thực tế của người dùng trên toàn hệ thống."
                />
                <div className="space-y-4 p-5">
                  {usageRows.map((row) => {
                    const width = Math.max(4, Math.round((row.value / maxUsage) * 100));
                    return (
                      <div key={row.label} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-700">{row.label}</span>
                          <span className="font-bold text-slate-900">{number(row.value)}</span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-sky-600 transition-all"
                            style={{ width: `${row.value === 0 ? 0 : width}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Panel>
            </div>

            <Panel className="overflow-hidden">
              <PanelHeader
                title={`Bảng tổng hợp theo ${data.range.granularity === 'week' ? 'tuần' : 'ngày'}`}
                description="Số liệu chi tiết từng giai đoạn phục vụ báo cáo tiến độ."
              />
              <TableScroll>
                <table className="w-full min-w-[640px] text-left text-xs">
                  <thead className="bg-[#eef2ff] text-[10px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Mốc thời gian</th>
                      <th className="px-4 py-3 text-right">Tài khoản mới</th>
                      <th className="px-4 py-3 text-right">Chuyến đi AI</th>
                      <th className="px-4 py-3 text-right">Đơn thành công</th>
                      <th className="px-4 py-3 text-right">Doanh thu (VND)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.trend.map((row) => (
                      <tr key={row.label} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3 font-semibold text-slate-800">{row.label}</td>
                        <td className="px-4 py-3 text-right">{number(row.newUsers)}</td>
                        <td className="px-4 py-3 text-right">{number(row.tripsCreated)}</td>
                        <td className="px-4 py-3 text-right">{number(row.successfulPayments)}</td>
                        <td className="px-4 py-3 text-right font-semibold text-slate-900">
                          {formatVnd(row.revenueVnd)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableScroll>
            </Panel>
          </div>
        )}
      </Content>
    </>
  );
}
