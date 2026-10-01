export type PlaceCategoryKey =
  | 'CAFE'
  | 'RESTAURANT'
  | 'HOTEL'
  | 'CULTURE'
  | 'NATURE'
  | 'BEACH'
  | 'MOUNTAIN'
  | 'TRAVEL';

export interface PlaceCategoryInput {
  name?: string | null;
  primaryType?: string | null;
  types?: string[] | null;
  category?: string | null;
  badge?: string | null;
  mealType?: string | null;
}

// 8 asset local đóng gói sẵn trong ứng dụng
export const FALLBACK_ASSETS: Record<PlaceCategoryKey, any> = {
  CAFE: require('@/../assets/fallback/place-cafe.jpg'),
  RESTAURANT: require('@/../assets/fallback/place-restaurant.jpg'),
  HOTEL: require('@/../assets/fallback/place-hotel.jpg'),
  CULTURE: require('@/../assets/fallback/place-culture.jpg'),
  NATURE: require('@/../assets/fallback/place-nature.jpg'),
  BEACH: require('@/../assets/fallback/place-beach.jpg'),
  MOUNTAIN: require('@/../assets/fallback/place-mountain.jpg'),
  TRAVEL: require('@/../assets/fallback/place-travel.jpg'),
};

export const PLACE_CATEGORY_NAMES: Record<PlaceCategoryKey, string> = {
  CAFE: 'Quán Cafe / Tiệm trà',
  RESTAURANT: 'Ẩm thực / Quán ăn',
  HOTEL: 'Khách sạn / Lưu trú',
  CULTURE: 'Di tích / Văn hóa',
  NATURE: 'Thiên nhiên / Sinh thái',
  BEACH: 'Biển đảo',
  MOUNTAIN: 'Núi rừng / Cao nguyên',
  TRAVEL: 'Địa điểm du lịch',
};

// Danh sách các URL mock/hardcode mặc định cũ cần lọc bỏ
const LEGACY_DEFAULT_PHOTO_PATTERNS = [
  'photo-1544025162-d76694265947', // Món sườn nướng
  'photo-1506744038136-46273834b3fb', // Thung lũng
  'photo-1507525428034-b723cf961d3e', // Bờ biển
  'photo-1555396273-367ea4eb4db5', // Món ăn bàn tiệc
  'photo-1565299585323-38d6b0865b47', // Pizza
  'photo-1517248135467-4c7edcad34c4', // Nhà hàng
  'photo-1583258292688-d0213df4a3a8', // Chợ đêm
  'photo-1528127269322-539801943592', // Chùa
];

/**
 * Lọc bỏ URL rỗng hoặc các URL hardcode mặc định cũ
 * Trả về null nếu không phải ảnh thật hợp lệ
 */
export function sanitizePhotoUrl(url?: string | null): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (trimmed.length === 0) return null;

  for (const pattern of LEGACY_DEFAULT_PHOTO_PATTERNS) {
    if (trimmed.includes(pattern)) {
      return null;
    }
  }

  return trimmed;
}

/**
 * Phân loại địa điểm có thứ tự ưu tiên nghiêm ngặt (Waterfall)
 * 1. Loại cụ thể từ dữ liệu có cấu trúc (primaryType, types, category)
 * 2. Từ khóa rõ ràng trong tên (name)
 * 3. Ngữ cảnh bổ trợ (mealType, badge)
 * 4. Fallback chung (TRAVEL)
 */
