import type { DashboardMetrics } from '../types/admin.types';
import { adminApiFetch } from './admin-api-client';

export function getAdminDashboard(signal?: AbortSignal): Promise<DashboardMetrics> {
  return adminApiFetch('/api/v1/admin/dashboard', { signal });
}
