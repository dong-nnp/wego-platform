'use client';

import { useMemo, useState } from 'react';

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
import { useToast } from '@/components/ui/Toast';
import { getAdminAnalytics } from '../api/admin-analytics.api';
import {
  buildUtmLink,
  dateRange,
  LANDING_PAGE_URL,
  PLATFORM_LABELS,
  todayInVietnam,
  validateRange,
  type AnalyticsRange,
  type Platform,
} from '../analytics/analytics-model';
import { useAdminQuery } from '../hooks/use-admin-query';
import { adminErrorMessage } from '../lib/api-error';

const number = (value: number) => new Intl.NumberFormat('vi-VN').format(value);
const inputClass =
  'min-h-10 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100';
const actionClass =
  'inline-flex min-h-10 items-center justify-center rounded-lg bg-sky-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-800 disabled:opacity-50';
const platformColors: Record<Platform, string> = {
  facebook: '#2563eb',
  tiktok: '#0f172a',
  direct: '#64748b',
  unknown: '#a1a1aa',
  other: '#7c3aed',
};

function UtmBuilder() {
  const toast = useToast();
  const [source, setSource] = useState<'facebook' | 'tiktok'>('facebook');
  const [medium, setMedium] = useState('social');
  const [campaign, setCampaign] = useState('wego_launch');
  const [content, setContent] = useState('page_post');
  const result = useMemo(() => {
    try {
      return { url: buildUtmLink(LANDING_PAGE_URL, source, campaign, content, medium), error: '' };
    } catch (error) {
      return {
        url: '',
        error: error instanceof Error ? error.message : 'Kiểm tra lại thông tin chiến dịch.',
      };
    }
  }, [source, medium, campaign, content]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(result.url);
      toast.success('Đã sao chép link chia sẻ.');
    } catch {
      toast.error('Chưa sao chép được. Bạn có thể chọn và sao chép link bên dưới.');
    }
  };
  return (
    <Panel className="min-w-0">
      <PanelHeader
        title="Tạo link chia sẻ"
        description="Dùng link riêng cho từng nền tảng để nhận biết nguồn của chiến dịch."
      />
      <div className="space-y-4 p-5">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <label className="space-y-1.5 text-xs font-medium text-slate-600">
            Nền tảng
            <select
              className={inputClass}
              value={source}
              onChange={(e) => setSource(e.target.value as 'facebook' | 'tiktok')}
            >
              <option value="facebook">Facebook</option>
              <option value="tiktok">TikTok</option>
            </select>
          </label>
          <label className="space-y-1.5 text-xs font-medium text-slate-600">
            Loại kênh
            <select
              className={inputClass}
              value={medium}
              onChange={(e) => setMedium(e.target.value)}
            >
              <option value="social">Bài đăng / chia sẻ</option>
              <option value="paid_social">Quảng cáo</option>
            </select>
          </label>
          <label className="space-y-1.5 text-xs font-medium text-slate-600">
            Tên chiến dịch
            <input
              className={inputClass}
              maxLength={100}
              value={campaign}
              onChange={(e) => setCampaign(e.target.value)}
              placeholder="wego_launch"
            />
          </label>
          <label className="space-y-1.5 text-xs font-medium text-slate-600">
            Vị trí / nội dung
            <input
              className={inputClass}
              maxLength={100}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="bio, video_01…"
            />
          </label>
        </div>
        {result.error ? (
          <p className="text-sm text-rose-700" role="alert">
            {result.error}
          </p>
        ) : null}
        <div className="flex flex-col gap-3 rounded-xl border border-sky-100 bg-sky-50/60 p-3 sm:flex-row sm:items-center">
          <input
            aria-label="Link UTM đã tạo"
            className="min-w-0 flex-1 rounded-lg border border-sky-100 bg-white p-3 text-xs text-sky-900"
            readOnly
            value={result.url}
            onFocus={(e) => e.target.select()}
          />
          <button
            className={actionClass + ' shrink-0'}
            type="button"
            disabled={!result.url}
            onClick={() => void copy()}
          >
            Sao chép link
          </button>
        </div>
      </div>
    </Panel>
  );
}

