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
    return apiFetch<ReviewItem>(
      `/api/v1/places/${encodeURIComponent(googlePlaceId)}/reviews`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  updateMyReview(
    googlePlaceId: string,
    payload: Partial<CreateReviewPayload>,
  ): Promise<ReviewItem> {
    return apiFetch<ReviewItem>(
      `/api/v1/places/${encodeURIComponent(googlePlaceId)}/reviews/me`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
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
