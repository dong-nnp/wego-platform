import { placesApi } from './places.api';
import { usersApi } from '@/features/profile/api/users.api';
import type {
  DiscoveryPlaceItem,
  DiscoveryResponse,
  PlaceSearchResultItem,
  UserProfile,
} from '@/lib/types/api.types';

type Preferences = Pick<UserProfile, 'interests' | 'travelStyles'>;

const categorySearch: Record<string, { types: string; query: string }> = {
  nature: {
    types:
      'national_park,park,natural_feature,hiking_area,campground,garden,waterfall,mountain_peak',
    query: 'cảnh quan thiên nhiên Việt Nam',
  },
  beach: { types: 'beach,island,resort', query: 'bãi biển Việt Nam' },
  city: {
    types: 'shopping_mall,amusement_park,observation_deck,aquarium,zoo',
    query: 'địa điểm tham quan thành phố Việt Nam',
  },
  culture: {
    types: 'museum,temple,church,place_of_worship,historical_landmark,monument,cultural_landmark',
    query: 'di tích lịch sử văn hóa Việt Nam',
  },
};

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

const preferenceKeywords: Record<string, string[]> = {
  'nhiep anh': ['nature', 'park', 'viewpoint', 'landmark', 'scenic'],
  'am thuc': ['restaurant', 'food', 'market'],
  'leo nui': ['nature', 'mountain', 'hiking', 'national_park'],
  'bien dao': ['beach', 'island', 'bien', 'dao'],
  'chua lanh': ['nature', 'park', 'spa', 'garden'],
  'ca phe': ['cafe', 'coffee'],
  'van hoa': ['culture', 'museum', 'temple', 'cultural'],
  'lich su': ['culture', 'museum', 'historical', 'monument'],
  'nghi duong': ['beach', 'resort', 'spa', 'lodging'],
  resort: ['beach', 'resort', 'spa', 'lodging'],
  backpacking: ['nature', 'mountain', 'hiking', 'campground'],
};

function getMatches(text: string, preferences: Preferences | null): string[] {
  const normalized = normalize(text);
  return [...new Set([...(preferences?.interests ?? []), ...(preferences?.travelStyles ?? [])])]
    .filter((preference) =>
      (preferenceKeywords[normalize(preference)] ?? [normalize(preference)]).some((keyword) =>
        normalized.includes(keyword),
      ),
    )
    .map((preference) =>
      preference === 'backpacking' ? 'Phượt' : preference === 'resort' ? 'Nghỉ dưỡng' : preference,
    );
}

function toDiscoveryPlace(
  place: PlaceSearchResultItem,
  forcedCategory?: string,
): DiscoveryPlaceItem {
  const types = [place.primaryType ?? '', ...(place.types ?? [])].join(' ').toLowerCase();
  const name = normalize(place.name);
  const inferredCategory =
    /beach|island/.test(types) || /\bbai bien\b|\bdao\b/.test(name)
      ? 'beach'
      : /museum|temple|historical|cultural|monument|church|place_of_worship/.test(types) ||
          /\bbao tang\b|\bchua\b|\bdi tich\b|\bden tho\b/.test(name)
        ? 'culture'
        : /national_park|(?:^| )park(?: |$)|mountain|hiking|garden|natural|campground|waterfall/.test(
              types,
            ) || /\bnui\b|\bthac\b|\bvuon quoc gia\b|\bcong vien\b/.test(name)
          ? 'nature'
          : 'city';
  const category = forcedCategory ?? inferredCategory;
  return {
    id: place.id,
    googlePlaceId: place.googlePlaceId,
    placeType: 'SPECIFIC',
    name: place.name,
    formattedAddress: place.formattedAddress ?? '',
    primaryPhoto:
      place.primaryPhoto ?? (place.photos[0] ? { url: place.photos[0].photoUrl } : null),
    category,
    badge: 'Gợi ý khám phá',
    reason: 'Khám phá địa điểm cho chuyến đi tiếp theo của bạn.',
    sources: [],
    displayOrder: 0,
    updatedAt: '',
    latitude: place.latitude ?? null,
    longitude: place.longitude ?? null,
    // Search ratings are from Google, not WEGO reviews.
    wegoRating: null,
    wegoReviewCount: 0,
  };
}

