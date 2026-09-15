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

export const CHAT_HISTORY_ITEMS: ChatHistoryItem[] = [
  {
    id: 'h1',
    title: 'Tư vấn chuyến đi Đà Lạt',
    lastMessage: 'Cảm ơn bạn! Mình sẽ lưu lại danh sách các quán cafe này.',
    time: '10:45',
    category: 'planning',
    icon: 'sparkles',
    iconColor: '#3B82F6',
    iconBg: '#DBEAFE',
  },
  {
    id: 'h2',
    title: 'Gợi ý quán ăn Hạ Long',
    lastMessage: 'Bạn nên thử hải sản tại chợ đêm, rất tươi và giá hợp lý.',
    time: 'Hôm qua',
    category: 'food',
    icon: 'restaurant',
    iconColor: '#10B981',
    iconBg: '#D1FAE5',
  },
  {
    id: 'h3',
    title: 'Lịch trình 3 ngày Hà Nội',
    lastMessage: 'Gợi ý tour đi bộ phố cổ khá thú vị đấy, bạn xem qua nhé.',
    time: '15 Th05',
    category: 'planning',
    icon: 'map',
    iconColor: '#2563EB',
    iconBg: '#DBEAFE',
  },
  {
    id: 'h4',
    title: 'Tìm Homestay Hội An',
    lastMessage: 'Danh sách các phòng còn trống gần khu vực phố cổ...',
    time: '12 Th05',
    category: 'hotel',
    icon: 'bed',
    iconColor: '#7C3AED',
    iconBg: '#EDE9FE',
  },
  {
    id: 'h5',
    title: 'Hỗ trợ đặt vé Phú Quốc',
    lastMessage: 'Vé của bạn đã được xác nhận thành công. Chúc bạn vui vẻ!',
    time: '08 Th05',
    category: 'transport',
    icon: 'ticket',
    iconColor: '#0D9488',
    iconBg: '#CCFBF1',
  },
];

export default function RouteIgnore() {
  return null;
}
