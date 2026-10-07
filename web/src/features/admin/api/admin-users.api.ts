import type {
  AdminUser,
  AdminUserDetail,
  PaginatedResponse,
  QuotaAction,
  Role,
  TripQuotaLog,
  UserStatus,
} from '../types/admin.types';
import { adminApiFetch, toQueryString } from './admin-api-client';
import { normalizeAdminSearch } from '../lib/admin-search';

export interface UserListParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: UserStatus;
  role?: Role;
  sort?: 'newest' | 'oldest' | 'name_asc' | 'name_desc';
}

export function listAdminUsers(params: UserListParams, signal?: AbortSignal) {
  return adminApiFetch<PaginatedResponse<AdminUser>>(
    `/api/v1/admin/users${toQueryString({ ...params, search: normalizeAdminSearch(params.search) })}`,
    { signal },
  );
}

export function getAdminUser(userId: number, signal?: AbortSignal) {
  return adminApiFetch<AdminUserDetail>(`/api/v1/admin/users/${userId}`, { signal });
}

export function changeAdminUserStatus(userId: number, status: UserStatus, reason: string) {
  return adminApiFetch<Pick<AdminUser, 'id' | 'fullName' | 'email' | 'role' | 'status'>>(
    `/api/v1/admin/users/${userId}/status`,
    { method: 'PATCH', body: JSON.stringify({ status, reason }) },
  );
}

export function adjustAdminUserCredit(userId: number, changeTrips: number, reason: string) {
  return adminApiFetch<{
    beforeTrips: number;
    changeTrips: number;
    afterTrips: number;
    quotaLog: TripQuotaLog;
  }>(`/api/v1/admin/users/${userId}/credit-adjustments`, {
    method: 'POST',
    body: JSON.stringify({ changeTrips, reason }),
  });
}

export function listAdminUserQuotaLogs(
  userId: number,
  params: { page?: number; limit?: number; action?: QuotaAction; from?: string; to?: string },
  signal?: AbortSignal,
) {
  return adminApiFetch<PaginatedResponse<TripQuotaLog>>(
    `/api/v1/admin/users/${userId}/quota-logs${toQueryString(params)}`,
    { signal },
  );
}
