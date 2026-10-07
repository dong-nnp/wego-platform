import { Ionicons } from '@expo/vector-icons';

export interface ChatHistoryItem {
  id: string;
  title: string;
  lastMessage: string;
  time: string;
  category: 'all' | 'planning' | 'food' | 'hotel' | 'transport';
  icon: keyof typeof Ionicons.glyphMap;
  iconColor: string;
  iconBg: string;
}

export interface FilterCategory {
  id: string;
  label: string;
  value: 'all' | 'planning' | 'food' | 'hotel' | 'transport';
}

export const FILTER_CATEGORIES: FilterCategory[] = [
  { id: '1', label: 'Tất cả', value: 'all' },
  { id: '2', label: 'Lập kế hoạch', value: 'planning' },
  { id: '3', label: 'Ẩm thực', value: 'food' },
  { id: '4', label: 'Khách sạn', value: 'hotel' },
  { id: '5', label: 'Di chuyển', value: 'transport' },
];

export default function RouteIgnore() {
  return null;
}
