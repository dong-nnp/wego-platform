import { Ionicons } from '@expo/vector-icons';

export interface PlanAction {
  id: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}

export interface PlanTimelineItem {
  id: string;
  time: string;
  title: string;
  location: string;
  image: string;
  status: 'active' | 'pending';
}

export interface AiSuggestionItem {
  id: string;
  tag: string;
  content: string;
  actionText: string;
}

export interface MemberProfile {
  id: string;
  name: string;
  role: string;
  avatar: string;
}

export const PLAN_ACTIONS: PlanAction[] = [
  {
    id: 'edit',
    label: 'Chỉnh sửa',
    icon: 'pencil-outline',
  },
  {
    id: 'share',
    label: 'Chia sẻ',
    icon: 'share-social-outline',
  },
  {
    id: 'pdf',
    label: 'Xuất PDF',
    icon: 'document-text-outline',
  },
];

export const PLAN_TABS = ['Timeline', 'Thành viên', 'Chi phí', 'Ghi chú'] as const;

export const INITIAL_TIMELINE_ITEMS: PlanTimelineItem[] = [
  {
    id: 'tl-1',
    time: '08:00 AM',
    title: 'Ăn sáng tại Tiệm nướng trong rừng',
    location: 'Đường 1, phường 2',
    image: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=500&auto=format&fit=crop',
    status: 'active',
  },
  {
    id: 'tl-2',
    time: '10:30 AM',
    title: 'Check-in Thung Lũng Tình yêu',
    location: 'Đường 5, phường 11',
    image: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=500&auto=format&fit=crop',
    status: 'pending',
  },
];

export const AI_SUGGESTION: AiSuggestionItem = {
  id: 'ai-sug-1',
  tag: 'GỢI Ý TỪ AI',
  content:
    'Dựa vào vị trí hiện tại, bạn có thể ghé qua Chùa Linh Phước chỉ mất 5 phút đi bộ. Đây là địa điểm được đánh giá 4.8 sao bởi cộng đồng WEGO.',
  actionText: 'Thêm vào lịch trình',
};

export const MEMBERS_DATA = {
  count: 4,
  leader: {
    id: 'm-1',
    name: 'Tú Anh',
    role: 'Trưởng nhóm',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop',
  },
  othersSummary: 'Linh, Đức, Danh và 1 người khác',
  avatars: [
    'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=200&auto=format&fit=crop',
  ],
};

export default function RouteIgnore() {
  return null;
}

