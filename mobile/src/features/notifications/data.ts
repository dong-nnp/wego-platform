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
  headerAvatar: require('../../../assets/notifications/header-avatar.jpg') as ImageSourcePropType,
  linhDan: require('../../../assets/notifications/linh-dan.jpg') as ImageSourcePropType,
  trekkingCommunity:
    require('../../../assets/notifications/trekking-community.jpg') as ImageSourcePropType,
};

export const notificationFilters: NotificationFilter[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'invitation', label: 'Lời mời' },
  { id: 'ai', label: 'Cập nhật AI' },
  { id: 'community', label: 'Cộng đồng' },
];

export const initialNotifications: NotificationItem[] = [];
