import { stripDiacritics, getDestinationSearchTerms } from '../../places/utils/text.util';

export interface PlaceCandidate {
  id: number;
  googlePlaceId?: string | null;
  name?: string | null;
  formattedAddress?: string | null;
  types?: string | null;
  searchText?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

export interface AiPlaceInput {
  itemType?: string | null;
  locationMode?: string | null;
  activityTitle?: string | null;
  aiPlaceName?: string | null;
  aiDescription?: string | null;
  placeCacheId?: unknown;
  googlePlaceId?: unknown;
}

export interface MatchResult {
  placeCacheId: number | null;
  isVerified: boolean;
  matchedPlace?: PlaceCandidate;
  matchedTypes: string | null;
  isIdRejected: boolean;
  rejectReason?: string;
}

/**
 * Phân tích và kiểm tra định dạng ID nguyên (placeCacheId).
 * Tránh trường hợp truyền "abc", "NaN", số âm, float bị parse thành NaN rồi hiểu nhầm là không có ID.
 */
export function parseSafePlaceCacheId(raw: unknown): {
  isProvided: boolean;
  isValid: boolean;
  id: number | null;
} {
  if (raw === undefined || raw === null || raw === '') {
    return { isProvided: false, isValid: false, id: null };
  }

  if (typeof raw === 'number') {
    if (Number.isInteger(raw) && raw > 0) {
      return { isProvided: true, isValid: true, id: raw };
    }
    return { isProvided: true, isValid: false, id: null };
  }

  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (/^\d+$/.test(trimmed)) {
      const parsed = parseInt(trimmed, 10);
      if (parsed > 0) {
        return { isProvided: true, isValid: true, id: parsed };
      }
    }
    return { isProvided: true, isValid: false, id: null };
  }

  return { isProvided: true, isValid: false, id: null };
}

/**
 * Phân tích và kiểm tra định dạng googlePlaceId.
 */
export function parseSafeGooglePlaceId(raw: unknown): {
  isProvided: boolean;
  isValid: boolean;
  id: string | null;
} {
  if (raw === undefined || raw === null) {
    return { isProvided: false, isValid: false, id: null };
  }

  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.length > 0) {
      return { isProvided: true, isValid: true, id: trimmed };
    }
    return { isProvided: true, isValid: false, id: null };
  }

  return { isProvided: true, isValid: false, id: null };
}

/**
 * Thuật toán so khớp ứng viên địa điểm ID-First & Whitelist nghiêm ngặt:
 * 1. Khi AI cung cấp ID (dù 1 hay cả 2), BẮT BUỘC ID phải hợp lệ và nằm trong danh sách whitelist ứng viên.
 * 2. Khi AI cung cấp CẢ HAI ID:
 *    - Cả hai đều phải tìm thấy trong whitelist.
 *    - Cả hai đều phải cùng trỏ về một địa điểm duy nhất.
 *    - Nếu một hợp lệ một không hợp lệ, hoặc cả hai không thuộc whitelist, hoặc mâu thuẫn -> TỪ CHỐI TOÀN BỘ CẶP ID.
 * 3. KHI ĐÃ CUNG CẤP ID HOẶC ID BỊ TỪ CHỐI:
 *    - TUYỆT ĐỐI CHẶN FALLBACK THEO TÊN! Trả về isVerified=false, placeCacheId=null.
 * 4. CHỈ SO KHỚP THEO TÊN khi hoàn toàn không có ID nào được gửi.
 *    - Nếu có nhiều chi nhánh không phân biệt được qua địa chỉ trong mô tả -> Để isVerified=false.
 */
