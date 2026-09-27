import { apiFetch } from '@/lib/api-client';
import type {
  FavoritePlacesResponse,
  PlaceDetailResponse,
  PlacePhotoItem,
  PlaceSearchResultItem,
} from '@/lib/types/api.types';

export const placesApi = {
  async searchPlaces(q: string, limit = 10): Promise<PlaceSearchResultItem[]> {
    const res = await apiFetch<any>(
      `/api/v1/places/search?q=${encodeURIComponent(q)}&limit=${limit}`,
      undefined,
      { skipAuth: true }
    );
    const rawList: any[] = Array.isArray(res)
      ? res
      : Array.isArray(res?.data)
        ? res.data
        : [];

    return rawList.map((item) => {
      const primaryUrl =
        item.primaryPhoto?.url ||
        item.photos?.[0]?.photoUrl ||
        item.photos?.[0]?.url;

      return {
        ...item,
        latitude: item.location?.lat ?? item.latitude ?? null,
        longitude: item.location?.lng ?? item.longitude ?? null,
        rating: item.rating ?? item.googleRating ?? null,
        userRatingsTotal: item.userRatingsTotal ?? item.googleReviewCount ?? null,
        primaryPhoto: item.primaryPhoto || (primaryUrl ? { url: primaryUrl } : null),
        photos:
          item.photos && Array.isArray(item.photos) && item.photos.length > 0
            ? item.photos.map((p: any) => ({ ...p, photoUrl: p.photoUrl || p.url }))
            : primaryUrl
              ? [{ photoUrl: primaryUrl }]
              : [],
      };
    });
  },

  async getPlaceDetail(googlePlaceId: string): Promise<PlaceDetailResponse> {
    const data = await apiFetch<any>(
      `/api/v1/places/${encodeURIComponent(googlePlaceId)}`,
      undefined,
      { skipAuth: false }
    );
    return {
      ...data,
      rating: data.rating ?? data.googleRating ?? null,
      photos: (data.photos || []).map((p: any) => ({
        ...p,
        photoUrl: p.photoUrl || p.url,
      })),
    };
  },

  async getPlacePhotos(googlePlaceId: string): Promise<PlacePhotoItem[]> {
    const res = await apiFetch<any>(
      `/api/v1/places/${encodeURIComponent(googlePlaceId)}/photos`,
      undefined,
      { skipAuth: true }
    );
    const list = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
    return list.map((p: any) => ({
      ...p,
      photoUrl: p.photoUrl || p.url,
    }));
  },

  async toggleFavorite(id: string | number): Promise<{ favorited: boolean }> {
    const res = await apiFetch<any>(`/api/v1/places/${id}/favorite`, {
      method: 'POST',
    });
    return {
      favorited: Boolean(res?.isFavorite ?? res?.favorited ?? false),
    };
  },

  getMyFavorites(page = 1, limit = 10): Promise<FavoritePlacesResponse> {
    return apiFetch<FavoritePlacesResponse>(
      `/api/v1/users/me/favorites?page=${page}&limit=${limit}`
    );
  },
};
