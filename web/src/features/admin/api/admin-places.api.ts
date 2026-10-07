import type {
  AdminPlace,
  AdminPlaceDetail,
  BusinessStatus,
  CacheStatus,
  ClosureReportDetail,
  ClosureReportGroup,
  ClosureReportReason,
  PaginatedResponse,
  ReportStatus,
} from '../types/admin.types';
import { adminApiFetch, toQueryString } from './admin-api-client';
import { normalizeAdminSearch } from '../lib/admin-search';

export function listAdminPlaces(
  params: {
    page?: number;
    limit?: number;
    search?: string;
    businessStatus?: BusinessStatus;
    cacheStatus?: CacheStatus;
    isCurated?: boolean;
    sort?: 'updated_desc' | 'updated_asc' | 'newest' | 'name';
  },
  signal?: AbortSignal,
) {
  return adminApiFetch<PaginatedResponse<AdminPlace>>(
    `/api/v1/admin/places${toQueryString({ ...params, search: normalizeAdminSearch(params.search) })}`,
    { signal },
  );
}

export function getAdminPlace(placeCacheId: number, signal?: AbortSignal) {
  return adminApiFetch<AdminPlaceDetail>(`/api/v1/admin/places/${placeCacheId}`, { signal });
}

export function changePlaceCuration(placeCacheId: number, isCurated: boolean, reason: string) {
  return adminApiFetch<Pick<AdminPlace, 'id' | 'googlePlaceId' | 'name' | 'isCurated'>>(
    `/api/v1/admin/places/${placeCacheId}/curation`,
    { method: 'PATCH', body: JSON.stringify({ isCurated, reason }) },
  );
}

export function forceRefreshPlace(googlePlaceId: string, reason: string) {
  return adminApiFetch<unknown>(`/api/v1/places/${encodeURIComponent(googlePlaceId)}/refresh`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export function deleteAdminPlacePhoto(googlePlaceId: string, photoId: number, reason: string) {
  return adminApiFetch<void>(
    `/api/v1/places/${encodeURIComponent(googlePlaceId)}/photos/${photoId}`,
    { method: 'DELETE', body: JSON.stringify({ reason }) },
  );
}

export function listClosureReports(
  params: {
    page?: number;
    limit?: number;
    status?: ReportStatus;
    reason?: ClosureReportReason;
    search?: string;
    from?: string;
    to?: string;
    sort?: 'most_reported' | 'newest' | 'oldest';
  },
  signal?: AbortSignal,
) {
  return adminApiFetch<PaginatedResponse<ClosureReportGroup>>(
    `/api/v1/admin/closure-reports${toQueryString({ ...params, search: normalizeAdminSearch(params.search) })}`,
    { signal },
  );
}

export function getClosureReport(reportId: number, signal?: AbortSignal) {
  return adminApiFetch<ClosureReportDetail>(`/api/v1/admin/closure-reports/${reportId}`, {
    signal,
  });
}

export function resolveClosureReport(
  reportId: number,
  decision: 'CLOSE_TEMPORARILY' | 'CLOSE_PERMANENTLY' | 'DISMISS',
  resolutionNote: string,
) {
  return adminApiFetch<{
    placeCacheId: number;
    businessStatus: BusinessStatus | null;
    reportStatus: ReportStatus;
    resolvedReportCount: number;
    resolvedAt: string;
  }>(`/api/v1/admin/closure-reports/${reportId}/resolve`, {
    method: 'PATCH',
    body: JSON.stringify({ decision, resolutionNote }),
  });
}
