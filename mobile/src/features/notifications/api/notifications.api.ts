import { apiFetch } from '@/lib/api-client';
import type {
  NotificationItemResponse,
  NotificationListResponse,
  NotificationType,
} from '@/lib/types/api.types';

export interface ListNotificationsQuery {
  page?: number;
  limit?: number;
  type?: NotificationType;
  isRead?: boolean;
}

export const notificationsApi = {
  /**
   * Lấy số lượng thông báo chưa đọc (tối ưu hóa - không query full danh sách)
   */
  async getUnreadCount(): Promise<{ unreadCount: number }> {
    return apiFetch<{ unreadCount: number }>('/api/v1/notifications/unread-count');
  },

  /**
   * Lấy danh sách thông báo của người dùng
   */
  async getNotifications(params?: ListNotificationsQuery): Promise<NotificationListResponse> {
    const query = new URLSearchParams();
    if (params?.page) query.append('page', String(params.page));
    if (params?.limit) query.append('limit', String(params.limit));
    if (params?.type) query.append('type', params.type);
    if (params?.isRead !== undefined) query.append('isRead', String(params.isRead));

    const qs = query.toString();
    const endpoint = `/api/v1/notifications${qs ? `?${qs}` : ''}`;
    return apiFetch<NotificationListResponse>(endpoint);
  },

  /**
   * Đánh dấu 1 thông báo đã đọc
   */
  async markRead(id: number): Promise<{ id: number; readAt: string }> {
    return apiFetch<{ id: number; readAt: string }>(`/api/v1/notifications/${id}/read`, {
      method: 'PATCH',
    });
  },

  /**
   * Đánh dấu tất cả thông báo đã đọc
   */
  async markAllRead(): Promise<{ success: boolean; count: number }> {
    return apiFetch<{ success: boolean; count: number }>('/api/v1/notifications/read-all', {
      method: 'PATCH',
    });
  },
};
