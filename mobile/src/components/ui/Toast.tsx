import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/lib/theme';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  type: ToastType;
  title?: string;
  message: string;
  duration?: number;
}

export interface ToastOptions {
  title?: string;
  duration?: number;
}

interface ToastContextValue {
  show: (type: ToastType, message: string, options?: ToastOptions) => void;
  success: (message: string, titleOrOptions?: string | ToastOptions) => void;
  error: (message: string, titleOrOptions?: string | ToastOptions) => void;
  warning: (message: string, titleOrOptions?: string | ToastOptions) => void;
  info: (message: string, titleOrOptions?: string | ToastOptions) => void;
  hide: (id: string) => void;
  hideAll: () => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

// Global reference for imperative calls anywhere in the app
let globalToastHandler: ToastContextValue | null = null;

const DEFAULT_DURATIONS: Record<ToastType, number> = {
  success: 3000,
  info: 3500,
  warning: 4500,
  error: 4500,
};

const THEME_CONFIG: Record<
  ToastType,
  {
    icon: keyof typeof Ionicons.glyphMap;
    iconColor: string;
    bgColor: string;
    borderColor: string;
    titleColor: string;
    defaultTitle: string;
  }
> = {
  success: {
    icon: 'checkmark-circle',
    iconColor: '#10B981',
    bgColor: '#ECFDF5',
    borderColor: '#A7F3D0',
    titleColor: '#065F46',
    defaultTitle: 'Thành công',
  },
  error: {
    icon: 'alert-circle',
    iconColor: '#EF4444',
    bgColor: '#FEF2F2',
    borderColor: '#FECACA',
    titleColor: '#991B1B',
    defaultTitle: 'Đã có lỗi xảy ra',
  },
  warning: {
    icon: 'warning',
    iconColor: '#F59E0B',
    bgColor: '#FFFBEB',
    borderColor: '#FDE68A',
    titleColor: '#92400E',
    defaultTitle: 'Cảnh báo',
  },
  info: {
    icon: 'information-circle',
    iconColor: Colors.blue500,
    bgColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    titleColor: Colors.navy,
    defaultTitle: 'Thông tin',
  },
};

function ToastCard({ item, onDismiss }: { item: ToastItem; onDismiss: (id: string) => void }) {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  const animY = useRef(new Animated.Value(-40)).current;
  const animOpacity = useRef(new Animated.Value(0)).current;
  const config = THEME_CONFIG[item.type] || THEME_CONFIG.info;

  const handleDismiss = useCallback(() => {
    Animated.parallel([
      Animated.timing(animY, {
        toValue: -30,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(animOpacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(() => {
      onDismiss(item.id);
    });
  }, [animOpacity, animY, item.id, onDismiss]);

  useEffect(() => {
    // Slide in & Fade in
    Animated.parallel([
      Animated.spring(animY, {
        toValue: 0,
        useNativeDriver: true,
        damping: 18,
        stiffness: 180,
      }),
      Animated.timing(animOpacity, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }),
    ]).start();

    const duration = item.duration ?? DEFAULT_DURATIONS[item.type];
    const timer = setTimeout(() => {
      handleDismiss();
    }, duration);

    return () => clearTimeout(timer);
  }, [animOpacity, animY, handleDismiss, item.duration, item.type]);

  const title = item.title !== undefined ? item.title : config.defaultTitle;

  return (
    <Animated.View
      style={[
        styles.toastCard,
        {
          backgroundColor: themeColor(config.bgColor, 'background'),
          borderColor: themeColor(config.borderColor, 'border'),
          transform: [{ translateY: animY }],
          opacity: animOpacity,
        },
      ]}
    >
      <View style={styles.iconContainer}>
        <Ionicons name={config.icon} size={22} color={themeColor(config.iconColor)} />
      </View>

      <View style={styles.textContainer}>
        {!!title && (
          <Text
            style={[styles.toastTitle, { color: themeColor(config.titleColor) }]}
            numberOfLines={1}
          >
            {title}
          </Text>
        )}
        <Text style={styles.toastMessage} numberOfLines={3}>
          {item.message}
        </Text>
      </View>

      <Pressable
        onPress={handleDismiss}
        style={styles.closeBtn}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      >
        <Ionicons name="close" size={16} color={themeColor('#64748B')} />
      </Pressable>
    </Animated.View>
  );
}

export function ToastProvider({ children }: { children?: React.ReactNode }) {
  const styles = useAppStyles(baseStyles);

  const insets = useSafeAreaInsets();
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const hide = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const hideAll = useCallback(() => {
    setToasts([]);
  }, []);

  const show = useCallback((type: ToastType, message: string, options?: ToastOptions) => {
    const id = Date.now().toString() + Math.random().toString(36).substring(2, 6);
    const newToast: ToastItem = {
      id,
      type,
      message,
      title: options?.title,
      duration: options?.duration,
    };
    // Keep up to 3 toasts at once
    setToasts((prev) => [newToast, ...prev.slice(0, 2)]);
  }, []);

  const normalizeOptions = (titleOrOptions?: string | ToastOptions): ToastOptions | undefined => {
    if (!titleOrOptions) return undefined;
    if (typeof titleOrOptions === 'string') return { title: titleOrOptions };
    return titleOrOptions;
  };

  const success = useCallback(
    (message: string, titleOrOptions?: string | ToastOptions) => {
      show('success', message, normalizeOptions(titleOrOptions));
    },
    [show],
  );

  const error = useCallback(
    (message: string, titleOrOptions?: string | ToastOptions) => {
      show('error', message, normalizeOptions(titleOrOptions));
    },
    [show],
  );

  const warning = useCallback(
    (message: string, titleOrOptions?: string | ToastOptions) => {
      show('warning', message, normalizeOptions(titleOrOptions));
    },
    [show],
  );

  const info = useCallback(
    (message: string, titleOrOptions?: string | ToastOptions) => {
      show('info', message, normalizeOptions(titleOrOptions));
    },
    [show],
  );

  const contextValue: ToastContextValue = useMemo(
    () => ({
      show,
      success,
      error,
      warning,
      info,
      hide,
      hideAll,
    }),
    [show, success, error, warning, info, hide, hideAll],
  );

  useEffect(() => {
    globalToastHandler = contextValue;
    return () => {
      if (globalToastHandler === contextValue) {
        globalToastHandler = null;
      }
    };
  }, [contextValue]);

  return (
    <ToastContext.Provider value={contextValue}>
      {children}
      <View
        pointerEvents="box-none"
        style={[
          styles.container,
          {
            top: Math.max(insets.top, 12) + 6,
          },
        ]}
      >
        {toasts.map((toast) => (
          <ToastCard key={toast.id} item={toast} onDismiss={hide} />
        ))}
      </View>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) {
    // If used outside provider, return global fallback so it never crashes
    return (
      globalToastHandler || {
        show: () => {},
        success: () => {},
        error: () => {},
        warning: () => {},
        info: () => {},
        hide: () => {},
        hideAll: () => {},
      }
    );
  }
  return context;
}

// Imperative toast instance for direct usage outside React hooks
export const toast = {
  show: (type: ToastType, message: string, options?: ToastOptions) => {
    globalToastHandler?.show(type, message, options);
  },
  success: (message: string, titleOrOptions?: string | ToastOptions) => {
    globalToastHandler?.success(message, titleOrOptions);
  },
  error: (message: string, titleOrOptions?: string | ToastOptions) => {
    globalToastHandler?.error(message, titleOrOptions);
  },
  warning: (message: string, titleOrOptions?: string | ToastOptions) => {
    globalToastHandler?.warning(message, titleOrOptions);
  },
  info: (message: string, titleOrOptions?: string | ToastOptions) => {
    globalToastHandler?.info(message, titleOrOptions);
  },
  hide: (id: string) => {
    globalToastHandler?.hide(id);
  },
  hideAll: () => {
    globalToastHandler?.hideAll();
  },
};

export const showToast = (
  type: ToastType,
  message: string,
  titleOrOptions?: string | ToastOptions,
) => {
  if (type === 'success') toast.success(message, titleOrOptions);
  else if (type === 'error') toast.error(message, titleOrOptions);
  else if (type === 'warning') toast.warning(message, titleOrOptions);
  else toast.info(message, titleOrOptions);
};

const baseStyles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingHorizontal: 16,
    zIndex: 99999,
    elevation: 99999,
  },
  toastCard: {
    width: '100%',
    maxWidth: 440,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 8,
    ...Platform.select({
      ios: {
        shadowColor: '#001B2B',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.12,
        shadowRadius: 10,
      },
      android: {
        elevation: 6,
      },
      web: {
        boxShadow: '0 6px 18px rgba(0, 27, 43, 0.12)',
      },
    }),
  },
  iconContainer: {
    marginRight: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textContainer: {
    flex: 1,
    marginRight: 8,
  },
  toastTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    marginBottom: 2,
    letterSpacing: -0.2,
  },
  toastMessage: {
    fontSize: 12.5,
    color: '#334155',
    lineHeight: 17,
  },
  closeBtn: {
    padding: 4,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
