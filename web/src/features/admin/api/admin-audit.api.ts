import type { AdminAuditLog, PaginatedResponse } from '../types/admin.types';
import { adminApiFetch, toQueryString } from './admin-api-client';
import { normalizeAdminSearch } from '../lib/admin-search';

export function listAdminAuditLogs(
  params: {
    page?: number;
    limit?: number;
    search?: string;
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
    `/api/v1/admin/audit-logs${toQueryString({ ...params, search: normalizeAdminSearch(params.search) })}`,
    { signal },
  );
}
