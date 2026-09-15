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

export const POPULAR_PLACES = [
  {
    id: '1',
    name: 'Đà Lạt',
    searchCount: '1.2k+ lượt tìm kiếm',
    image: 'https://images.unsplash.com/photo-1583258292688-d0213df4a3a8?w=500&auto=format&fit=crop',
    isLarge: true,
  },
  {
    id: '2',
    name: 'Phú Quốc',
    searchCount: '980+ lượt tìm kiếm',
    image: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=500&auto=format&fit=crop',
    isLarge: false,
  },
  {
    id: '3',
    name: 'Hội An',
    searchCount: '850+ lượt tìm kiếm',
    image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=500&auto=format&fit=crop',
    isLarge: false,
  },
];

export interface SortOption {
  id: string;
  label: string;
}

export const SORT_OPTIONS: SortOption[] = [
  { id: 'relevant', label: 'Phù hợp nhất' },
  { id: 'near_me', label: 'Gần tôi' },
  { id: 'high_rating', label: 'Đánh giá cao' },
  { id: 'best_price', label: 'Giá tốt nhất' },
];

export interface TravelNeed {
  id: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}

export const TRAVEL_NEEDS: TravelNeed[] = [
  { id: 'sightseeing', label: 'Tham quan', icon: 'eye-outline' },
  { id: 'accommodation', label: 'Chỗ ở', icon: 'bed-outline' },
  { id: 'dining', label: 'Ăn uống', icon: 'restaurant-outline' },
  { id: 'experience', label: 'Trải nghiệm', icon: 'compass-outline' },
];

export interface TravelStyle {
  id: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}

export const TRAVEL_STYLES: TravelStyle[] = [
  { id: 'family', label: 'Gia đình', icon: 'people-outline' },
  { id: 'couple', label: 'Cặp đôi', icon: 'heart' },
  { id: 'relax', label: 'Thư giãn', icon: 'flower-outline' },
  { id: 'explore', label: 'Khám phá', icon: 'walk-outline' },
  { id: 'luxury', label: 'Sang trọng', icon: 'diamond-outline' },
];

export interface RatingOption {
  id: string;
  stars: number;
  label: string;
}

export const RATING_OPTIONS: RatingOption[] = [
  { id: '3', stars: 3, label: '3+' },
  { id: '4', stars: 4, label: '4+' },
  { id: '5', stars: 5, label: '5' },
];

export default function RouteIgnore() {
  return null;
}
