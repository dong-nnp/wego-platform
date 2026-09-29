import type { ImageSourcePropType } from 'react-native';

export interface ProfileStat {
  label: string;
  value: string;
}

export interface ProfileAction {
  id: 'reviews' | 'saved';
  title: string;
  subtitle: string;
  icon: ImageSourcePropType;
  iconBackground: string;
}

export interface ActivityItem {
  id: string;
  title: string;
  subtitle: string;
  image: ImageSourcePropType;
}

export interface SavedCollection {
  id: string;
  title: string;
  count: string;
  image: ImageSourcePropType;
}

export interface SavedPlace {
  id: string;
  title: string;
  category: string;
  location: string;
  image: ImageSourcePropType;
}

export interface SettingsItem {
  id: string;
  label: string;
  icon: ImageSourcePropType;
  iconBackground: string;
  value?: string;
  variant?: 'default' | 'danger';
  hasSwitch?: boolean;
}

export interface SettingsGroup {
  title: string;
  items: SettingsItem[];
}

export const profile = {
  verifiedBadge: require('../../../assets/profile/verified-badge.png') as ImageSourcePropType,
};

export const primaryPlan = {
  title: 'Kế hoạch của tôi',
  subtitle: 'Lên kế hoạch các chuyến đi AI',
  cta: 'Xem tất cả',
  icon: require('../../../assets/profile/map.png') as ImageSourcePropType,
};

export const profileActions: ProfileAction[] = [
  {
    id: 'reviews',
    title: 'Đánh giá',
    subtitle: '0 bài viết',
    icon: require('../../../assets/profile/review.png') as ImageSourcePropType,
    iconBackground: '#7BBAFE',
  },
  {
    id: 'saved',
    title: 'Đã lưu',
    subtitle: '0 địa điểm',
    icon: require('../../../assets/profile/saved.png') as ImageSourcePropType,
    iconBackground: '#006B5F',
  },
];

export const recentActivities: ActivityItem[] = [];

export const savedCollections: SavedCollection[] = [];
export const savedPlaces: SavedPlace[] = [];

export const ALL_INTEREST_OPTIONS = [
  'Nhiếp ảnh',
  'Ẩm thực',
  'Leo núi',
  'Biển đảo',
  'Chữa lành',
  'Cà phê',
  'Văn hóa',
  'Lịch sử',
  'Nghỉ dưỡng',
  'Khám phá',
];

export const interests = ['Nhiếp ảnh', 'Ẩm thực', 'Leo núi'];

export const travelStyles = [
  { id: 'backpacking', title: 'Phượt', subtitle: 'Bụi bặm, tự do', icon: 'walk-outline' },
  { id: 'resort', title: 'Nghỉ dưỡng', subtitle: 'Sang trọng, thư giãn', icon: 'bed-outline' },
] as const;

export const favoriteDestination = {
  title: 'Hà Giang',
  subtitle: 'Đã ghé thăm 3 lần',
  image: require('../../../assets/profile/favorite-ha-giang.png') as ImageSourcePropType,
};

export const settingsGroups: SettingsGroup[] = [
  {
    title: 'TÀI KHOẢN',
    items: [
      {
        id: 'edit-profile',
        label: 'Chỉnh sửa hồ sơ',
        icon: require('../../../assets/profile/settings-account.png') as ImageSourcePropType,
        iconBackground: '#D3E4FF',
      },
      {
        id: 'buy-package',
        label: 'Mua gói chuyến đi',
        icon: require('../../../assets/profile/nav-trips.png') as ImageSourcePropType,
        iconBackground: '#E8F1FC',
      },
      {
        id: 'privacy',
        label: 'Quyền riêng tư',
        icon: require('../../../assets/profile/settings-lock.png') as ImageSourcePropType,
        iconBackground: '#D3E4FF',
      },
    ],
  },
  {
    title: 'ỨNG DỤNG',
    items: [
      {
        id: 'language',
        label: 'Ngôn ngữ',
        value: 'Tiếng Việt',
        icon: require('../../../assets/profile/settings-language.png') as ImageSourcePropType,
        iconBackground: '#DCE9FF',
      },
      {
        id: 'dark-mode',
        label: 'Chế độ tối',
        icon: require('../../../assets/profile/settings-moon.png') as ImageSourcePropType,
        iconBackground: '#DCE9FF',
        hasSwitch: true,
      },
    ],
  },
  {
    title: 'THÔNG BÁO',
    items: [
      {
        id: 'notifications',
        label: 'Quản lý thông báo',
        icon: require('../../../assets/profile/settings-notification.png') as ImageSourcePropType,
        iconBackground: '#B5FFF0',
      },
    ],
  },
  {
    title: 'KHÁC',
    items: [
      {
        id: 'support',
        label: 'Trợ giúp & Hỗ trợ',
        icon: require('../../../assets/profile/settings-help.png') as ImageSourcePropType,
        iconBackground: '#DCE9FF',
      },
      {
        id: 'logout',
        label: 'Đăng xuất',
        icon: require('../../../assets/profile/settings-logout.png') as ImageSourcePropType,
        iconBackground: '#FEE2E2',
        variant: 'danger',
      },
    ],
  },
];
