import { Ionicons } from '@expo/vector-icons';

export interface ItineraryHighlight {
  time: string;
  title: string;
  type: 'morning' | 'afternoon' | 'transit';
}

export interface TripSummary {
  destination: string;
  days: string;
  people: string;
  budget: string;
  highlights: ItineraryHighlight[];
}

export interface TripChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text?: string;
  tripSummary?: TripSummary;
  time: string;
  tip?: string;
  quickUpdates?: string[];
  hasConfirmAction?: boolean;
}

export interface SuggestionChip {
  id: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}

export const INITIAL_TRIP_CHAT_MESSAGES: TripChatMessage[] = [
  {
    id: 'msg-init',
    role: 'assistant',
    text: 'Chào bạn! Tôi đã tạo xong bản thảo kế hoạch du lịch cho bạn. Dưới đây là tóm tắt lịch trình hiện tại:',
    tripSummary: {
      destination: 'Đà Lạt',
      days: '1',
      people: '2',
      budget: '~1.200.000đ',
      highlights: [
        { time: '08:00', title: 'Buổi sáng: Ăn sáng và cà phê view ngắm cảnh', type: 'morning' },
        { time: '11:30', title: 'Buổi chiều: Leo núi & thưởng thức bánh mì ngon', type: 'afternoon' },
        { time: '07:30 (N2)', title: 'Di chuyển bằng xe bus du lịch tiết kiệm 60%', type: 'transit' },
      ],
    },
    time: 'Vừa xong',
    tip: 'Gợi ý: Bạn có thể yêu cầu đổi quán ăn, thêm quán cà phê, đổi giờ hoặc tối ưu chi phí bất kỳ lúc nào.',
    hasConfirmAction: true,
  },
];

export const TRIP_EDIT_SUGGESTIONS: SuggestionChip[] = [
  { id: '1', label: 'Thêm quán cà phê view hoàng hôn', icon: 'cafe-outline' },
  { id: '2', label: 'Đổi quán ăn thành lẩu bò đặc sản', icon: 'restaurant-outline' },
  { id: '3', label: 'Tối ưu chi phí tiết kiệm hơn', icon: 'wallet-outline' },
  { id: '4', label: 'Thêm điểm check-in sống ảo', icon: 'camera-outline' },
  { id: '5', label: 'Đổi xe bus sang thuê xe máy', icon: 'bicycle-outline' },
];

export default function RouteIgnore() {
  return null;
}