export function resolveAiPlaceCandidate(
  place: AiPlaceInput,
  allKnownPlaces: PlaceCandidate[],
  preloadedPlaceCaches: PlaceCandidate[] = [],
  dest?: string,
): MatchResult {
  const parsedCacheId = parseSafePlaceCacheId(place.placeCacheId);
  const parsedGoogleId = parseSafeGooglePlaceId(place.googlePlaceId);

  const hasProvidedAnyId = parsedCacheId.isProvided || parsedGoogleId.isProvided;
  let matchedPlace: PlaceCandidate | undefined;
  let isIdRejected = false;
  let rejectReason: string | undefined;

  if (hasProvidedAnyId) {
    // Trường hợp 1: CẢ HAI ID ĐỀU ĐƯỢC CUNG CẤP
    if (parsedCacheId.isProvided && parsedGoogleId.isProvided) {
      if (!parsedCacheId.isValid || !parsedGoogleId.isValid) {
        isIdRejected = true;
        rejectReason = 'Định dạng một trong hai ID không hợp lệ';
      } else {
        const matchById = allKnownPlaces.find((kp) => kp.id === parsedCacheId.id);
        const matchByGoogleId = allKnownPlaces.find((kp) => kp.googlePlaceId === parsedGoogleId.id);

        if (!matchById || !matchByGoogleId) {
          isIdRejected = true;
          rejectReason = 'Một hoặc cả hai ID không thuộc whitelist ứng viên';
        } else if (matchById.id !== matchByGoogleId.id) {
          isIdRejected = true;
          rejectReason = 'Cặp ID mâu thuẫn (trỏ tới 2 địa điểm khác nhau)';
        } else {
          matchedPlace = matchById;
        }
      }
    }
    // Trường hợp 2: CHỈ CUNG CẤP placeCacheId
    else if (parsedCacheId.isProvided) {
      if (!parsedCacheId.isValid) {
        isIdRejected = true;
        rejectReason = 'Định dạng placeCacheId không hợp lệ';
      } else {
        const matchById = allKnownPlaces.find((kp) => kp.id === parsedCacheId.id);
        if (!matchById) {
          isIdRejected = true;
          rejectReason = `placeCacheId=${parsedCacheId.id} không thuộc whitelist ứng viên`;
        } else {
          matchedPlace = matchById;
        }
      }
    }
    // Trường hợp 3: CHỈ CUNG CẤP googlePlaceId
    else if (parsedGoogleId.isProvided) {
      if (!parsedGoogleId.isValid) {
        isIdRejected = true;
        rejectReason = 'Định dạng googlePlaceId không hợp lệ';
      } else {
        const matchByGoogleId = allKnownPlaces.find((kp) => kp.googlePlaceId === parsedGoogleId.id);
        if (!matchByGoogleId) {
          isIdRejected = true;
          rejectReason = `googlePlaceId=${parsedGoogleId.id} không thuộc whitelist ứng viên`;
        } else {
          matchedPlace = matchByGoogleId;
        }
      }
    }

    // NGUYÊN TẮC: Khi đã có ID hoặc ID bị reject -> CHẶN HOÀN TOÀN FALLBACK THEO TÊN
    return {
      placeCacheId: matchedPlace ? matchedPlace.id : null,
      isVerified: !!matchedPlace,
      matchedPlace,
      matchedTypes: matchedPlace?.types ?? null,
      isIdRejected,
      rejectReason,
    };
  }

  // ─── CHỈ SO KHỚP THEO TÊN KHI HOÀN TOÀN KHÔNG CÓ ID NÀO ĐƯỢC CUNG CẤP ───
  const aiRawName = (place.aiPlaceName ?? '').trim();
  const aiNorm = stripDiacritics(aiRawName);

  if (aiNorm.length >= 3) {
    // 1. So khớp trong danh sách knownPlaces
    const nameMatches = allKnownPlaces.filter((kp) => {
      const kpNorm = stripDiacritics(kp.name ?? '').trim();
      if (!kpNorm || kpNorm.length < 3) return false;
      return kpNorm === aiNorm || kpNorm.includes(aiNorm) || aiNorm.includes(kpNorm);
    });

    if (nameMatches.length === 1) {
      matchedPlace = nameMatches[0];
    } else if (nameMatches.length > 1) {
      // Nhiều chi nhánh cùng tên: thử phân biệt qua địa chỉ / mô tả
      const placeContext = stripDiacritics(
        (place.aiDescription ?? '') + ' ' + (place.aiPlaceName ?? ''),
      ).toLowerCase();
      const filtered = nameMatches.filter((kp) => {
        const addr = stripDiacritics(kp.formattedAddress ?? '').toLowerCase();
        const streetPart = addr.split(',')[0]?.trim() || '';
        return streetPart.length >= 3 && placeContext.includes(streetPart);
      });
      if (filtered.length === 1) {
        matchedPlace = filtered[0];
      }
      // Nếu vẫn không phân biệt được -> matchedPlace là undefined
    }

    // 2. Tra cứu từ batch PlaceCache đã preload sẵn
    if (!matchedPlace && preloadedPlaceCaches.length > 0) {
      const destTerms = dest
        ? getDestinationSearchTerms(dest).map((t) => stripDiacritics(t).toLowerCase())
        : [];
      const dbMatches = preloadedPlaceCaches.filter((cached) => {
        const cNorm = stripDiacritics(cached.name ?? '').trim();
        if (!cNorm || cNorm.length < 3) return false;
        const isNameMatched = cNorm === aiNorm || cNorm.includes(aiNorm) || aiNorm.includes(cNorm);
        if (!isNameMatched) return false;

        if (destTerms.length > 0) {
          const searchNorm = (cached.searchText ?? '').toLowerCase();
          const addrNorm = stripDiacritics(cached.formattedAddress ?? '').toLowerCase();
          const matchedDest = destTerms.some(
            (t) => searchNorm.includes(t) || addrNorm.includes(t),
          );
          if (!matchedDest) {
            return false;
          }
        }
        return true;
      });

      if (dbMatches.length === 1) {
        matchedPlace = dbMatches[0];
      }
    }
  }

  return {
    placeCacheId: matchedPlace ? matchedPlace.id : null,
    isVerified: !!matchedPlace,
    matchedPlace,
    matchedTypes: matchedPlace?.types ?? null,
    isIdRejected: false,
  };
}
