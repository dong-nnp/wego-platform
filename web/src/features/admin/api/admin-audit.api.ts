import type { AdminAuditLog, PaginatedResponse } from '../types/admin.types';
import { adminApiFetch, toQueryString } from './admin-api-client';

export function listAdminAuditLogs(
  params: {
    page?: number;
    limit?: number;
    adminId?: number;
    action?: string;
    targetType?: string;
    targetId?: string;
    from?: string;
    to?: string;
  },
  signal?: AbortSignal,
) {
  return adminApiFetch<PaginatedResponse<AdminAuditLog>>(
    `/api/v1/admin/audit-logs${toQueryString(params)}`,
    { signal },
  );
}
