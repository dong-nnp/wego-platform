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

export default function RouteIgnore() {
  return null;
}
