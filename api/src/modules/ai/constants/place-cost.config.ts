export const PLACE_COST_BY_TYPE: Record<string, { min: number; max: number }> = {
  restaurant: { min: 120_000, max: 250_000 },
  seafood_restaurant: { min: 250_000, max: 450_000 },
  food: { min: 80_000, max: 180_000 },
  cafe: { min: 35_000, max: 65_000 },
  coffee_shop: { min: 35_000, max: 65_000 },
  bakery: { min: 30_000, max: 60_000 },
  bar: { min: 120_000, max: 300_000 },
  night_club: { min: 200_000, max: 500_000 },
  tourist_attraction: { min: 50_000, max: 150_000 },
  amusement_park: { min: 600_000, max: 950_000 },
  theme_park: { min: 600_000, max: 950_000 },
  water_park: { min: 300_000, max: 600_000 },
  zoo: { min: 200_000, max: 400_000 },
  museum: { min: 30_000, max: 60_000 },
  historical_landmark: { min: 20_000, max: 50_000 },
  point_of_interest: { min: 30_000, max: 80_000 },
  park: { min: 0, max: 0 },
  natural_feature: { min: 0, max: 0 },
  beach: { min: 0, max: 0 },
  place_of_worship: { min: 0, max: 0 },
  church: { min: 0, max: 0 },
  hindu_temple: { min: 0, max: 0 },
  market: { min: 50_000, max: 100_000 }, // chi phí ăn vặt/mua sắm nhẹ
  shopping_mall: { min: 50_000, max: 150_000 },
  lodging: { min: 0, max: 0 }, // không tính vào chi phí ngày của địa điểm
  hotel: { min: 0, max: 0 },
  resort: { min: 0, max: 0 },
  // fallback mặc định nếu type không khớp gì
  DEFAULT: { min: 60_000, max: 150_000 },
};

/**
 * Tính chi phí ước tính theo type địa điểm cho cả đoàn (số người).
 * Hỗ trợ chuỗi types dạng mảng hoặc chuỗi phân cách dấu phẩy ("restaurant, food, point_of_interest").
 */
export function estimateCostForType(
  typesInput: string | string[] | null | undefined,
  numberOfPeople: number,
  placeName?: string,
): number {
  const people = Math.max(1, numberOfPeople || 1);

  // 1. Kiểm tra từ khóa đặc biệt trong tên địa điểm trước (tăng độ chính xác)
  const lowerName = (placeName ?? '').toLowerCase();
  if (lowerName.includes('hải sản') || lowerName.includes('seafood')) {
    const range = PLACE_COST_BY_TYPE.seafood_restaurant;
    return Math.round(((range.min + range.max) / 2) * people);
  }
  if (
    lowerName.includes('vinwonders') ||
    lowerName.includes('bà nà') ||
    lowerName.includes('safari') ||
    lowerName.includes('cáp treo')
  ) {
    const range = PLACE_COST_BY_TYPE.amusement_park;
    return Math.round(((range.min + range.max) / 2) * people);
  }
  if (
    lowerName.includes('resort') ||
    lowerName.includes('khách sạn') ||
    lowerName.includes('hotel') ||
    lowerName.includes('homestay')
  ) {
    return 0; // Check-in/nghỉ ngơi không tính vé
  }
  if (
    lowerName.includes('bãi') ||
    lowerName.includes('biển') ||
    lowerName.includes('hoàng hôn') ||
    lowerName.includes('công viên') ||
    lowerName.includes('chùa') ||
    lowerName.includes('nhà thờ')
  ) {
    return 0; // Điểm tham quan tự nhiên/tâm linh miễn phí
  }

  // 2. Tra cứu theo types của Google Places
  let typeList: string[] = [];
  if (Array.isArray(typesInput)) {
    typeList = typesInput.map((t) => t.trim().toLowerCase());
  } else if (typeof typesInput === 'string') {
    typeList = typesInput.split(',').map((t) => t.trim().toLowerCase());
  }

  for (const t of typeList) {
    if (PLACE_COST_BY_TYPE[t]) {
      const range = PLACE_COST_BY_TYPE[t];
      const avgPerPerson = (range.min + range.max) / 2;
      return Math.round(avgPerPerson * people);
    }
  }

  // 3. Fallback mặc định
  const defaultRange = PLACE_COST_BY_TYPE.DEFAULT;
  const defaultAvg = (defaultRange.min + defaultRange.max) / 2;
  return Math.round(defaultAvg * people);
}
