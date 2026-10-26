import { Ionicons } from '@expo/vector-icons';

export interface TravelNeed {
  id: string;
  label: string;
  sublabel?: string;
  icon: keyof typeof Ionicons.glyphMap;
}

export const TRAVEL_NEEDS: TravelNeed[] = [
  {
    id: 'sightseeing',
    label: 'Tham quan',
    sublabel: 'Danh thắng, điểm nổi bật',
    icon: 'eye-outline',
  },
  {
    id: 'dining',
    label: 'Ẩm thực',
    sublabel: 'Đặc sản, quán địa phương',
    icon: 'restaurant-outline',
  },
  {
    id: 'photography',
    label: 'Chụp ảnh',
    sublabel: 'View đẹp, điểm check-in',
    icon: 'camera-outline',
  },
  {
    id: 'relaxation',
    label: 'Thư giãn',
    sublabel: 'Cafe yên tĩnh, ngắm cảnh',
    icon: 'cafe-outline',
  },
  {
    id: 'experience',
    label: 'Trải nghiệm',
    sublabel: 'Vui chơi, workshop, khám phá',
    icon: 'sparkles-outline',
  },
  {
    id: 'culture',
    label: 'Văn hóa',
    sublabel: 'Bảo tàng, di tích, làng nghề',
    icon: 'business-outline',
  },
];

export interface TravelCompanion {
  id: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}

export const TRAVEL_COMPANIONS: TravelCompanion[] = [
  { id: 'SOLO', label: 'Một mình', icon: 'person-outline' },
  { id: 'COUPLE', label: 'Cặp đôi', icon: 'heart' },
  { id: 'FRIENDS', label: 'Bạn bè', icon: 'happy-outline' },
  { id: 'FAMILY_WITH_KIDS', label: 'GĐ có trẻ nhỏ', icon: 'people-outline' },
  { id: 'FAMILY_WITH_ELDERLY', label: 'GĐ có người cao tuổi', icon: 'walk-outline' },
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
  { id: 'BUS', label: 'Xe khách / Limousine', icon: 'bus-outline' },
  { id: 'TRAIN', label: 'Tàu hỏa', icon: 'train-outline' },
];

// Giữ lại alias để tương thích ngược nếu cần
export type TravelStyle = TravelCompanion;
export const TRAVEL_STYLES = TRAVEL_COMPANIONS;

export default function RouteIgnore() {
  return null;
}
