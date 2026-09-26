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
    id: 'share',
    label: 'Chia sẻ',
    icon: 'share-social-outline',
  },
];

export const PLAN_TABS = ['Timeline', 'Chi phí', 'Ghi chú'] as const;

export default function RouteIgnore() {
  return null;
}
