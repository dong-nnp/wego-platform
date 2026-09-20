import type { ImageSourcePropType } from 'react-native';

export type NotificationCategory = 'all' | 'invitation' | 'ai' | 'community';
export type NotificationIcon = 'sparkles' | 'restaurant' | 'medal';

export interface NotificationFilter {
  id: NotificationCategory;
  label: string;
}

export interface NotificationItem {
  id: string;
  section: 'today' | 'earlier';
  category: Exclude<NotificationCategory, 'all'>;
  title: string;
  description?: string;
  time: string;
  unread: boolean;
  icon?: NotificationIcon;
  image?: ImageSourcePropType;
  actions?: 'invitation';
  detailChip?: string;
  eyebrow?: string;
}

export const notificationAssets = {
  headerAvatar: require('../../../assets/notifications/header-avatar.png') as ImageSourcePropType,
  linhDan: require('../../../assets/notifications/linh-dan.png') as ImageSourcePropType,
  trekkingCommunity: require('../../../assets/notifications/trekking-community.png') as ImageSourcePropType,
};

export const notificationFilters: NotificationFilter[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'invitation', label: 'Lời mời' },
  { id: 'ai', label: 'Cập nhật AI' },
  { id: 'community', label: 'Cộng đồng' },
];

export const initialNotifications: NotificationItem[] = [
  {
    id: 'dalat-ai-update',
    section: 'today',
    category: 'ai',
    eyebrow: 'WEGO AI',
    title: 'Lịch trình Đà Lạt đã được tối ưu',
    description:
      'Chúng mình đã cập nhật lộ trình ngày 2 để tránh giờ cao điểm tại Thác Datanla theo sở thích của bạn.',
    time: '5p trước',
    unread: true,
    icon: 'sparkles',
  },
  {
    id: 'ha-giang-invitation',
    section: 'today',
    category: 'invitation',
    title: 'Linh Đan đã mời bạn vào nhóm “Hà Giang Ký Ức”',
    time: '2h trước',
    unread: true,
    image: notificationAssets.linhDan,
    actions: 'invitation',
  },
  {
    id: 'vung-tau-vote',
    section: 'today',
    category: 'community',
    title: 'Chỉ còn 2 giờ để bình chọn địa điểm ăn tối cho chuyến đi Vũng Tàu.',
    time: '4h trước',
    unread: true,
    icon: 'restaurant',
    detailChip: 'Lẩu Cá Đuối hay Gành Hào?',
  },
  {
    id: 'trekking-likes',
    section: 'earlier',
    category: 'community',
    title: 'Minh Quân và 12 người khác đã thích bài viết “Tips trekking Tà Năng” của bạn.',
    time: 'Hôm qua',
    unread: false,
    image: notificationAssets.trekkingCommunity,
  },
  {
    id: 'guide-milestone',
    section: 'earlier',
    category: 'community',
    title: 'Chúc mừng! Bạn đã đạt huy hiệu “Người dắt đường tận tụy” tháng này.',
    time: '2 ngày trước',
    unread: false,
    icon: 'medal',
  },
];
