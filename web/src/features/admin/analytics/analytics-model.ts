export const LANDING_PAGE_URL = 'https://wego-platform.vercel.app/';
export const DOWNLOAD_EVENT = 'apk_download_click';
export const MAX_RANGE_DAYS = 90;

export interface AnalyticsRange {
  from: string;
  to: string;
}
export type Platform = 'facebook' | 'tiktok' | 'direct' | 'unknown' | 'other';
export const PLATFORM_LABELS: Record<Platform, string> = {
  facebook: 'Facebook',
  tiktok: 'TikTok',
  direct: 'Trực tiếp',
  unknown: 'Không xác định',
  other: 'Khác',
};
export interface CampaignRow {
  source: string;
  medium: string;
  campaign: string;
  platform: Platform;
  sessions: number;
  users: number;
  views: number;
  downloads: number;
}
export interface AnalyticsReport {
  configured: true;
  range: AnalyticsRange;
  fetchedAt: string;
  timeZone: string;
  totals: { sessions: number; users: number; views: number; downloads: number };
  daily: { date: string; sessions: number }[];
  platforms: { platform: Platform; sessions: number; downloads: number }[];
  campaigns: CampaignRow[];
  warnings: string[];
}
export type AnalyticsResponse = AnalyticsReport | { configured: false; missing: string[] };

function dateValue(value: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('Ngày không hợp lệ.');
  const time = Date.parse(value + 'T00:00:00Z');
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== value)
    throw new Error('Ngày không hợp lệ.');
  return time;
}

