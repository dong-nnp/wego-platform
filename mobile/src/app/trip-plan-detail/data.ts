import { Ionicons } from '@expo/vector-icons';

export interface PlanAction {
  id: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}

export const PLAN_ACTIONS: PlanAction[] = [
  {
    id: 'ai-edit',
    label: 'Sửa với AI',
    icon: 'sparkles-outline',
  },
  {
    id: 'invite',
    label: 'Mời bạn',
    icon: 'person-add-outline',
  },
  {
    id: 'community-share',
    label: 'Đăng cộng đồng',
    icon: 'earth-outline',
  },
];

export const PLAN_TABS = ['Timeline', 'Chi phí', 'Thảo luận'] as const;

export default function RouteIgnore() {
  return null;
}
