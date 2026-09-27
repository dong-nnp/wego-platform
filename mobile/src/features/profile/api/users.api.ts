import { apiFetch } from '@/lib/api-client';
import type {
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

  getMyFavorites(page = 1, limit = 10) {
    return apiFetch<import('@/lib/types/api.types').FavoritePlacesResponse>(
      `/api/v1/users/me/favorites?page=${page}&limit=${limit}`
    );
  },
};