export function StatisticsScreen() {
  const [range, setRange] = useState<AnalyticsRange>(() => dateRange(30));
  const [draft, setDraft] = useState(range);
  const [rangeError, setRangeError] = useState('');
  const [platform, setPlatform] = useState<Platform | 'all'>('all');
  const { data, error, loading, fetching, refetch } = useAdminQuery(
    `analytics:${range.from}:${range.to}`,
    (signal) => getAdminAnalytics(range, signal),
  );
  const report = data?.configured ? data : null;
  const chooseRange = (days: number) => {
    const next = dateRange(days);
    setDraft(next);
    setRange(next);
    setRangeError('');
  };
  const apply = () => {
    try {
      validateRange(draft);
      setRange({ ...draft });
      setRangeError('');
    } catch (e) {
      setRangeError(e instanceof Error ? e.message : 'Kiểm tra khoảng ngày.');
    }
  };
  const campaigns =
    report?.campaigns.filter((row) => platform === 'all' || row.platform === platform) ?? [];
  const peak = Math.max(1, ...(report?.daily.map((day) => day.sessions) ?? []));
  return (
    <>
      <PageHeader
        eyebrow="Hiệu quả kênh truyền thông"
        icon="chart"
        title="Thống kê truy cập"
        description="Theo dõi người dùng đến landing page từ Facebook, TikTok và các nguồn khác."
      />
      <Content className="space-y-5">
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs text-slate-500">Landing page</p>
            <a
              className="mt-1 block break-all text-sm font-semibold text-sky-700 hover:underline"
              href={LANDING_PAGE_URL}
              target="_blank"
              rel="noreferrer"
            >
              {LANDING_PAGE_URL}
            </a>
          </div>
          <button
            className="min-h-10 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            type="button"
            disabled={fetching}
            onClick={refetch}
          >
            {fetching ? 'Đang cập nhật…' : 'Làm mới'}
          </button>
        </div>
        <section
          aria-label="Bộ lọc thời gian"
          className="space-y-3 rounded-xl border border-slate-200 bg-white p-5"
        >
          <div className="flex flex-wrap gap-2">
            {[
              [1, 'Hôm nay'],
              [7, '7 ngày'],
              [30, '30 ngày'],
            ].map(([days, label]) => (
              <button
                type="button"
                key={days}
                onClick={() => chooseRange(Number(days))}
                className="min-h-10 rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-700 hover:border-sky-300 hover:bg-sky-50"
              >
                {label}
              </button>
            ))}
          </div>
          <div className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
            <label className="space-y-1.5 text-xs font-medium text-slate-600">
              Từ ngày
              <input
                className={inputClass}
                type="date"
                max={todayInVietnam()}
                value={draft.from}
                onChange={(e) => setDraft({ ...draft, from: e.target.value })}
              />
            </label>
            <label className="space-y-1.5 text-xs font-medium text-slate-600">
              Đến ngày
              <input
                className={inputClass}
                type="date"
                max={todayInVietnam()}
                value={draft.to}
                onChange={(e) => setDraft({ ...draft, to: e.target.value })}
              />
            </label>
            <button type="button" className={actionClass} onClick={apply}>
              Áp dụng
            </button>
          </div>
          {rangeError ? (
            <p className="text-sm text-rose-700" role="alert">
              {rangeError}
            </p>
          ) : null}
        </section>
        {loading ? <LoadingState variant="statistics" label="Đang tải thống kê truy cập…" /> : null}
        {error ? <ErrorState message={adminErrorMessage(error)} onRetry={refetch} /> : null}
        {data && !data.configured ? (
          <section
            className="rounded-xl border border-amber-200 bg-amber-50 p-6"
            aria-label="Chưa cấu hình Google Analytics"
          >
            <p className="text-base font-semibold text-amber-950">Chưa kết nối Google Analytics</p>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-amber-900">
              Cần tạo GA4 cho landing page, gắn mã theo dõi và cấp quyền đọc báo cáo cho hệ thống.
              Số liệu sẽ xuất hiện sau khi hoàn tất cấu hình và có lượt truy cập được ghi nhận.
            </p>
            <a
              href="https://analytics.google.com/"
              target="_blank"
              rel="noreferrer"
              className="mt-4 inline-flex min-h-10 items-center text-sm font-semibold text-sky-800 underline underline-offset-4"
            >
              Mở Google Analytics ↗
            </a>
            <p className="mt-2 text-xs text-amber-800">
              Bạn có thể tạo các link UTM bên dưới trước khi kết nối. Hiện chưa có số liệu để thống
              kê.
            </p>
          </section>
        ) : null}
        {report ? (
          <>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                icon="users"
                label="Người truy cập"
                value={report.totals.users}
                note="Người dùng được GA4 ghi nhận trong khoảng ngày"
              />
              <StatCard
                icon="chart"
                label="Phiên truy cập"
                value={report.totals.sessions}
                note="Một người có thể có nhiều phiên"
              />
              <StatCard
                icon="eye"
                label="Lượt xem trang"
                value={report.totals.views}
                note="Bao gồm những lần xem lại trang"
              />
              <StatCard
                icon="download"
                label="Bấm tải APK"
                value={report.totals.downloads}
                note="Lượt bấm tải; chưa xác nhận cài đặt thành công"
              />
            </div>
            {report.warnings.map((warning) => (
              <p
                className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800"
                role="status"
                key={warning}
              >
                {warning}
              </p>
            ))}
            {report.totals.sessions === 0 && report.totals.views === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600">
                Chưa ghi nhận lượt truy cập trong khoảng ngày này. Hãy thử khoảng ngày khác hoặc
                kiểm tra mã theo dõi trên landing page.
              </p>
            ) : null}
            <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
              <Panel className="min-w-0">
                <PanelHeader
                  title="Truy cập theo ngày"
                  description="Số phiên được GA4 ghi nhận trên landing page."
                />
                <div className="overflow-x-auto px-5 pb-5">
                  <div
                    className="flex h-52 items-end gap-1 border-b border-slate-200 pt-4"
                    style={{ minWidth: report.daily.length * 13 }}
                    role="img"
                    aria-label={`Biểu đồ phiên truy cập từ ${range.from} đến ${range.to}`}
                  >
                    {report.daily.map((day) => (
                      <div
                        key={day.date}
                        className="flex h-full min-w-2 flex-1 items-end"
                        title={`${day.date}: ${number(day.sessions)} phiên`}
                      >
                        <div
                          className="w-full rounded-t bg-sky-500"
                          style={{ height: `${(day.sessions / peak) * 100}%` }}
                        />
                      </div>
                    ))}
                  </div>
                  <div className="mt-2 flex flex-wrap justify-between gap-3 text-[11px] text-slate-500">
                    <span>{range.from}</span>
                    <span>
                      Cao nhất: {number(peak === 1 && report.totals.sessions === 0 ? 0 : peak)}{' '}
                      phiên/ngày
                    </span>
                    <span>{range.to}</span>
                  </div>
                </div>
              </Panel>
              <Panel className="min-w-0">
                <PanelHeader
                  title="Nguồn truy cập"
                  description="Nhóm theo nguồn của phiên, gồm cả truy cập không gắn UTM."
                />
                <ul className="space-y-4 px-5 pb-5">
                  {report.platforms.map((item) => (
                    <li key={item.platform}>
                      <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                        <span className="font-medium text-slate-700">
                          {PLATFORM_LABELS[item.platform]}
                        </span>
                        <span className="text-xs text-slate-500">
                          {number(item.sessions)} phiên · {number(item.downloads)} bấm tải
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(100, (item.sessions / Math.max(1, report.totals.sessions)) * 100)}%`,
                            background: platformColors[item.platform],
                          }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              </Panel>
            </div>
            <Panel className="min-w-0">
              <PanelHeader
                title="Nguồn và chiến dịch"
                description="Lượt bấm tải được phân loại theo nguồn phiên GA4, không suy đoán từ tổng lượt truy cập."
              />
              <div className="px-5 pb-4">
                <label className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                  Lọc nguồn
                  <select
                    aria-label="Lọc nguồn"
                    className={inputClass + ' max-w-52'}
                    value={platform}
                    onChange={(e) => setPlatform(e.target.value as Platform | 'all')}
                  >
                    <option value="all">Tất cả nguồn</option>
                    {Object.entries(PLATFORM_LABELS).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {campaigns.length ? (
                <TableScroll>
                  <table className="w-full min-w-[700px] text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500">
                      <tr>
                        {[
                          'Nguồn',
                          'Loại kênh',
                          'Chiến dịch',
                          'Phiên',
                          'Người dùng',
                          'Lượt xem',
                          'Bấm tải',
                        ].map((label) => (
                          <th className="px-4 py-3 font-semibold" key={label}>
                            {label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {campaigns.slice(0, 100).map((row) => (
                        <tr key={JSON.stringify([row.source, row.medium, row.campaign])}>
                          <td className="max-w-48 break-words px-4 py-3 font-medium text-slate-800">
                            {row.source || 'Không xác định'}
                          </td>
                          <td className="px-4 py-3 text-slate-500">{row.medium}</td>
                          <td className="max-w-60 break-words px-4 py-3 text-slate-600">
                            {row.campaign === '(not set)' ? 'Chưa gắn chiến dịch' : row.campaign}
                          </td>
                          <td className="px-4 py-3">{number(row.sessions)}</td>
                          <td className="px-4 py-3">{number(row.users)}</td>
                          <td className="px-4 py-3">{number(row.views)}</td>
                          <td className="px-4 py-3 font-semibold text-sky-800">
                            {number(row.downloads)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableScroll>
              ) : (
                <p className="px-5 pb-5 text-sm text-slate-500">
                  Không có dữ liệu cho nguồn đã chọn.
                </p>
              )}
              <p className="px-5 py-4 text-xs leading-relaxed text-slate-500">
                Hiển thị {Math.min(100, campaigns.length)}/{campaigns.length} dòng theo số phiên.
                Người dùng có thể xuất hiện ở nhiều nguồn hoặc chiến dịch, vì vậy không cộng số
                người dùng từng dòng để tính tổng.
              </p>
            </Panel>
            <p className="text-xs leading-relaxed text-slate-500">
              Nguồn: Google Analytics 4 · Múi giờ: {report.timeZone} · Lấy báo cáo lúc{' '}
              {new Date(report.fetchedAt).toLocaleString('vi-VN')}. Báo cáo có độ trễ; hệ thống lưu
              kết quả đọc trong 60 giây để hạn chế gọi Google.
            </p>
          </>
        ) : null}
        <UtmBuilder />
      </Content>
    </>
  );
}
