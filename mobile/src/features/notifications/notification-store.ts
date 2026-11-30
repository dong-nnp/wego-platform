import { useEffect, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { notificationsApi } from './api/notifications.api';

const CACHE_TTL_MS = 60_000; // 60 giây throttle chuẩn theo thiết kế
const POLLING_INTERVAL_MS = 300_000; // 5 phút polling nền khi app đang active (tránh thức Neon database liên tục)

type Listener = (count: number) => void;

class NotificationStore {
  private unreadCount: number = 0;
  private lastFetchedAt: number = 0;
  private fetchPromise: Promise<number> | null = null;
  private listeners: Set<Listener> = new Set();
  private appState: AppStateStatus = AppState.currentState;
  private currentUserId: number | null = null;
  private sessionEpoch: number = 0;
  private pollingTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.setupAppStateListener();
  }

  private setupAppStateListener() {
    AppState.addEventListener('change', (nextState: AppStateStatus) => {
      const wasBackground = this.appState.match(/inactive|background/);
      this.appState = nextState;

      if (wasBackground && nextState === 'active') {
        // App quay lại foreground -> Chỉ refresh nếu cache đã quá 60s và có user đăng nhập
        if (this.currentUserId !== null) {
          if (Date.now() - this.lastFetchedAt >= CACHE_TTL_MS) {
            this.refresh(false).catch(() => null);
          }
          this.startPolling();
        }
      } else if (nextState.match(/inactive|background/)) {
        this.stopPolling();
      }
    });
  }

  /**
   * Đồng bộ phiên đăng nhập của người dùng.
   * Nếu user đổi (A -> B hoặc A -> logout), reset toàn bộ store, hủy các response đang bay (in-flight).
   */
  handleUserChange(userId: number | null) {
    if (this.currentUserId === userId) return;

    this.currentUserId = userId;
    this.sessionEpoch += 1; // Invalidate any in-flight request
    this.unreadCount = 0;
    this.lastFetchedAt = 0;
    this.fetchPromise = null;
    this.notify();

    if (userId !== null) {
      if (this.appState === 'active') {
        this.startPolling();
        this.refresh(true).catch(() => null);
      }
    } else {
      this.stopPolling();
    }
  }

  /**
   * Reset store hoàn toàn (được gọi khi logout hoặc token hết hạn)
   */
  reset() {
    this.handleUserChange(null);
  }

  private startPolling() {
    this.stopPolling();
    if (this.currentUserId === null || this.appState !== 'active') return;

    this.pollingTimer = setInterval(() => {
      if (this.appState === 'active' && this.currentUserId !== null) {
        this.refresh(false).catch(() => null);
      }
    }, POLLING_INTERVAL_MS);
  }

  private stopPolling() {
    if (this.pollingTimer) {
      clearInterval(this.pollingTimer);
      this.pollingTimer = null;
    }
  }

  /**
   * Đăng ký nhận thông báo thay đổi số lượng badge
   */
  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.unreadCount);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Lấy số lượng unread hiện tại trong bộ nhớ (synchronous snapshot)
   */
  getUnreadCount(): number {
    return this.unreadCount;
  }

  private notify() {
    for (const listener of this.listeners) {
      try {
        listener(this.unreadCount);
      } catch {
        // silent
      }
    }
  }

  /**
   * Cập nhật số unread trực tiếp
   */
  setUnreadCount(count: number) {
    const safeCount = Math.max(0, count);
    if (this.unreadCount !== safeCount) {
      this.unreadCount = safeCount;
      this.notify();
    }
  }

  /**
   * Trừ bớt số unread (Optimistic UI khi click xem thông báo)
   */
  decrementUnread(by: number = 1) {
    this.setUnreadCount(this.unreadCount - by);
  }

  /**
   * Đặt toàn bộ thông báo về đã đọc (Optimistic UI khi mark-all-read)
   */
  setAllRead() {
    this.setUnreadCount(0);
  }

  /**
   * Gọi API lấy số lượng chưa đọc.
   * - Session Epoch guard: Nếu user logout / đổi tài khoản trong khi API đang gọi, kết quả cũ bị hủy bỏ hoàn toàn.
   * - Throttle 60s: Không gọi lại nếu dữ liệu còn mới (trừ khi force = true).
   * - Deduplication: Nếu có 1 request đang chạy thì gộp chung promise, không bắn 2 request đồng thời.
   * - AppState check: Không gọi nếu app đang ở chế độ nền (background) hoặc chưa đăng nhập.
   */
  refresh(force: boolean = false): Promise<number> {
    if (this.currentUserId === null) {
      return Promise.resolve(0);
    }

    if (this.fetchPromise) {
      return this.fetchPromise;
    }

    if (this.appState !== 'active' && !force) {
      return Promise.resolve(this.unreadCount);
    }

    const now = Date.now();
    if (!force && now - this.lastFetchedAt < CACHE_TTL_MS) {
      return Promise.resolve(this.unreadCount);
    }

    const requestEpoch = this.sessionEpoch;

    const requestPromise = (async () => {
      try {
        const res = await notificationsApi.getUnreadCount();
        // Kiểm tra xem session có bị đổi trong lúc fetch đang diễn ra không
        if (this.sessionEpoch !== requestEpoch || this.currentUserId === null) {
          return this.unreadCount;
        }

        this.lastFetchedAt = Date.now();
        const count = typeof res?.unreadCount === 'number' ? res.unreadCount : 0;
        this.setUnreadCount(count);
        return count;
      } catch {
        return this.unreadCount;
      }
    })();

    this.fetchPromise = requestPromise;

    requestPromise.finally(() => {
      // Chỉ reset khi Promise đang hoàn tất chính là Promise mà store đang theo dõi
      if (this.fetchPromise === requestPromise) {
        this.fetchPromise = null;
      }
    });

    return requestPromise;
  }
}

export const notificationStore = new NotificationStore();

/**
 * Hook dùng chung cho các component (NotificationBell, Drawer, TabBar...)
 * Đảm bảo 100% các instance chia sẻ chung một state và một cache throttle 60s.
 */
export function useNotificationUnreadCount(userId?: number | null): number {
  const [count, setCount] = useState<number>(() => notificationStore.getUnreadCount());

  useEffect(() => {
    if (userId !== undefined) {
      notificationStore.handleUserChange(userId);
    }

    const unsubscribe = notificationStore.subscribe((newCount) => {
      setCount(newCount);
    });

    return unsubscribe;
  }, [userId]);

  return count;
}
