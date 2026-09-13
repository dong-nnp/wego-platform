import { Ionicons } from '@expo/vector-icons';

export interface AiStep {
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
}

export const AI_LOADING_STEPS: AiStep[] = [
  {
    title: 'Phân tích thông tin chuyến đi',
    subtitle: 'Đang đọc nhu cầu, phong cách và ngân sách của bạn...',
    icon: 'sparkles-outline',
  },
  {
    title: 'Tìm kiếm địa điểm tối ưu',
    subtitle: 'Khám phá các điểm tham quan & ẩm thực đặc sắc...',
    icon: 'map-outline',
  },
  {
    title: 'Tối ưu hóa cung đường di chuyển',
    subtitle: 'Tính toán thời gian và phương tiện di chuyển thông minh...',
    icon: 'navigate-outline',
  },
  {
    title: 'Hoàn thiện lịch trình thông minh',
    subtitle: 'Cân đối ngân sách và tạo các gợi ý AI độc quyền...',
    icon: 'checkmark-circle-outline',
  },
];

export default function RouteIgnore() {
  return null;
}