export function detectPlaceCategory(input?: PlaceCategoryInput | null): PlaceCategoryKey {
  if (!input) return 'TRAVEL';

  // --- MỨC 1: Dữ liệu có cấu trúc (Structured types) ---
  const rawTypes = [
    input.primaryType,
    input.category,
    ...(Array.isArray(input.types) ? input.types : []),
  ]
    .filter(Boolean)
    .map((t) => String(t).toLowerCase());

  for (const type of rawTypes) {
    if (['cafe', 'coffee_shop', 'bakery', 'tea_house'].includes(type)) {
      return 'CAFE';
    }
    if (['restaurant', 'food', 'meal_takeaway', 'meal_delivery', 'bar', 'bistro'].includes(type)) {
      return 'RESTAURANT';
    }
    if (['lodging', 'hotel', 'resort', 'guest_house', 'hostel', 'motel'].includes(type)) {
      return 'HOTEL';
    }
    if (['culture', 'heritage', 'monument', 'historical_landmark'].includes(type)) {
      return 'CULTURE';
    }
    if (['beach', 'island', 'sea'].includes(type)) {
      return 'BEACH';
    }
    if (['mountain', 'hill', 'plateau'].includes(type)) {
      return 'MOUNTAIN';
    }
    if (['park', 'campground', 'zoo', 'amusement_park'].includes(type)) {
      return 'NATURE';
    }
    // Chú ý: Bỏ qua natural_feature và tourist_attraction vì quá rộng
  }

  // --- MỨC 2: Từ khóa rõ ràng trong tên ---
  if (input.name && typeof input.name === 'string') {
    const nameLower = input.name.toLowerCase();

    // 1. Cafe & đồ uống
    if (
      nameLower.includes('cafe') ||
      nameLower.includes('cà phê') ||
      nameLower.includes('coffee') ||
      nameLower.includes('trà sữa') ||
      nameLower.includes('tiệm trà') ||
      nameLower.includes('tiệm bánh') ||
      nameLower.includes('roastery')
    ) {
      return 'CAFE';
    }

    // 2. Ẩm thực & Quán ăn (cụm từ ghép rõ ràng, KHÔNG lấy từ "quán" đơn lẻ)
    if (
      nameLower.includes('quán ăn') ||
      nameLower.includes('nhà hàng') ||
      nameLower.includes('quán cơm') ||
      nameLower.includes('quán bún') ||
      nameLower.includes('quán phở') ||
      nameLower.includes('quán ốc') ||
      nameLower.includes('quán lẩu') ||
      nameLower.includes('quán nướng') ||
      nameLower.includes('bánh mì') ||
      nameLower.includes('hủ tiếu') ||
      nameLower.includes('cơm tấm') ||
      nameLower.includes('bún bò') ||
      nameLower.includes('hải sản') ||
      nameLower.includes('tiệm ăn') ||
      nameLower.includes('ẩm thực') ||
      nameLower.includes('bánh canh')
    ) {
      return 'RESTAURANT';
    }

    // 3. Khách sạn & Lưu trú
    if (
      nameLower.includes('khách sạn') ||
      nameLower.includes('hotel') ||
      nameLower.includes('resort') ||
      nameLower.includes('homestay') ||
      nameLower.includes('villa') ||
      nameLower.includes('hostel') ||
      nameLower.includes('nhà nghỉ')
    ) {
      return 'HOTEL';
    }

    // 4. Tâm linh, Di tích & Văn hóa
    if (
      nameLower.includes('chùa ') ||
      nameLower.startsWith('chùa') ||
      nameLower.includes('đền ') ||
      nameLower.includes('miếu ') ||
      nameLower.includes('lăng ') ||
      nameLower.includes('nhà thờ ') ||
      nameLower.includes('thiền viện') ||
      nameLower.includes('tu viện') ||
      nameLower.includes('bảo tàng ') ||
      nameLower.includes('di tích ') ||
      nameLower.includes('văn miếu') ||
      nameLower.includes('phố cổ')
    ) {
      return 'CULTURE';
    }

    // 5. Biển đảo (loại trừ ngoại lệ Tam Đảo, bãi đỗ xe, bãi giữ xe)
    const isParking = nameLower.includes('bãi đỗ') || nameLower.includes('bãi giữ') || nameLower.includes('bãi xe');
    if (
      !nameLower.includes('tam đảo') &&
      !isParking &&
      (nameLower.includes('bãi biển') ||
        nameLower.includes('bãi tắm') ||
        nameLower.includes('bờ biển') ||
        nameLower.includes('hòn đảo') ||
        nameLower.includes('vịnh ') ||
        nameLower.startsWith('bãi ') ||
        nameLower.includes(' bãi '))
    ) {
      return 'BEACH';
    }

    // 6. Núi rừng & Cao nguyên
    if (
      nameLower.includes('ngọn núi') ||
      nameLower.includes('đỉnh núi') ||
      nameLower.includes('đèo ') ||
      nameLower.includes('săn mây') ||
      nameLower.includes('đồi thông') ||
      nameLower.includes('đồi chè') ||
      nameLower.includes('đồi ') ||
      nameLower.startsWith('đồi') ||
      nameLower.includes('cao nguyên') ||
      nameLower.includes('tà xùa') ||
      nameLower.includes('đỉnh fansipan') ||
      nameLower.includes('đỉnh mây')
    ) {
      return 'MOUNTAIN';
    }

    // 7. Thiên nhiên & Sinh thái
    if (
      nameLower.includes('vườn quốc gia') ||
      nameLower.includes('công viên') ||
      nameLower.includes('thác ') ||
      nameLower.includes('suối ') ||
      nameLower.includes('hồ ') ||
      nameLower.includes('măng đen') ||
      nameLower.includes('rừng ') ||
      nameLower.includes('sinh thái')
    ) {
      return 'NATURE';
    }
  }

  // --- MỨC 3: Context bổ trợ (category cấp cao & gợi ý AI chat) ---
  if (rawTypes.includes('nature')) {
    return 'NATURE';
  }
  if (rawTypes.includes('culture')) {
    return 'CULTURE';
  }

  if (input.mealType) {
    const meal = input.mealType.toLowerCase();
    if (meal.includes('sáng') || meal.includes('trưa') || meal.includes('tối')) {
      return 'RESTAURANT';
    }
    if (meal.includes('cafe')) {
      return 'CAFE';
    }
  }

  if (input.badge) {
    const badge = input.badge.toUpperCase();
    if (badge.includes('BỮA') || badge.includes('ẨM THỰC') || badge.includes('ĂN')) {
      return 'RESTAURANT';
    }
    if (badge.includes('CAFE')) {
      return 'CAFE';
    }
  }

  // --- MỨC 4: Fallback chung ---
  return 'TRAVEL';
}

