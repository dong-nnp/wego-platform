import 'server-only';

import { GoogleAuth } from 'google-auth-library';

import {
  buildReportRequests,
  parseReport,
  type AnalyticsRange,
  type AnalyticsResponse,
} from './analytics-model';

export class AnalyticsError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'AnalyticsError';
  }
}

interface Config {
  propertyId: string;
  email: string;
  privateKey: string;
}
function readConfig(): Config | string[] {
  const values = {
    GA4_PROPERTY_ID: process.env.GA4_PROPERTY_ID,
    GA4_CLIENT_EMAIL: process.env.GA4_CLIENT_EMAIL,
    GA4_PRIVATE_KEY: process.env.GA4_PRIVATE_KEY,
  };
  const missing = Object.entries(values)
    .filter(([, value]) => !value?.trim())
    .map(([name]) => name);
  if (missing.length) return missing;
  const config = {
    propertyId: values.GA4_PROPERTY_ID!.trim(),
    email: values.GA4_CLIENT_EMAIL!.trim(),
    privateKey: values.GA4_PRIVATE_KEY!.replace(/\\n/g, '\n').trim(),
  };
  if (
    !/^\d+$/.test(config.propertyId) ||
    !/^\S+@\S+\.gserviceaccount\.com$/.test(config.email) ||
    !config.privateKey.startsWith('-----BEGIN PRIVATE KEY-----')
  )
    throw new AnalyticsError(
      503,
      'Cấu hình GA4 chưa hợp lệ. Kiểm tra Property ID và thông tin tài khoản dịch vụ trên server.',
    );
  return config;
}

let auth: { config: Config; client: GoogleAuth } | null = null;
const cache = new Map<string, { until: number; data: AnalyticsResponse }>();
const pending = new Map<string, Promise<AnalyticsResponse>>();

async function queryGoogle(config: Config, range: AnalyticsRange): Promise<AnalyticsResponse> {
  if (!auth || auth.config.email !== config.email || auth.config.privateKey !== config.privateKey) {
    auth = {
      config,
      client: new GoogleAuth({
        credentials: { client_email: config.email, private_key: config.privateKey },
        scopes: ['https://www.googleapis.com/auth/analytics.readonly'],
        clientOptions: { transporterOptions: { timeout: 8000, retry: false } },
      }),
    };
  }
  let token: string | null | undefined;
  try {
    token = await auth.client.getAccessToken();
  } catch {
    throw new AnalyticsError(
      503,
      'Không xác thực được với Google. Kiểm tra khóa tài khoản dịch vụ trên server.',
    );
  }
  if (!token) throw new AnalyticsError(503, 'Không lấy được quyền đọc báo cáo Google Analytics.');
  let response: Response;
  try {
    response = await fetch(
      `https://analyticsdata.googleapis.com/v1beta/properties/${config.propertyId}:batchRunReports`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ requests: buildReportRequests(range) }),
        cache: 'no-store',
        signal: AbortSignal.timeout(10000),
        redirect: 'error',
      },
    );
  } catch {
    throw new AnalyticsError(503, 'Chưa kết nối được Google Analytics. Vui lòng thử lại sau.');
  }
  if (!response.ok)
    throw new AnalyticsError(
      response.status === 429 ? 429 : 502,
      response.status === 403
        ? 'Chưa có quyền đọc GA4 hoặc Data API chưa được bật. Kiểm tra quyền Viewer của tài khoản dịch vụ.'
        : response.status === 429
          ? 'Google đang giới hạn lượt đọc báo cáo. Vui lòng thử lại sau.'
          : 'Google chưa trả được báo cáo. Kiểm tra Property ID và cấu hình GA4.',
    );
  try {
    return parseReport(await response.json(), range);
  } catch (error) {
    throw new AnalyticsError(
      502,
      error instanceof Error ? error.message : 'Báo cáo GA4 không hợp lệ.',
    );
  }
}

export async function loadAnalyticsReport(range: AnalyticsRange): Promise<AnalyticsResponse> {
  const config = readConfig();
  if (Array.isArray(config)) return { configured: false, missing: config };
  const key = JSON.stringify([config.propertyId, config.email, range.from, range.to]);
  const existing = cache.get(key);
  if (existing && existing.until > Date.now()) return existing.data;
  const current = pending.get(key);
  if (current) return current;
  if (pending.size >= 4)
    throw new AnalyticsError(429, 'Đang tải nhiều báo cáo. Vui lòng thử lại sau.');
  const request = queryGoogle(config, range)
    .then((data) => {
      if (cache.size >= 30) cache.delete(cache.keys().next().value!);
      cache.set(key, { until: Date.now() + 60000, data });
      return data;
    })
    .finally(() => pending.delete(key));
  pending.set(key, request);
  return request;
}
