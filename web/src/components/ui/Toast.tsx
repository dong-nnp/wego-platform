'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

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

let globalToastHandler: ToastContextValue | null = null;

const DEFAULT_DURATIONS: Record<ToastType, number> = {
  success: 3000,
  info: 3500,
  warning: 4500,
  error: 4500,
};

const THEME_STYLES: Record<
  ToastType,
  {
    bg: string;
    border: string;
    titleColor: string;
    iconSvg: React.ReactNode;
    defaultTitle: string;
  }
> = {
  success: {
    bg: 'bg-emerald-50 dark:bg-emerald-950/80',
    border: 'border-emerald-200 dark:border-emerald-800',
    titleColor: 'text-emerald-800 dark:text-emerald-200',
    defaultTitle: 'Thành công',
    iconSvg: (
      <svg
        className="w-5 h-5 text-emerald-500"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
      >
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
      </svg>
    ),
  },
  error: {
    bg: 'bg-rose-50 dark:bg-rose-950/80',
    border: 'border-rose-200 dark:border-rose-800',
    titleColor: 'text-rose-800 dark:text-rose-200',
    defaultTitle: 'Đã có lỗi xảy ra',
    iconSvg: (
      <svg className="w-5 h-5 text-rose-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M6 18L18 6M6 6l12 12"
        />
      </svg>
    ),
  },
  warning: {
    bg: 'bg-amber-50 dark:bg-amber-950/80',
    border: 'border-amber-200 dark:border-amber-800',
    titleColor: 'text-amber-800 dark:text-amber-200',
    defaultTitle: 'Cảnh báo',
    iconSvg: (
      <svg className="w-5 h-5 text-amber-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
        />
      </svg>
    ),
  },
  info: {
    bg: 'bg-sky-50 dark:bg-sky-950/80',
    border: 'border-sky-200 dark:border-sky-800',
    titleColor: 'text-sky-800 dark:text-sky-200',
    defaultTitle: 'Thông tin',
    iconSvg: (
      <svg className="w-5 h-5 text-sky-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
        />
      </svg>
    ),
  },
};

function ToastCard({ item, onDismiss }: { item: ToastItem; onDismiss: (id: string) => void }) {
  useEffect(() => {
    const duration = item.duration ?? DEFAULT_DURATIONS[item.type];
    const timer = setTimeout(() => {
      onDismiss(item.id);
    }, duration);
    return () => clearTimeout(timer);
  }, [item.duration, item.id, item.type, onDismiss]);

  const style = THEME_STYLES[item.type] || THEME_STYLES.info;
  const title = item.title !== undefined ? item.title : style.defaultTitle;

  return (
    <div
      className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-xl border shadow-lg backdrop-blur-sm transition-all duration-300 transform translate-y-0 opacity-100 ${style.bg} ${style.border}`}
    >
      <div className="shrink-0 mt-0.5">{style.iconSvg}</div>
      <div className="flex-1 min-w-0">
        {title && <p className={`text-sm font-semibold ${style.titleColor}`}>{title}</p>}
        <p className="text-xs text-zinc-700 dark:text-zinc-300 mt-0.5 leading-relaxed">
          {item.message}
        </p>
      </div>
      <button
        type="button"
        onClick={() => onDismiss(item.id)}
        className="shrink-0 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 transition-colors p-1"
        aria-label="Đóng"
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M6 18L18 6M6 6l12 12"
          />
        </svg>
      </button>
    </div>
  );
}

export function ToastProvider({ children }: { children?: React.ReactNode }) {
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
    setToasts((prev) => [newToast, ...prev.slice(0, 3)]);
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
      <aside
        aria-label="Notifications"
        className="fixed top-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none"
      >
        {toasts.map((item) => (
          <ToastCard key={item.id} item={item} onDismiss={hide} />
        ))}
      </aside>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) {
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

export const toast = {
  show: (type: ToastType, message: string, options?: ToastOptions) =>
    globalToastHandler?.show(type, message, options),
  success: (message: string, titleOrOptions?: string | ToastOptions) =>
    globalToastHandler?.success(message, titleOrOptions),
  error: (message: string, titleOrOptions?: string | ToastOptions) =>
    globalToastHandler?.error(message, titleOrOptions),
  warning: (message: string, titleOrOptions?: string | ToastOptions) =>
    globalToastHandler?.warning(message, titleOrOptions),
  info: (message: string, titleOrOptions?: string | ToastOptions) =>
    globalToastHandler?.info(message, titleOrOptions),
  hide: (id: string) => globalToastHandler?.hide(id),
  hideAll: () => globalToastHandler?.hideAll(),
};
