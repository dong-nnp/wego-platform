import { apiFetch } from '@/lib/api-client';
import type {
  DiscoveryResponse,
  FavoritePlacesResponse,
  PlaceDetailResponse,
  PlacePhotoItem,
  PlaceSearchParams,
  PlaceSearchResultItem,
} from '@/lib/types/api.types';

export const placesApi = {
  async searchPlaces(
    queryOrParams: string | PlaceSearchParams,
    limit = 10,
  ): Promise<PlaceSearchResultItem[]> {
    const params: PlaceSearchParams =
      typeof queryOrParams === 'string' ? { q: queryOrParams, limit } : queryOrParams;

    const queryParts = new URLSearchParams();
    if (params.q?.trim()) queryParts.set('q', params.q.trim());
    queryParts.set('limit', String(params.limit || limit));
    if (params.category) queryParts.set('category', params.category);
    if (params.minRating !== undefined && params.minRating !== null) {
      queryParts.set('minRating', String(params.minRating));
    }
    if (params.radius) queryParts.set('radius', String(params.radius));
    if (params.lat !== undefined && params.lat !== null) {
      queryParts.set('lat', String(params.lat));
    }
    if (params.lng !== undefined && params.lng !== null) {
      queryParts.set('lng', String(params.lng));
    }
    if (params.tags) queryParts.set('tags', params.tags);
    if (params.sort) queryParts.set('sort', params.sort);

    const res = await apiFetch<any>(`/api/v1/places/search?${queryParts.toString()}`, undefined, {
      skipAuth: true,
    });
    const rawList: any[] = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];

    return rawList.map((item) => {
      const primaryUrl =
        item.primaryPhoto?.url || item.photos?.[0]?.photoUrl || item.photos?.[0]?.url;

      return {
        ...item,
        latitude: item.location?.lat ?? item.latitude ?? null,
        longitude: item.location?.lng ?? item.longitude ?? null,
        distance: item.distance ?? null,
        rating: item.rating ?? item.googleRating ?? null,
        userRatingsTotal: item.userRatingsTotal ?? item.googleReviewCount ?? null,
        types: item.types ?? [],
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
      { skipAuth: false },
    );
    return {
      ...data,
      isFavorited: Boolean(data?.isFavorited),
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
      { skipAuth: true },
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
      `/api/v1/users/me/favorites?page=${page}&limit=${limit}`,
    );
  },

  async getDiscoveryPlaces(
    categoryOrOptions?: string | { category?: string; limit?: number },
    limitParam = 20,
  ): Promise<DiscoveryResponse> {
    const params = new URLSearchParams();
    let category: string | undefined;
    let limit = limitParam;

    if (typeof categoryOrOptions === 'object' && categoryOrOptions !== null) {
      category = categoryOrOptions.category;
      if (categoryOrOptions.limit !== undefined) {
        limit = categoryOrOptions.limit;
      }
    } else {
      category = categoryOrOptions;
    }

    if (category && category !== 'all') params.set('category', category);
    params.set('limit', String(limit));

    return apiFetch<DiscoveryResponse>(`/api/v1/places/discovery?${params.toString()}`, undefined, {
      skipAuth: true,
    });
  },

  async getExperiences(options?: {
    city?: string;
    category?: string;
    tab?: 'food' | 'play' | 'all';
    limit?: number;
  }): Promise<import('@/lib/types/api.types').ExperiencesResponse> {
    const params = new URLSearchParams();
    if (options?.city && options.city !== 'all') params.set('city', options.city);
    if (options?.category && options.category !== 'all') params.set('category', options.category);
    if (options?.tab && options.tab !== 'all') params.set('tab', options.tab);
    if (options?.limit) params.set('limit', String(options.limit));

    try {
      return await apiFetch<import('@/lib/types/api.types').ExperiencesResponse>(
        `/api/v1/places/experiences?${params.toString()}`,
        undefined,
        { skipAuth: true },
      );
    } catch (err: any) {
      if (options?.limit && options.limit > 50) {
        params.set('limit', '50');
        return await apiFetch<import('@/lib/types/api.types').ExperiencesResponse>(
          `/api/v1/places/experiences?${params.toString()}`,
          undefined,
          { skipAuth: true },
        );
      }
      throw err;
    }
  },
};
