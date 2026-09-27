import { Ionicons } from '@expo/vector-icons';

export const INITIAL_HISTORY = [
  'Phú Quốc 4 ngày 3 đêm',
  'Khách sạn view biển Vũng Tàu',
  'Tour trekking Hà Giang',
];

export const SUGGESTIONS = [
  { label: 'Đà Lạt', trend: true },
  { label: 'Cắm trại', trend: false },
  { label: 'Hải sản', trend: false },
  { label: 'Cà phê view đẹp', trend: false },
  { label: 'Staycation', trend: false },
  { label: 'Phố cổ Hội An', trend: false },
];

export interface SortOption {
  id: 'relevant' | 'near_me' | 'high_rating';
  label: string;
}

export const SORT_OPTIONS: SortOption[] = [
  { id: 'relevant', label: 'Phù hợp nhất' },
  { id: 'near_me', label: 'Gần tôi' },
  { id: 'high_rating', label: 'Đánh giá cao' },
];

export interface CategoryOption {
  id: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}

export const CATEGORIES: CategoryOption[] = [
  { id: 'cafe', label: 'Cafe', icon: 'cafe-outline' },
  { id: 'restaurant', label: 'Nhà hàng', icon: 'restaurant-outline' },
  { id: 'tourist_attraction', label: 'Tham quan', icon: 'compass-outline' },
  { id: 'lodging', label: 'Lưu trú', icon: 'bed-outline' },
  { id: 'shopping_mall', label: 'Mua sắm', icon: 'bag-outline' },
];

export interface RatingOption {
  id: string;
  value: number;
  label: string;
}

export const RATING_OPTIONS: RatingOption[] = [
  { id: '3.5', value: 3.5, label: '3.5+' },
  { id: '4.0', value: 4.0, label: '4.0+' },
  { id: '4.5', value: 4.5, label: '4.5+' },
];

export interface DistanceOption {
  id: string;
  radius: number; // meters
  label: string;
}

export const DISTANCE_OPTIONS: DistanceOption[] = [
  { id: '1000', radius: 1000, label: '< 1km' },
  { id: '3000', radius: 3000, label: '< 3km' },
  { id: '5000', radius: 5000, label: '< 5km' },
  { id: '10000', radius: 10000, label: '< 10km' },
];

export interface MoodTagOption {
  id: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}

export const MOOD_TAGS: MoodTagOption[] = [
  { id: 'chill', label: 'Chill', icon: 'leaf-outline' },
  { id: 'couple', label: 'Cặp đôi', icon: 'heart-outline' },
  { id: 'family', label: 'Gia đình', icon: 'people-outline' },
  { id: 'study', label: 'Học tập / Work', icon: 'book-outline' },
  { id: 'photo', label: 'Sống ảo', icon: 'camera-outline' },
  { id: 'explore', label: 'Khám phá', icon: 'footsteps-outline' },
  { id: 'luxury', label: 'Sang trọng', icon: 'diamond-outline' },
];

export default function RouteIgnore() {
  return null;
}
