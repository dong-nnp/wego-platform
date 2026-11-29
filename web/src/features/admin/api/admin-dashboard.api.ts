import type { AdminTractionMetrics, DashboardMetrics } from '../types/admin.types';
import { adminApiFetch } from './admin-api-client';

export function getAdminDashboard(signal?: AbortSignal): Promise<DashboardMetrics> {
  return adminApiFetch('/api/v1/admin/dashboard', { signal });
}

export function getAdminTractionMetrics(
  params: { from?: string; to?: string },
  signal?: AbortSignal,
): Promise<AdminTractionMetrics> {
  const qs = new URLSearchParams();
  if (params.from) qs.set('from', params.from);
  if (params.to) qs.set('to', params.to);
  const query = qs.toString();
  return adminApiFetch(`/api/v1/admin/dashboard/traction${query ? `?${query}` : ''}`, { signal });
}
