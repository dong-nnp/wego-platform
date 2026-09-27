import { apiFetch } from '@/lib/api-client';
import type {
  FavoritePlacesResponse,
  MyReviewListResponse,
  UpdateUserProfilePayload,
  UserProfile,
} from '@/lib/types/api.types';

export const usersApi = {
  getMyProfile(): Promise<UserProfile> {
    return apiFetch<UserProfile>('/api/v1/users/me');
  },

  updateMyProfile(payload: UpdateUserProfilePayload): Promise<UserProfile> {
    return apiFetch<UserProfile>('/api/v1/users/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  getMyFavorites(page = 1, limit = 10): Promise<FavoritePlacesResponse> {
    return apiFetch<FavoritePlacesResponse>(
      `/api/v1/users/me/favorites?page=${page}&limit=${limit}`,
    );
  },

  getMyReviews(page = 1, limit = 10): Promise<MyReviewListResponse> {
    return apiFetch<MyReviewListResponse>(
      `/api/v1/users/me/reviews?page=${page}&limit=${limit}`,
    );
  },
};

