export interface HomeCategoryOption {
  id: string;
  label: string;
  icon: string;
}

export const DISCOVERY_CATEGORIES: HomeCategoryOption[] = [
  { id: 'all', label: 'Tất cả', icon: 'sparkles-outline' },
  { id: 'nature', label: 'Thiên nhiên', icon: 'leaf-outline' },
  { id: 'beach', label: 'Biển đảo', icon: 'water-outline' },
  { id: 'city', label: 'Thành phố', icon: 'business-outline' },
  { id: 'culture', label: 'Văn hóa', icon: 'trail-sign-outline' },
];

export const EXPERIENCE_TABS = [
  { id: 'food', label: 'Ăn gì?', icon: 'restaurant-outline' },
  { id: 'play', label: 'Chơi đâu?', icon: 'sparkles-outline' },
] as const;

export const PLAY_CATEGORIES: HomeCategoryOption[] = [
  { id: 'all', label: 'Tất cả', icon: 'sparkles-outline' },
  { id: 'cooking', label: 'Nấu ăn / Làm bánh', icon: 'restaurant-outline' },
  { id: 'craft', label: 'Thủ công', icon: 'cut-outline' },
  { id: 'art', label: 'Nghệ thuật', icon: 'brush-outline' },
  { id: 'sport', label: 'Vận động', icon: 'bicycle-outline' },
  { id: 'outdoor', label: 'Ngoài trời', icon: 'leaf-outline' },
  { id: 'photobooth', label: 'Photobooth', icon: 'camera-outline' },
];

export const FOOD_CATEGORIES: HomeCategoryOption[] = [
  { id: 'all', label: 'Tất cả', icon: 'sparkles-outline' },
  { id: 'daily', label: 'Bữa ăn hằng ngày', icon: 'restaurant-outline' },
  { id: 'specialty', label: 'Đặc sản & Ăn vặt', icon: 'ribbon-outline' },
  { id: 'trending', label: 'Món mới & Xu hướng', icon: 'flame-outline' },
];

export const EXPERIENCE_CATEGORIES = PLAY_CATEGORIES;

export const EXPERIENCE_CITIES = [
  { id: 'all', label: 'Toàn quốc' },
  { id: 'Hồ Chí Minh', label: 'TP. HCM' },
  { id: 'Hà Nội', label: 'Hà Nội' },
  { id: 'Đà Lạt', label: 'Đà Lạt' },
  { id: 'Đà Nẵng', label: 'Đà Nẵng' },
];

export default function RouteIgnore() {
  return null;
}


