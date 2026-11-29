import { env } from '@/lib/env';
import { createAnalyticsHandler } from '@/features/admin/analytics/analytics-handler';
import { loadAnalyticsReport } from '@/features/admin/analytics/analytics-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const GET = createAnalyticsHandler({
  apiUrl: env.apiUrl,
  fetchSession: fetch,
  loadReport: loadAnalyticsReport,
});