export function todayInVietnam(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const part = (type: string) => parts.find((item) => item.type === type)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
export function dateRange(days: number, today = todayInVietnam()): AnalyticsRange {
  const time = dateValue(today);
  return { from: new Date(time - (days - 1) * 86400000).toISOString().slice(0, 10), to: today };
}
export function validateRange(range: AnalyticsRange, today = todayInVietnam()): AnalyticsRange {
  const from = dateValue(range.from),
    to = dateValue(range.to);
  if (from > to) throw new Error('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.');
  if (to > dateValue(today)) throw new Error('Không chọn ngày trong tương lai.');
  if ((to - from) / 86400000 + 1 > MAX_RANGE_DAYS)
    throw new Error(`Chọn tối đa ${MAX_RANGE_DAYS} ngày mỗi lần.`);
  return range;
}

export function platformForSource(source: string): Platform {
  const normalized = source.trim().toLowerCase();
  if (
    [
      'facebook',
      'fb',
      'facebook.com',
      'www.facebook.com',
      'm.facebook.com',
      'l.facebook.com',
      'lm.facebook.com',
      'fb.com',
    ].includes(normalized)
  )
    return 'facebook';
  if (
    [
      'tiktok',
      'tiktok.com',
      'www.tiktok.com',
      'm.tiktok.com',
      'vm.tiktok.com',
      'vt.tiktok.com',
    ].includes(normalized)
  )
    return 'tiktok';
  if (normalized === '(direct)') return 'direct';
  if (['', '(not set)', '(data not available)'].includes(normalized)) return 'unknown';
  return 'other';
}

export function buildUtmLink(
  base: string,
  source: 'facebook' | 'tiktok',
  campaign: string,
  content: string,
  medium = 'social',
): string {
  const url = new URL(base);
  if (url.origin !== new URL(LANDING_PAGE_URL).origin || url.username || url.password)
    throw new Error('Chỉ tạo link cho landing page WeGo.');
  if (
    !campaign.trim() ||
    campaign.length > 100 ||
    content.length > 100 ||
    !['social', 'paid_social'].includes(medium)
  )
    throw new Error('Tên chiến dịch phải có từ 1 đến 100 ký tự.');
  url.searchParams.set('utm_source', source);
  url.searchParams.set('utm_medium', medium);
  url.searchParams.set('utm_campaign', campaign.trim().toLowerCase());
  url.searchParams.delete('utm_term');
  if (content.trim()) url.searchParams.set('utm_content', content.trim().toLowerCase());
  else url.searchParams.delete('utm_content');
  return url.toString();
}

export function buildReportRequests(range: AnalyticsRange) {
  const websiteFilter = {
    andGroup: {
      expressions: [
        {
          filter: {
            fieldName: 'hostName',
            stringFilter: { matchType: 'EXACT', value: new URL(LANDING_PAGE_URL).hostname },
          },
        },
        {
          notExpression: {
            filter: {
              fieldName: 'pagePath',
              stringFilter: { matchType: 'BEGINS_WITH', value: '/admin' },
            },
          },
        },
      ],
    },
  };
  const downloadFilter = {
    andGroup: {
      expressions: [
        websiteFilter,
        {
          filter: {
            fieldName: 'eventName',
            stringFilter: { matchType: 'EXACT', value: DOWNLOAD_EVENT },
          },
        },
      ],
    },
  };
  const common = {
    dateRanges: [{ startDate: range.from, endDate: range.to }],
    dimensionFilter: websiteFilter,
    limit: '10000',
  };
  const attribution = ['sessionSource', 'sessionMedium', 'sessionCampaignName'].map((name) => ({
    name,
  }));
  return [
    { ...common, metrics: ['sessions', 'totalUsers', 'screenPageViews'].map((name) => ({ name })) },
    {
      ...common,
      dimensions: [{ name: 'date' }],
      metrics: [{ name: 'sessions' }],
      orderBys: [{ dimension: { dimensionName: 'date' } }],
    },
    {
      ...common,
      dimensions: attribution,
      metrics: ['sessions', 'totalUsers', 'screenPageViews'].map((name) => ({ name })),
    },
    {
      ...common,
      dimensionFilter: downloadFilter,
      dimensions: attribution,
      metrics: [{ name: 'eventCount' }],
    },
    { ...common, dimensionFilter: downloadFilter, metrics: [{ name: 'eventCount' }] },
  ];
}

interface GaRow {
  dimensionValues?: { value?: string }[];
  metricValues?: { value?: string }[];
}
interface GaReport {
  rows?: GaRow[];
  rowCount?: number;
  metadata?: {
    timeZone?: string;
    subjectToThresholding?: boolean;
    dataLossFromOtherRow?: boolean;
    samplingMetadatas?: unknown[];
  };
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function readReport(value: unknown): GaReport {
  if (!isRecord(value) || (value.rows !== undefined && !Array.isArray(value.rows)))
    throw new Error('Google trả báo cáo không hợp lệ.');
  const report = value as GaReport;
  if (report.rows?.some((row) => !isRecord(row)))
    throw new Error('Google trả dòng báo cáo không hợp lệ.');
  if (
    report.rowCount !== undefined &&
    (!Number.isInteger(report.rowCount) ||
      report.rowCount < 0 ||
      report.rowCount > (report.rows?.length ?? 0))
  )
    throw new Error('Báo cáo vượt giới hạn dữ liệu. Hãy thu hẹp khoảng ngày.');
  return report;
}
function metric(row: GaRow | undefined, index: number): number {
  if (!row) return 0;
  const value = row.metricValues?.[index]?.value;
  if (typeof value !== 'string' || !/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)))
    throw new Error('Google trả số liệu không hợp lệ.');
  return Number(value);
}
function dimensions(row: GaRow): [string, string, string] {
  const values = row.dimensionValues;
  if (
    !Array.isArray(values) ||
    values.length !== 3 ||
    values.some((item) => typeof item?.value !== 'string')
  )
    throw new Error('Google trả nguồn truy cập không hợp lệ.');
  return [values[0].value!, values[1].value!, values[2].value!];
}
export function parseReport(
  body: unknown,
  range: AnalyticsRange,
  now = new Date(),
): AnalyticsReport {
  if (!isRecord(body) || !Array.isArray(body.reports) || body.reports.length !== 5)
    throw new Error('Google trả thiếu báo cáo.');
  const reports = body.reports.map(readReport);
  const totals = {
    sessions: metric(reports[0].rows?.[0], 0),
    users: metric(reports[0].rows?.[0], 1),
    views: metric(reports[0].rows?.[0], 2),
    downloads: metric(reports[4].rows?.[0], 0),
  };
  const rows = new Map<string, CampaignRow>();
  for (const row of reports[2].rows ?? []) {
    const [source, medium, campaign] = dimensions(row);
    rows.set(JSON.stringify([source, medium, campaign]), {
      source,
      medium,
      campaign,
      platform: platformForSource(source),
      sessions: metric(row, 0),
      users: metric(row, 1),
      views: metric(row, 2),
      downloads: 0,
    });
  }
  for (const row of reports[3].rows ?? []) {
    const [source, medium, campaign] = dimensions(row),
      key = JSON.stringify([source, medium, campaign]);
    const item = rows.get(key) ?? {
      source,
      medium,
      campaign,
      platform: platformForSource(source),
      sessions: 0,
      users: 0,
      views: 0,
      downloads: 0,
    };
    item.downloads = metric(row, 0);
    rows.set(key, item);
  }
  const days = new Map<string, number>();
  for (const row of reports[1].rows ?? []) {
    const raw = row.dimensionValues?.[0]?.value;
    if (!raw || !/^\d{8}$/.test(raw)) throw new Error('Google trả ngày không hợp lệ.');
    const date = raw.slice(0, 4) + '-' + raw.slice(4, 6) + '-' + raw.slice(6);
    dateValue(date);
    if (date < range.from || date > range.to) throw new Error('Google trả ngày ngoài khoảng lọc.');
    days.set(date, metric(row, 0));
  }
  const daily = [];
  for (let time = dateValue(range.from); time <= dateValue(range.to); time += 86400000) {
    const date = new Date(time).toISOString().slice(0, 10);
    daily.push({ date, sessions: days.get(date) ?? 0 });
  }
  const campaigns = [...rows.values()].sort(
    (a, b) =>
      b.sessions - a.sessions || b.downloads - a.downloads || a.source.localeCompare(b.source),
  );
  const platforms: AnalyticsReport['platforms'] = (
    ['facebook', 'tiktok', 'direct', 'unknown', 'other'] as Platform[]
  ).map((platform) => ({ platform, sessions: 0, downloads: 0 }));
  for (const row of campaigns) {
    const group = platforms.find((item) => item.platform === row.platform)!;
    group.sessions += row.sessions;
    group.downloads += row.downloads;
  }
  const warnings = [];
  if (reports.some((report) => report.metadata?.subjectToThresholding))
    warnings.push('GA4 đang áp dụng ngưỡng riêng tư; một số nhóm có thể không hiển thị.');
  if (reports.some((report) => report.metadata?.dataLossFromOtherRow))
    warnings.push('GA4 có dữ liệu gộp vào nhóm khác; số chi tiết có thể không khớp tổng.');
  if (reports.some((report) => report.metadata?.samplingMetadatas?.length))
    warnings.push('Báo cáo GA4 sử dụng dữ liệu lấy mẫu.');
  return {
    configured: true,
    range,
    fetchedAt: now.toISOString(),
    timeZone: reports[0].metadata?.timeZone ?? 'Theo GA4 Property',
    totals,
    daily,
    platforms,
    campaigns,
    warnings,
  };
}