export async function getHomeRecommendations(
  signedIn: boolean,
  category = 'all',
): Promise<DiscoveryResponse> {
  const categoryConfig = categorySearch[category];
  const [discovery, profile] = await Promise.allSettled([
    placesApi.getDiscoveryPlaces({ limit: 20, ...(categoryConfig ? { category } : {}) }),
    signedIn ? usersApi.getMyProfile() : Promise.resolve(null),
  ]);
  const preferences = profile.status === 'fulfilled' ? profile.value : null;
  let response: DiscoveryResponse;
  const searchTypes = new Map<string, string>();

  const isAllCategory = category === 'all';
  const discoveryValue = discovery.status === 'fulfilled' ? discovery.value : null;
  const discoveryItems = Array.isArray(discoveryValue?.data) ? discoveryValue.data : [];

  const matchedDiscovery = isAllCategory
    ? discoveryItems
    : discoveryItems.filter((place) => place.category === category);

  // If "all" has existing discovery, use it directly without search (preserves regression test behaviour).
  if (isAllCategory && matchedDiscovery.length > 0 && discoveryValue) {
    response = {
      ...discoveryValue,
      data: matchedDiscovery,
    };
  } else if (!isAllCategory && matchedDiscovery.length >= 6 && discoveryValue) {
    response = {
      ...discoveryValue,
      data: matchedDiscovery,
    };
  } else {
    // If category has < 6 places in discovery (e.g. 0 city places or few beach places) or discovery is empty/failed,
    // supplement or populate with searchPlaces matching the category.
    let places: PlaceSearchResultItem[] = [];
    try {
      places = await placesApi.searchPlaces({
        limit: 20,
        sort: 'high_rating',
        ...(categoryConfig ? { category: categoryConfig.types } : {}),
      });
      if (categoryConfig) {
        places = places.filter((place) => toDiscoveryPlace(place).category === category);
      }
      if (places.length === 0) {
        places = await placesApi.searchPlaces({
          q: categoryConfig?.query ?? 'địa điểm du lịch Việt Nam',
          limit: 20,
          sort: 'high_rating',
        });
        if (categoryConfig) {
          places = places.filter((place) => toDiscoveryPlace(place).category === category);
        }
      }
    } catch (err) {
      if (matchedDiscovery.length === 0 && discovery.status === 'rejected') throw discovery.reason;
      if (matchedDiscovery.length === 0) throw err;
    }

    if (places.length === 0 && matchedDiscovery.length === 0 && discovery.status === 'rejected') {
      throw discovery.reason;
    }

    for (const place of places) {
      if (!searchTypes.has(place.googlePlaceId)) {
        searchTypes.set(
          place.googlePlaceId,
          [place.primaryType ?? '', ...(place.types ?? [])].join(' '),
        );
      }
    }

    const supplementaryItems = places.map((p) =>
      toDiscoveryPlace(p, isAllCategory ? undefined : category),
    );

    const seenIds = new Set<string>();
    const combined: DiscoveryPlaceItem[] = [];
    for (const item of [...matchedDiscovery, ...supplementaryItems]) {
      if (item.googlePlaceId && seenIds.has(item.googlePlaceId)) continue;
      if (item.googlePlaceId) seenIds.add(item.googlePlaceId);
      combined.push(item);
    }

    response = {
      data: combined,
      isStale: discoveryValue?.isStale ?? false,
      updatedAt: discoveryValue?.updatedAt ?? null,
      expiresAt: discoveryValue?.expiresAt ?? null,
    };
  }

  const seen = new Set<string>();
  const ranked = response.data
    .filter((place) => {
      if (!place.googlePlaceId || seen.has(place.googlePlaceId)) return false;
      seen.add(place.googlePlaceId);
      return true;
    })
    .map((place) => {
      const matches = getMatches(
        `${place.category} ${place.name} ${place.reason} ${searchTypes.get(place.googlePlaceId) ?? ''}`,
        preferences,
      );
      return {
        score: matches.length,
        place:
          matches.length > 0
            ? {
                ...place,
                badge: 'Theo sở thích',
                reason: `Gợi ý theo sở thích: ${matches.join(', ')}.`,
              }
            : place,
      };
    })
    .sort((a, b) => b.score - a.score)
    .map(({ place }) => place);

  return { ...response, data: ranked };
}
