import { apiFetch } from '@/lib/api-client';
import type {
  CommentItem,
  CommentListResponse,
  CommunityPostDetail,
  CommunityPostListResponse,
  CommunityPostSummary,
  LikeResponse,
} from '@/lib/types/api.types';

export interface ListPostsQuery {
  userId?: number;
  tripId?: number;
  page?: number;
  limit?: number;
  search?: string;
}

export interface CreateCommentPayload {
  content: string;
  parentCommentId?: number;
}

export interface PostMediaItemInput {
  url: string;
  mediaType?: 'IMAGE' | 'VIDEO';
  publicId?: string;
  orderIndex?: number;
  thumbnailUrl?: string;
}

export interface CreateCommunityPostPayload {
  tripId: number;
  title?: string;
  content: string;
  coverImage?: string;
  experienceRating?: number | null;
  media?: PostMediaItemInput[];
  visibility?: 'PUBLIC' | 'PRIVATE';
}

export type UpdateCommunityPostPayload = Partial<Omit<CreateCommunityPostPayload, 'tripId'>>;

export const communityApi = {
  listPosts(query?: ListPostsQuery): Promise<CommunityPostListResponse> {
    const params = new URLSearchParams();
    if (query?.userId) params.append('userId', String(query.userId));
    if (query?.tripId) params.append('tripId', String(query.tripId));
    if (query?.limit) params.append('limit', String(query.limit));
    if (query?.page) {
      const offset = (query.page - 1) * (query.limit || 10);
      params.append('offset', String(offset));
    }
    if (query?.search) params.append('search', query.search);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return apiFetch<CommunityPostListResponse>(`/api/v1/community/posts${qs}`, undefined, {
      skipAuth: false,
    });
  },

  getPost(id: number): Promise<CommunityPostDetail> {
    return apiFetch<CommunityPostDetail>(`/api/v1/community/posts/${id}`);
  },

  createPost(payload: CreateCommunityPostPayload): Promise<CommunityPostSummary> {
    return apiFetch<CommunityPostSummary>('/api/v1/community/posts', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deletePost(id: number): Promise<void> {
    return apiFetch<void>(`/api/v1/community/posts/${id}`, { method: 'DELETE' });
  },

  updatePost(
    id: number,
    payload: UpdateCommunityPostPayload,
  ): Promise<
    Pick<CommunityPostSummary, 'id' | 'title' | 'content' | 'experienceRating' | 'updatedAt'>
  > {
    return apiFetch(`/api/v1/community/posts/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  likePost(id: number): Promise<LikeResponse> {
    return apiFetch<LikeResponse>(`/api/v1/community/posts/${id}/likes`, {
      method: 'POST',
    });
  },

  unlikePost(id: number): Promise<LikeResponse> {
    return apiFetch<LikeResponse>(`/api/v1/community/posts/${id}/likes`, {
      method: 'DELETE',
    });
  },

  listComments(postId: number, page = 1, limit = 20): Promise<CommentListResponse> {
    const offset = Math.max(0, (page - 1) * limit);
    return apiFetch<CommentListResponse>(
      `/api/v1/community/posts/${postId}/comments?limit=${limit}&offset=${offset}`,
    );
  },

  createComment(postId: number, payload: CreateCommentPayload): Promise<CommentItem> {
    return apiFetch<CommentItem>(`/api/v1/community/posts/${postId}/comments`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteComment(postId: number, commentId: number): Promise<void> {
    return apiFetch<void>(`/api/v1/community/posts/${postId}/comments/${commentId}`, {
      method: 'DELETE',
    });
  },

  cloneTrip(postId: number): Promise<{ clonedTripId: number; message: string }> {
    return apiFetch<{ clonedTripId: number; message: string }>(
      `/api/v1/community/posts/${postId}/clone`,
      { method: 'POST' },
    );
  },
};
