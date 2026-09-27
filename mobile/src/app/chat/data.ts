import type { Ionicons } from '@expo/vector-icons';

export interface ChatMessageItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
}

export interface ChatSuggestion {
  id: string;
  category: 'itinerary' | 'places' | 'budget' | 'food';
  title: string;
  subtitle: string;
  prompt: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconColor: string;
  badgeBg: string;
}

export const SUGGESTION_CARDS: ChatSuggestion[] = [
  {
    id: 'itinerary',
    category: 'itinerary',
    title: 'Lịch trình du lịch',
    subtitle: '3 ngày 2 đêm ở Đà Nẵng',
    prompt: 'Lên giúp tôi lịch trình 3 ngày 2 đêm ở Đà Nẵng chi tiết với bạn bè',
    icon: 'map',
    iconColor: '#0060A9',
    badgeBg: '#EFF6FF',
  },
  {
    id: 'places',
    category: 'places',
    title: 'Điểm check-in đẹp',
    subtitle: 'Nổi tiếng tại Hà Nội',
    prompt: 'Gợi ý các địa điểm check-in đẹp và nổi tiếng ở Hà Nội trong 1 ngày',
    icon: 'camera',
    iconColor: '#0284C7',
    badgeBg: '#E0F2FE',
  },
  {
    id: 'budget',
    category: 'budget',
    title: 'Tối ưu chi phí',
    subtitle: 'Đi Phú Quốc tiết kiệm',
    prompt: 'Tư vấn chi phí đi Phú Quốc tiết kiệm cho 2 người trong 4 ngày',
    icon: 'wallet',
    iconColor: '#16A34A',
    badgeBg: '#DCFCE7',
  },
  {
    id: 'food',
    category: 'food',
    title: 'Khám phá ẩm thực',
    subtitle: 'Món ngon phố cổ Huế',
    prompt: 'Gợi ý lịch trình tour ẩm thực khám phá món ngon Huế cuối tuần',
    icon: 'restaurant',
    iconColor: '#EA580C',
    badgeBg: '#FFEDD5',
  },
];

export const SUGGESTIONS = SUGGESTION_CARDS.map((c) => c.prompt);

export default function RouteIgnore() {
  return null;
}
