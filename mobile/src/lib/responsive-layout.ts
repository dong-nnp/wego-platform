import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

interface LayoutInsets {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/** Layout units, not physical pixels or device model names. Text keeps native font scaling. */
export function getResponsiveMetrics(
  width: number,
  height: number,
  fontScale = 1,
  insets: LayoutInsets = { top: 0, bottom: 0, left: 0, right: 0 },
) {
  const safeWidth = Math.max(0, width - insets.left - insets.right);
  const gutter = safeWidth < 360 ? 12 : safeWidth < 600 ? 16 : 24;
  const pageWidth = Math.min(safeWidth, 768);
  const modalWidth = Math.min(420, Math.max(0, safeWidth - gutter * 2));
  const modalPadding = safeWidth < 360 ? 16 : 24;
  const modalContentWidth = Math.max(0, modalWidth - modalPadding * 2);
  const textScale = Number.isFinite(fontScale) && fontScale > 0 ? fontScale : 1;

  return {
    pageWidth,
    fontScale: textScale,
    gutter,
    modalWidth,
    modalPadding,
    modalMaxHeight: Math.max(0, height - insets.top - insets.bottom - 24),
    actionMinWidth: Math.min(modalContentWidth, 128 * textScale),
  };
}

export function useResponsiveLayout() {
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return { ...getResponsiveMetrics(width, height, fontScale, insets), insets };
}
