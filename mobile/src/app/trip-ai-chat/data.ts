import { Ionicons } from '@expo/vector-icons';

export interface SuggestionChip {
  id: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}

export const TRIP_EDIT_SUGGESTIONS: SuggestionChip[] = [
  { id: '1', label: 'Lịch trình hơi dày, bỏ bớt điểm cho đỡ mệt', icon: 'leaf-outline' },
  { id: '2', label: 'Gợi ý các phương án khác cho Ngày 2', icon: 'swap-horizontal-outline' },
  { id: '3', label: 'Đổi quán ăn thành đặc sản địa phương', icon: 'restaurant-outline' },
  { id: '4', label: 'Sắp xếp lại thứ tự điểm đi cho tiện đường', icon: 'navigate-outline' },
  { id: '5', label: 'Thêm quán cafe view đẹp chiều Ngày 1', icon: 'cafe-outline' },
  { id: '6', label: 'Tối ưu ngân sách chuyến đi tiết kiệm hơn', icon: 'wallet-outline' },
];

export default function RouteIgnore() {
  return null;
}
