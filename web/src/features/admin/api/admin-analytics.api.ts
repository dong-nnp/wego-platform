import { adminLocalApiFetch, toQueryString } from './admin-api-client';
import type { AnalyticsRange, AnalyticsResponse } from '../analytics/analytics-model';

export function getAdminAnalytics(
  range: AnalyticsRange,
  signal?: AbortSignal,
): Promise<AnalyticsResponse> {
  return adminLocalApiFetch('/api/admin/analytics' + toQueryString({ ...range }), { signal });
}
