import type { AdminTrip, PaginatedResponse, TripStatus } from '../types/admin.types';
import { adminApiFetch, toQueryString } from './admin-api-client';

export function listAdminTrips(
  params: {
    page?: number;
    limit?: number;
    search?: string;
    status?: TripStatus;
    sort?: 'newest' | 'oldest';
  },
  signal?: AbortSignal,
): Promise<PaginatedResponse<AdminTrip>> {
  return adminApiFetch(`/api/v1/admin/trips${toQueryString(params)}`, { signal });
}
