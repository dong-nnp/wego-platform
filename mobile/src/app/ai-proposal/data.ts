import { Ionicons } from '@expo/vector-icons';

export interface ActivityItem {
  id: string;
  time: string;
  tag?: {
    text: string;
    icon?: keyof typeof Ionicons.glyphMap;
    type: 'ai' | 'save';
  };
  title: string;
  description: string;
  tip?: string;
}

export interface DayPlan {
  dayNumber: number;
  dayTitle: string;
  activities: ActivityItem[];
}

export interface CostCategory {
  id: string;
  name: string;
  icon: keyof typeof Ionicons.glyphMap;
  amount: string;
}

export const INITIAL_PROPOSAL_DAYS: DayPlan[] = [
  {
    dayNumber: 1,
    dayTitle: 'Ngày 1: Rong chơi',
    activities: [
      {
        id: 'act-1',
        time: '08:00',
        tag: {
          text: 'AI INSIGHT',
          icon: 'flash',
          type: 'ai',
        },
        title: 'Buổi sáng: Ăn sáng và cà phê',
        description:
          'Ngắm toàn cảnh Hội An từ trên cao và thưởng thức cà phê truyền thống.',
        tip: 'Gợi ý: Hãy đến sớm để chọn chỗ ngồi ban công đẹp nhất.',
      },
      {
        id: 'act-2',
        time: '11:30',
        title: 'Buổi chiều: Leo núi',
        description:
          'Thưởng thức món bánh mì ngon nhất thế giới theo đánh giá của đầu bếp Anthony Bourdain.',
      },
    ],
  },
  {
    dayNumber: 2,
    dayTitle: 'Ngày 2: Thiên đường hoa hòe',
    activities: [
      {
        id: 'act-3',
        time: '07:30',
        tag: {
          text: 'TIẾT KIỆM',
          icon: 'shield-checkmark',
          type: 'save',
        },
        title: 'Di chuyển bằng xe bus du lịch',
        description:
          'Tiết kiệm 60% chi phí so với taxi truyền thống. Đón tại sảnh khách sạn.',
      },
    ],
  },
];

// Simple monochrome / black and white outline icons for cost breakdown
export const COST_BREAKDOWN_CATEGORIES: CostCategory[] = [
  {
    id: 'cost-1',
    name: 'Ăn uống & Cà phê',
    icon: 'restaurant-outline',
    amount: '450.000đ',
  },
  {
    id: 'cost-2',
    name: 'Vé xe & Di chuyển',
    icon: 'car-outline',
    amount: '250.000đ',
  },
  {
    id: 'cost-3',
    name: 'Vé tham quan & Trải nghiệm',
    icon: 'ticket-outline',
    amount: '300.000đ',
  },
  {
    id: 'cost-4',
    name: 'Chi phí dự phòng',
    icon: 'shield-checkmark-outline',
    amount: '200.000đ',
  },
];

export default function RouteIgnore() {
  return null;
}