/**
 * Phân loại ảnh bìa chuyến đi theo điểm đến (Destination)
 */
export function detectTripDestinationCategory(destination?: string | null): PlaceCategoryKey {
  if (!destination || typeof destination !== 'string') return 'TRAVEL';
  const destLower = destination.toLowerCase().trim();

  // Biển đảo
  const beachDestinations = [
    'nha trang',
    'phú quốc',
    'quy nhơn',
    'vũng tàu',
    'phú yên',
    'côn đảo',
    'cát bà',
    'hạ long',
    'phan thiết',
    'mũi né',
    'sầm sơn',
    'cửa lò',
    'đà nẵng',
  ];
  if (beachDestinations.some((d) => destLower.includes(d))) {
    return 'BEACH';
  }

  // Núi rừng / Cao nguyên
  const mountainDestinations = [
    'đà lạt',
    'sa pa',
    'sapa',
    'hà giang',
    'tam đảo',
    'mộc châu',
    'măng đen',
    'điện biên',
    'lai châu',
    'ba vì',
    'cao bằng',
    'yên bái',
  ];
  if (mountainDestinations.some((d) => destLower.includes(d))) {
    return 'MOUNTAIN';
  }

  // Cố đô / Di sản văn hóa
  const cultureDestinations = ['huế', 'hội an', 'hà nội', 'ninh bình', 'tràng an'];
  if (cultureDestinations.some((d) => destLower.includes(d))) {
    return 'CULTURE';
  }

  return 'TRAVEL';
}

/**
 * Lấy asset fallback local cho một địa điểm cụ thể
 */
export function getPlaceFallbackAsset(input?: PlaceCategoryInput | null) {
  const category = detectPlaceCategory(input);
  return FALLBACK_ASSETS[category];
}

/**
 * Lấy asset fallback local cho ảnh bìa chuyến đi
 */
export function getTripCoverFallbackAsset(destination?: string | null) {
  const category = detectTripDestinationCategory(destination);
  return FALLBACK_ASSETS[category];
}
