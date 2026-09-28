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

export interface TravelCompanion {
  id: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}

export const TRAVEL_COMPANIONS: TravelCompanion[] = [
  { id: 'SOLO', label: 'Một mình', icon: 'person-outline' },
  { id: 'COUPLE', label: 'Cặp đôi', icon: 'heart' },
  { id: 'FAMILY', label: 'Gia đình', icon: 'people-outline' },
  { id: 'FRIENDS', label: 'Bạn bè', icon: 'happy-outline' },
];

export interface TransportationOption {
  id: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}

export const TRANSPORTATION_OPTIONS: TransportationOption[] = [
  { id: 'PLANE', label: 'Máy bay', icon: 'airplane-outline' },
  { id: 'CAR', label: 'Ô tô', icon: 'car-outline' },
  { id: 'MOTORBIKE', label: 'Xe máy', icon: 'bicycle-outline' },
  { id: 'TRAIN', label: 'Tàu hỏa', icon: 'train-outline' },
];

// Giữ lại alias để tương thích ngược nếu cần
export type TravelStyle = TravelCompanion;
export const TRAVEL_STYLES = TRAVEL_COMPANIONS;

export default function RouteIgnore() {
  return null;
}
