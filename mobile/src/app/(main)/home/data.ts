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
  { id: 'play', label: 'Chơi đâu?', icon: 'compass-outline' },
] as const;

export const EXPERIENCE_CATEGORIES: HomeCategoryOption[] = [
  { id: 'all', label: 'Tất cả', icon: 'sparkles-outline' },
  { id: 'workshop', label: 'Workshop', icon: 'color-palette-outline' },
  { id: 'craft', label: 'Thủ công', icon: 'cut-outline' },
  { id: 'art', label: 'Nghệ thuật', icon: 'brush-outline' },
  { id: 'sport', label: 'Vận động', icon: 'bicycle-outline' },
  { id: 'cooking', label: 'Ẩm thực', icon: 'restaurant-outline' },
  { id: 'outdoor', label: 'Ngoài trời', icon: 'leaf-outline' },
  { id: 'photobooth', label: 'Photobooth', icon: 'camera-outline' },
];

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
