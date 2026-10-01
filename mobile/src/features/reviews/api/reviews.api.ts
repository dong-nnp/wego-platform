import { apiFetch } from '@/lib/api-client';
import type {
  CreateReviewPayload,
  ReviewItem,
  ReviewListResponse,
} from '@/lib/types/api.types';

export const reviewsApi = {
  getReviews(
    googlePlaceId: string,
    page = 1,
    limit = 10,
  ): Promise<ReviewListResponse> {
    return apiFetch<ReviewListResponse>(
      `/api/v1/places/${encodeURIComponent(googlePlaceId)}/reviews?page=${page}&limit=${limit}`,
      undefined,
      { skipAuth: true }
    );
  },

  getMyReview(googlePlaceId: string): Promise<ReviewItem | null> {
    return apiFetch<ReviewItem | null>(
      `/api/v1/places/${encodeURIComponent(googlePlaceId)}/reviews/me`
    );
  },

  createReview(
    googlePlaceId: string,
    payload: CreateReviewPayload,
  ): Promise<ReviewItem> {
    const body: Record<string, any> = {
      rating: payload.rating,
      comment: payload.comment ?? payload.content,
      spendingRange: payload.spendingRange,
      photoUrls: payload.photoUrls ?? payload.photos,
    };
    return apiFetch<ReviewItem>(
      `/api/v1/places/${encodeURIComponent(googlePlaceId)}/reviews`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      }
    );
  },

  updateMyReview(
    googlePlaceId: string,
    payload: Partial<CreateReviewPayload>,
  ): Promise<ReviewItem> {
    const body: Record<string, any> = {};
    if (payload.rating !== undefined) body.rating = payload.rating;
    if (payload.comment !== undefined || payload.content !== undefined) {
      body.comment = payload.comment ?? payload.content;
    }
    if (payload.spendingRange !== undefined) body.spendingRange = payload.spendingRange;
    if (payload.photoUrls !== undefined || payload.photos !== undefined) {
      body.photoUrls = payload.photoUrls ?? payload.photos;
    }

    return apiFetch<ReviewItem>(
      `/api/v1/places/${encodeURIComponent(googlePlaceId)}/reviews/me`,
      {
        method: 'PATCH',
        body: JSON.stringify(body),
      }
    );
  },

  deleteMyReview(googlePlaceId: string): Promise<{ success: boolean; message: string }> {
    return apiFetch<{ success: boolean; message: string }>(
      `/api/v1/places/${encodeURIComponent(googlePlaceId)}/reviews/me`,
      {
        method: 'DELETE',
      }
    );
  },
};
