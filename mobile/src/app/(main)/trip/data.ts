import { Ionicons } from '@expo/vector-icons';

export interface SelectedPlace {
  id: string;
  name: string;
  image: string;
}

export const INITIAL_SELECTED_PLACES: SelectedPlace[] = [
  {
    id: '1',
    name: 'Đà Lạt',
    image: 'https://images.unsplash.com/photo-1583258292688-d0213df4a3a8?w=500&auto=format&fit=crop',
  },
  {
    id: '2',
    name: 'Ninh Thuận',
    image: 'https://images.unsplash.com/photo-1596401057633-54a8fe8ef647?w=500&auto=format&fit=crop',
  },
  {
    id: '3',
    name: 'Vũng Tàu',
    image: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=500&auto=format&fit=crop',
  },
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

export default function RouteIgnore() {
  return null;
}
