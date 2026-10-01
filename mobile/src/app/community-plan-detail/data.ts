import { Ionicons } from '@expo/vector-icons';

export interface TimelineActivity {
  id: string;
  timeTag?: string;
  name: string;
  description: string;
  image?: string;
  icon?: keyof typeof Ionicons.glyphMap;
}

export interface DaySchedule {
  dayNumber: number;
  title: string;
  isDashed?: boolean;
  activities: TimelineActivity[];
}

export interface CommunityTourDetail {
  id: string;
  title: string;
  author: {
    name: string;
    avatar: string;
  };
  heroImage: string;
  duration: string;
  budget: string;
  likesCount: string;
  note: string;
}

export const DEFAULT_COMMUNITY_TOUR: CommunityTourDetail = {
  id: 'c-tour-dalat-1',
  title: 'Đà Lạt Tour',
  author: {
    name: 'Minh Anh',
    avatar:
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop',
  },
  heroImage:
    'https://images.unsplash.com/photo-1511497584788-87676104235f?w=900&auto=format&fit=crop',
  duration: '4 Ngày 3 Đêm',
  budget: '4.5M VND',
  likesCount: '1.2k Likes',
  note: '"The BBQ at Tiệm Nướng Trong Rừng is a must-try! Make sure to book 1 day in advance để có chỗ ngồi đẹp gần bìa rừng nhé mọi người."',
};

export const DAY_SCHEDULES: DaySchedule[] = [
  {
    dayNumber: 1,
    title: 'Ngày 1: Trở về và thư giãn',
    isDashed: false,
    activities: [
      {
        id: 'act-1-1',
        timeTag: '08:30 • MORNING COFFEE',
        name: 'An Café',
        description: 'Khởi đầu ngày mới với ly cà phê ấm nóng giữa không gian xanh.',
        image:
          'https://images.unsplash.com/photo-1554118811-1e0d58224f24?w=500&auto=format&fit=crop',
      },
      {
        id: 'act-1-2',
        timeTag: '18:00 • BBQ DINNER',
        name: 'Tiệm Nướng Trong Rừng',
        description: 'Thưởng thức đồ nướng trong không gian rừng thông cực chill.',
        image:
          'https://images.unsplash.com/photo-1544025162-d76694265947?w=500&auto=format&fit=crop',
      },
    ],
  },
  {
    dayNumber: 2,
    title: 'Ngày 2: "Nature Exploration"',
    isDashed: true,
    activities: [
      {
        id: 'act-2-1',
        name: 'Hồ Tuyền Lâm',
        description: 'Chèo SUP ngắm bình minh trên hồ.',
        icon: 'boat-outline',
      },
      {
        id: 'act-2-2',
        name: 'Đường hầm đất sét',
        description: 'Check-in Hồ Vô Cực và các công trình nghệ thuật.',
        icon: 'business-outline',
      },
    ],
  },
];

export default function RouteIgnore() {
  return null;
}
