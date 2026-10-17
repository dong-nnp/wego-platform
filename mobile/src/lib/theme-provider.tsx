import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useMemo, type ReactNode } from 'react';
import {
  Appearance,
  Platform,
  useWindowDimensions,
  type ImageStyle,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import * as SystemUI from 'expo-system-ui';
import { Colors } from './theme';

type ColorRole = 'foreground' | 'background' | 'border';
type AppStyle = ViewStyle | TextStyle | ImageStyle;

export function AppThemeProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    if (Platform.OS !== 'web') Appearance.setColorScheme('light');
    void SystemUI.setBackgroundColorAsync(Colors.background).catch(() => {});
    // Discard the old dark-mode preference; startup no longer waits for storage.
    void AsyncStorage.removeItem('@wego/theme_mode').catch(() => {});
  }, []);
  return children;
}

const originalColor = (value: string) => value;

/** Keep existing screen helpers while rendering the original light palette. */
export function useThemeColor(): (value: string, role?: ColorRole) => string {
  return originalColor;
}

export function useAppStyles<T extends Record<string, AppStyle>>(baseStyles: T): T {
  return baseStyles;
}

/** Compact layouts also apply when accessibility text consumes more width. */
export function useResponsiveStyles<T extends Record<string, AppStyle>>(
  baseStyles: T,
  compactStyles: Partial<Record<keyof T, AppStyle>>,
): T {
  const styles = useAppStyles(baseStyles);
  const { width, fontScale } = useWindowDimensions();
  const compact = width < 380 || fontScale > 1.15;
  return useMemo(() => {
    if (!compact) return styles;
    return Object.fromEntries(
      Object.entries(styles).map(([name, style]) => [name, { ...style, ...compactStyles[name] }]),
    ) as T;
  }, [styles, compact, compactStyles]);
}
