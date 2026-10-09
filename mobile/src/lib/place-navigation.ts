import type { TripPlaceItem } from './types/api.types';

type NavigablePlace = Pick<
  TripPlaceItem,
  'itemType' | 'locationMode' | 'aiPlaceName' | 'activityTitle'
> & {
  placeCacheId?: number | null;
  placeCache?: {
    id?: number;
    googlePlaceId?: string;
    name?: string;
    formattedAddress?: string | null;
  } | null;
};

export function getTripPlaceDetailHref(place: NavigablePlace, destination?: string) {
  const googlePlaceId = place.placeCache?.googlePlaceId;
  const cacheId = place.placeCacheId ?? place.placeCache?.id;
  // Free time and resting at the previous stop have no new venue to look up.
  if (
    !googlePlaceId &&
    !cacheId &&
    place.itemType === 'ACTIVITY' &&
    (place.locationMode === 'UNSPECIFIED' || place.locationMode === 'STAY_AT_PREVIOUS')
  ) {
    return null;
  }
  const name = place.placeCache?.name || place.aiPlaceName || place.activityTitle || '';
  if (!googlePlaceId && !cacheId && !name) return null;
  return {
    pathname: '/place-detail' as const,
    params: {
      ...(googlePlaceId ? { googlePlaceId } : {}),
      ...(cacheId ? { id: String(cacheId) } : {}),
      name,
      ...(destination ? { destination } : {}),
      ...(place.placeCache?.formattedAddress ? { address: place.placeCache.formattedAddress } : {}),
    },
  };
}

export function normalizePlaceName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Auto-select only an unambiguous exact venue name; never guess the first result. */
export function findExactPlaceMatch<T extends { name: string; formattedAddress?: string | null }>(
  candidates: T[],
  name: string,
  destination?: string,
): T | undefined {
  const normalized = normalizePlaceName(name);
  const matches = candidates.filter(
    (candidate) => normalizePlaceName(candidate.name) === normalized,
  );
  const area = destination ? normalizePlaceName(destination) : '';
  const scoped = area
    ? matches.filter((candidate) =>
        normalizePlaceName(candidate.formattedAddress || '').includes(area),
      )
    : matches;
  return scoped.length === 1 ? scoped[0] : undefined;
}
