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
  name: 'Tú Anh',
  fullName: 'Nguyễn Tú Anh',
  email: 'tuanhcute@wego.vn',
  bio: 'Khám phá thế giới.\nChuyên gia lên kế hoạch các chuyến đi AI.',
  editBio: 'Hướng nội và cutie\nChâm ngôn: Đi để trải nghiệm.',
  avatar: require('../../../assets/profile/avatar.png') as ImageSourcePropType,
  editAvatar: require('../../../assets/profile/edit-profile-avatar.png') as ImageSourcePropType,
  settingsAvatar: require('../../../assets/profile/settings-avatar.png') as ImageSourcePropType,
  verifiedBadge: require('../../../assets/profile/verified-badge.png') as ImageSourcePropType,
};

export const stats: ProfileStat[] = [
  { value: '12', label: 'Chuyến đi' },
  { value: '45', label: 'Đánh giá' },
  { value: '1.2k', label: 'Người theo dõi' },
];

export const primaryPlan = {
  title: 'Kế hoạch của tôi',
  subtitle: '3 chuyến đi sắp tới',
  cta: 'Xem tất cả',
  icon: require('../../../assets/profile/map.png') as ImageSourcePropType,
};

export const profileActions: ProfileAction[] = [
  {
    id: 'reviews',
    title: 'Đánh giá',
    subtitle: '45 bài viết',
    icon: require('../../../assets/profile/review.png') as ImageSourcePropType,
    iconBackground: '#7BBAFE',
  },
  {
    id: 'saved',
    title: 'Đã lưu',
    subtitle: '128 địa điểm',
    icon: require('../../../assets/profile/saved.png') as ImageSourcePropType,
    iconBackground: '#006B5F',
  },
];

export const recentActivities: ActivityItem[] = [
  {
    id: 'cloud-cafe',
    title: 'The Cloud Café',
    subtitle: 'Đã đánh giá 5 sao • 2 ngày trước',
    image: require('../../../assets/profile/cloud-cafe.png') as ImageSourcePropType,
  },
  {
    id: 'sapa-retreat',
    title: 'Sapa Eco Retreat',
    subtitle: 'Lên kế hoạch bởi AI • Tuần trước',
    image: require('../../../assets/profile/sapa-retreat.png') as ImageSourcePropType,
  },
];

export const savedCollections: SavedCollection[] = [
  {
    id: 'da-nang',
    title: 'Biển Đà Nẵng',
    count: '12 địa điểm',
    image: require('../../../assets/profile/collection-da-nang.png') as ImageSourcePropType,
  },
  {
    id: 'ha-noi-cafe',
    title: 'Café Hà Nội',
    count: '8 địa điểm',
    image: require('../../../assets/profile/collection-ha-noi-cafe.png') as ImageSourcePropType,
  },
];

export const savedPlaces: SavedPlace[] = [
  {
    id: 'da-lat-tour',
    title: 'Đà Lạt Tour',
    category: 'THIÊN NHIÊN',
    location: 'Đà Lạt, Lâm Đồng',
    image: require('../../../assets/profile/saved-da-lat.png') as ImageSourcePropType,
  },
  {
    id: 'reverie-saigon',
    title: 'The Reverie Saigon',
    category: 'KHÁCH SẠN',
    location: 'Quận 1, TP. HCM',
    image: require('../../../assets/profile/saved-reverie.png') as ImageSourcePropType,
  },
  {
    id: 'workshop-coffee',
    title: 'Workshop Coffee',
    category: 'CAFÉ',
    location: 'Quận 1, TP. HCM',
    image: require('../../../assets/profile/saved-workshop.png') as ImageSourcePropType,
  },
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
