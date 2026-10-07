import type {
  ActorSummary,
  ContentReportDetail,
  ContentReportGroup,
  ContentReportItem,
  ContentReportReason,
  ContentTargetSummary,
  ContentTargetType,
  ModerationHistoryItem,
  PaginatedResponse,
  ReportStatus,
} from '../types/admin.types';
import { adminApiFetch, toQueryString } from './admin-api-client';

interface RawTarget {
  id: number;
  title?: string;
  content?: string;
  comment?: string | null;
  rating?: number;
  status?: string;
  url?: string;
  source?: string;
  user?: ActorSummary;
  uploadedBy?: ActorSummary | null;
  post?: { id: number; title: string; status?: string };
  placeCache?: { id: number; googlePlaceId: string; name: string };
}

interface RawReportGroup extends Omit<ContentReportGroup, 'target'> {
  target: RawTarget | null;
}

interface RawReportDetail extends Omit<ContentReportDetail, 'target'> {
  target: RawTarget | null;
}

function targetView(
  type: ContentTargetType,
  target: RawTarget | null,
): ContentTargetSummary | null {
  if (!target) return null;
  switch (type) {
    case 'POST':
      return {
        title: target.title ?? 'Bài viết bị báo cáo',
        content: target.content ?? null,
        author: target.user ?? null,
        status: target.status ?? 'UNKNOWN',
      };
    case 'COMMENT':
      return {
        title: target.post?.title
          ? `Bình luận trong “${target.post.title}”`
          : 'Bình luận bị báo cáo',
        content: target.content ?? null,
        author: target.user ?? null,
        status: target.status ?? 'ACTIVE',
        context: target.post?.title,
      };
    case 'REVIEW':
      return {
        title: target.placeCache?.name
          ? `Đánh giá ${target.placeCache.name}`
          : 'Đánh giá bị báo cáo',
        content: target.comment ?? null,
        author: target.user ?? null,
        status: target.status ?? 'UNKNOWN',
        context: target.rating !== undefined ? `${target.rating}/5 sao` : undefined,
      };
    case 'PLACE_PHOTO':
      return {
        title: target.placeCache?.name
          ? `Ảnh tại ${target.placeCache.name}`
          : 'Ảnh địa điểm bị báo cáo',
        content: target.source ? `Nguồn ảnh: ${target.source}` : null,
        author: target.uploadedBy ?? null,
        status: target.status ?? 'ACTIVE',
        imageUrl: target.url,
      };
  }
}

export async function listContentReports(
  params: {
    page?: number;
    limit?: number;
    status?: ReportStatus;
    targetType?: ContentTargetType;
    reason?: ContentReportReason;
    from?: string;
    to?: string;
    sort?: 'most_reported' | 'newest' | 'oldest';
  },
  signal?: AbortSignal,
): Promise<PaginatedResponse<ContentReportGroup>> {
  const response = await adminApiFetch<PaginatedResponse<RawReportGroup>>(
    `/api/v1/admin/content-reports${toQueryString(params)}`,
    { signal },
  );
  return {
    ...response,
    data: response.data.map((group) => ({
      ...group,
      target: targetView(group.targetType, group.target),
    })),
  };
}

export async function getContentReport(
  reportId: number,
  signal?: AbortSignal,
): Promise<ContentReportDetail> {
  const detail = await adminApiFetch<RawReportDetail>(`/api/v1/admin/content-reports/${reportId}`, {
    signal,
  });
  return {
    ...detail,
    target: targetView(detail.report.targetType, detail.target),
  };
}

export function resolveContentReport(
  reportId: number,
  decision: 'RESOLVED' | 'DISMISSED',
  moderationAction: 'HIDE' | 'DELETE' | 'NONE',
  resolutionNote: string,
) {
  return adminApiFetch<{
    targetType: ContentTargetType;
    targetId: number;
    status: ReportStatus;
    moderationAction: string;
    resolvedReportCount: number;
    resolvedAt: string;
  }>(`/api/v1/admin/content-reports/${reportId}/resolve`, {
    method: 'PATCH',
    body: JSON.stringify({ decision, moderationAction, resolutionNote }),
  });
}

export function changeCommunityPostStatus(
  postId: number,
  status: 'ACTIVE' | 'HIDDEN',
  reason: string,
) {
  return adminApiFetch(`/api/v1/admin/community/posts/${postId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status, reason }),
  });
}

export function changePlaceReviewStatus(
  reviewId: number,
  status: 'ACTIVE' | 'HIDDEN',
  reason: string,
) {
  return adminApiFetch(`/api/v1/admin/reviews/${reviewId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status, reason }),
  });
}

export function deleteAdminComment(commentId: number, reason: string) {
  return adminApiFetch<void>(`/api/v1/admin/comments/${commentId}`, {
    method: 'DELETE',
    body: JSON.stringify({ reason }),
  });
}

export type { ContentReportItem, ModerationHistoryItem };
