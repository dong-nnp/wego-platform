import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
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
import { DarkColors, resolveThemeColor, type ColorRole, type ThemeMode } from './theme-colors';

const THEME_KEY = '@wego/theme_mode';
interface AppThemeContextValue {
  mode: ThemeMode;
  colors: typeof Colors;
  setMode: (mode: ThemeMode) => Promise<void>;
}
const AppThemeContext = createContext<AppThemeContextValue | null>(null);

export function AppThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setThemeMode] = useState<ThemeMode>('light');
  const [ready, setReady] = useState(false);
  const writeQueue = useRef(Promise.resolve());
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(THEME_KEY)
      .then((saved) => {
        if (active && (saved === 'light' || saved === 'dark')) setThemeMode(saved);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const colors = mode === 'dark' ? DarkColors : Colors;
  useEffect(() => {
    if (Platform.OS !== 'web') Appearance.setColorScheme(mode);
    void SystemUI.setBackgroundColorAsync(colors.background).catch(() => {});
  }, [mode, colors.background]);

  const setMode = useCallback((next: ThemeMode) => {
    setThemeMode(next);
    const pending = writeQueue.current.then(() => AsyncStorage.setItem(THEME_KEY, next));
    writeQueue.current = pending.catch(() => {});
    return pending;
  }, []);
  const value = useMemo(() => ({ mode, colors, setMode }), [mode, colors, setMode]);
  return (
    <AppThemeContext.Provider value={value}>{ready ? children : null}</AppThemeContext.Provider>
  );
}

export function useAppTheme() {
  const value = useContext(AppThemeContext);
  if (!value) throw new Error('useAppTheme must be used within AppThemeProvider');
  return value;
}

export function useThemeColor() {
  const { mode } = useAppTheme();
  return useCallback(
    (value: string, role: ColorRole = 'foreground') => resolveThemeColor(value, role, mode),
    [mode],
  );
}

type AppStyle = ViewStyle | TextStyle | ImageStyle;
const darkStylesCache = new WeakMap<object, object>();

/** Resolve static design styles without mutating shared StyleSheet objects. */
export function useAppStyles<T extends Record<string, AppStyle>>(baseStyles: T): T {
  const { mode } = useAppTheme();
  return useMemo(() => {
    if (mode === 'light') return baseStyles;
    const cached = darkStylesCache.get(baseStyles);
    if (cached) return cached as T;
    const entries = Object.entries(baseStyles).map(([name, style]) => {
      const resolved = Object.fromEntries(
        Object.entries(style).map(([key, value]) => {
          if (
            typeof value !== 'string' ||
            !key.toLowerCase().includes('color') ||
            key === 'shadowColor'
          ) {
            return [key, value];
          }
          const role: ColorRole =
            key === 'backgroundColor'
              ? 'background'
              : key.includes('border')
                ? 'border'
                : 'foreground';
          return [key, resolveThemeColor(value, role, mode)];
        }),
      );
      return [name, resolved];
    });
    const resolved = Object.fromEntries(entries) as T;
    darkStylesCache.set(baseStyles, resolved);
    return resolved;
  }, [baseStyles, mode]);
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
