import { Ionicons } from '@expo/vector-icons';

export interface SuggestionChip {
  id: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}

export const TRIP_EDIT_SUGGESTIONS: SuggestionChip[] = [
  { id: '1', label: 'Thêm quán cà phê view hoàng hôn', icon: 'cafe-outline' },
  { id: '2', label: 'Đổi quán ăn thành đặc sản địa phương', icon: 'restaurant-outline' },
  { id: '3', label: 'Tối ưu chi phí tiết kiệm hơn', icon: 'wallet-outline' },
  { id: '4', label: 'Thêm điểm check-in chụp ảnh đẹp', icon: 'camera-outline' },
  { id: '5', label: 'Giảm bớt thời gian di chuyển', icon: 'navigate-outline' },
];

export default function RouteIgnore() {
  return null;
}
