import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import { Ionicons } from '@expo/vector-icons';
import { router } from '@/lib/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { WegoLogo } from '@/components/WegoLogo';
import { UserAvatar } from '@/components/UserAvatar';
import { BorderRadius, Colors, FontSize, Shadow, Spacing } from '@/lib/theme';
import { getFriendlyErrorMessage } from '@/lib/api-client';
import { notificationsApi } from './api/notifications.api';
import { notificationStore } from './notification-store';
import type { NotificationItemResponse } from '@/lib/types/api.types';
import { notificationFilters, NotificationCategory } from './data';
import { NotificationListSkeleton } from '@/components/ui/SkeletonPlaceholder';

interface DisplayNotification {
  id: number;
  section: 'today' | 'earlier';
  category: 'invitation' | 'ai' | 'community';
  title: string;
  description: string;
  time: string;
  unread: boolean;
  avatarUrl?: string | null;
  referenceType?: string | null;
  referenceId?: number | null;
}

function formatRelativeTime(dateString: string): string {
  try {
    const now = Date.now();
    const past = new Date(dateString).getTime();
    if (isNaN(past)) return '';
    const diffSec = Math.floor((now - past) / 1000);

    if (diffSec < 60) return 'Vừa xong';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin} phút trước`;
    const diffHours = Math.floor(diffMin / 60);
    if (diffHours < 24) return `${diffHours} giờ trước`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays === 1) return 'Hôm qua';
    if (diffDays < 7) return `${diffDays} ngày trước`;
    return new Date(dateString).toLocaleDateString('vi-VN');
  } catch {
    return '';
  }
}

function mapToDisplay(item: NotificationItemResponse): DisplayNotification {
  const isToday = new Date(item.createdAt).toDateString() === new Date().toDateString();

  let category: 'invitation' | 'ai' | 'community' = 'ai';
  if (item.type === 'INVITE') {
    category = 'invitation';
  } else if (item.type === 'LIKE' || item.type === 'COMMENT') {
    category = 'community';
  } else {
    category = 'ai';
  }

  return {
    id: item.id,
    section: isToday ? 'today' : 'earlier',
    category,
    title: item.title,
    description: item.content,
    time: formatRelativeTime(item.createdAt),
    unread: !item.isRead,
    avatarUrl: item.sender?.avatarUrl,
    referenceType: item.referenceType,
    referenceId: item.referenceId,
  };
}

export function NotificationsScreen() {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  const [activeFilter, setActiveFilter] = useState<NotificationCategory>('all');
  const [notifications, setNotifications] = useState<DisplayNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const lastRefreshTime = useRef<number>(0);

  const fetchNotifications = useCallback(async () => {
    try {
      setError(null);
      const res = await notificationsApi.getNotifications({ limit: 50 });
      if (res?.data) {
        setNotifications(res.data.map(mapToDisplay));
        const unreadTotal = res.data.filter((n) => !n.isRead).length;
        notificationStore.setUnreadCount(unreadTotal);
      }
    } catch (err: any) {
      setError(getFriendlyErrorMessage(err));
    }
  }, []);

  useEffect(() => {
    let isMounted = true;
    fetchNotifications().finally(() => {
      if (isMounted) setLoading(false);
    });
    return () => {
      isMounted = false;
    };
  }, [fetchNotifications]);

  const onRefresh = useCallback(async () => {
    const now = Date.now();
    if (now - lastRefreshTime.current < 2000) {
      return; // Chống spam vuốt refresh liên tục dưới 2 giây
    }
    lastRefreshTime.current = now;
    setRefreshing(true);
    try {
      await fetchNotifications();
      await notificationStore.refresh(true);
    } finally {
      setRefreshing(false);
    }
  }, [fetchNotifications]);

  const visibleNotifications = useMemo(
    () =>
      notifications.filter(
        (notification) => activeFilter === 'all' || notification.category === activeFilter,
      ),
    [activeFilter, notifications],
  );

  const unreadCount = notifications.filter((notification) => notification.unread).length;
  const today = visibleNotifications.filter((notification) => notification.section === 'today');
  const earlier = visibleNotifications.filter((notification) => notification.section === 'earlier');

  const handleNotificationPress = async (item: DisplayNotification) => {
    if (item.unread) {
      // 1. Optimistic update: Đổi UI ngay lập tức & trừ badge
      setNotifications((current) =>
        current.map((n) => (n.id === item.id ? { ...n, unread: false } : n)),
      );
      notificationStore.decrementUnread(1);

      // 2. Gửi API chạy nền, rollback nếu thất bại
      notificationsApi.markRead(item.id).catch(() => {
        setNotifications((current) =>
          current.map((n) => (n.id === item.id ? { ...n, unread: true } : n)),
        );
        notificationStore.refresh(true).catch(() => null);
      });
    }

    // 3. Điều hướng đúng màn hình nghiệp vụ
    if (item.referenceType === 'TRIP' && item.referenceId) {
      router.push({
        pathname: '/trip-plan-detail',
        params: { id: String(item.referenceId), tripId: String(item.referenceId) },
      } as never);
    } else if (item.referenceType === 'POST' && item.referenceId) {
      router.push({
        pathname: '/community-plan-detail',
        params: { id: String(item.referenceId) },
      } as never);
    } else if (item.referenceType === 'COMMENT' && item.referenceId) {
      router.push('/(main)/community' as never);
    } else if (
      item.title?.toLowerCase().includes('thanh toán') ||
      item.description?.toLowerCase().includes('nạp thành công')
    ) {
      router.push('/(main)/profile' as never);
    }
  };

  const markAllAsRead = async () => {
    if (unreadCount === 0) return;
    const previous = [...notifications];

    // Optimistic update
    setNotifications((current) => current.map((n) => ({ ...n, unread: false })));
    notificationStore.setAllRead();

    try {
      await notificationsApi.markAllRead();
    } catch {
      // Rollback nếu API lỗi
      setNotifications(previous);
      notificationStore.refresh(true).catch(() => null);
    }
  };

  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <View style={styles.topBar}>
        <WegoLogo variant="blue" size="md" />
        <View style={styles.topActions}>
          <Pressable
            accessibilityLabel="Tin nhắn"
            accessibilityRole="button"
            onPress={() => router.push('/chat' as never)}
          >
            <Ionicons name="chatbox-outline" size={21} color={themeColor(Colors.blue600)} />
          </Pressable>
          <Ionicons name="notifications" size={21} color={themeColor(Colors.blue600)} />
          <Pressable
            accessibilityLabel="Hồ sơ cá nhân"
            accessibilityRole="button"
            onPress={() => router.push('/(main)/profile' as never)}
          >
            <UserAvatar size={34} style={styles.headerAvatar} />
          </Pressable>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <View style={styles.headingRow}>
          <View style={styles.headingCopy}>
            <Text style={styles.heading}>Thông báo</Text>
            <Text style={styles.subheading}>
              {unreadCount > 0
                ? `Bạn có ${unreadCount} thông báo mới`
                : 'Bạn đã đọc tất cả thông báo'}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            disabled={unreadCount === 0}
            onPress={markAllAsRead}
          >
            <Text style={[styles.markAll, unreadCount === 0 && styles.markAllDisabled]}>
              Đánh dấu tất cả là đã đọc
            </Text>
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {notificationFilters.map((filter) => {
            const selected = activeFilter === filter.id;
            return (
              <Pressable
                key={filter.id}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => setActiveFilter(filter.id)}
                style={[styles.filterChip, selected && styles.filterChipActive]}
              >
                <Text style={[styles.filterText, selected && styles.filterTextActive]}>
                  {filter.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {loading ? (
          <NotificationListSkeleton count={5} />
        ) : (
          <>
            {today.length > 0 && (
              <NotificationSection
                items={today}
                onPressItem={handleNotificationPress}
                title="Hôm nay"
              />
            )}
            {earlier.length > 0 && (
              <NotificationSection
                items={earlier}
                onPressItem={handleNotificationPress}
                title="Trước đó"
              />
            )}
            {visibleNotifications.length === 0 && (
              <View style={styles.emptyContainer}>
                <Ionicons
                  name="notifications-off-outline"
                  size={48}
                  color={themeColor('#CBD5E1')}
                />
                <Text style={styles.emptyTitle}>Chưa có thông báo nào</Text>
                <Text style={styles.emptySubtitle}>
                  Các thông báo về chuyến đi, cập nhật AI và tương tác từ cộng đồng sẽ hiển thị tại
                  đây.
                </Text>
              </View>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

interface NotificationSectionProps {
  title: string;
  items: DisplayNotification[];
  onPressItem: (item: DisplayNotification) => void;
}

function NotificationSection({ title, items, onPressItem }: NotificationSectionProps) {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.notificationList}>
        {items.map((item) => (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            onPress={() => onPressItem(item)}
            style={[styles.card, !item.unread && styles.cardRead]}
          >
            {item.avatarUrl ? (
              <UserAvatar
                url={item.avatarUrl}
                name={item.title}
                size={40}
                style={styles.itemAvatar}
              />
            ) : (
              <View
                style={[
                  styles.notificationIcon,
                  {
                    backgroundColor: themeColor(
                      item.category === 'invitation'
                        ? '#EFF6FF'
                        : item.category === 'community'
                          ? '#F0FDF4'
                          : '#F5F3FF',
                      'background',
                    ),
                  },
                ]}
              >
                <Ionicons
                  name={
                    item.category === 'invitation'
                      ? 'people-outline'
                      : item.category === 'community'
                        ? 'chatbubble-ellipses-outline'
                        : 'sparkles-outline'
                  }
                  size={20}
                  color={themeColor(
                    item.category === 'invitation'
                      ? '#0058A8'
                      : item.category === 'community'
                        ? '#16A34A'
                        : '#7C3AED',
                  )}
                />
              </View>
            )}

            <View style={styles.cardBody}>
              <View style={styles.cardMeta}>
                <Text style={styles.categoryLabel}>
                  {item.category === 'invitation'
                    ? 'Lời mời'
                    : item.category === 'community'
                      ? 'Cộng đồng'
                      : 'Hệ thống'}
                </Text>
                <Text style={styles.time}>{item.time}</Text>
              </View>
              <Text style={[styles.cardTitle, item.unread && styles.cardTitleStrong]}>
                {item.title}
              </Text>
              {item.description ? <Text style={styles.description}>{item.description}</Text> : null}
            </View>
            {item.unread && <View style={styles.unreadDot} />}
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const baseStyles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F8F9FF' },
  topBar: {
    minHeight: 64,
    paddingHorizontal: Spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(248,249,255,0.96)',
  },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  headerAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: Colors.blue500,
  },
  avatarPlaceholder: { backgroundColor: '#0060A9', alignItems: 'center', justifyContent: 'center' },
  avatarLetter: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  content: {
    paddingHorizontal: 20,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xxl,
    gap: Spacing.lg,
  },
  headingRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  headingCopy: { flexShrink: 0 },
  heading: { fontSize: 24, lineHeight: 32, fontWeight: '800', color: '#191C1E' },
  subheading: { fontSize: FontSize.xs, lineHeight: 16, fontWeight: '600', color: '#414751' },
  markAll: { maxWidth: 150, textAlign: 'right', fontSize: 13, lineHeight: 18, color: '#004881' },
  markAllDisabled: { opacity: 0.4 },
  filterRow: { gap: Spacing.sm, paddingRight: Spacing.lg },
  filterChip: {
    minHeight: 36,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    backgroundColor: '#E6E8EA',
  },
  filterChipActive: { backgroundColor: Colors.blue500 },
  filterText: { fontSize: 14, color: '#414751' },
  filterTextActive: { color: Colors.white },
  loaderWrap: { paddingVertical: Spacing.xxl, alignItems: 'center', gap: Spacing.sm },
  loaderText: { fontSize: FontSize.sm, color: Colors.textMuted },
  section: { gap: Spacing.md },
  sectionTitle: { fontSize: 18, lineHeight: 24, fontWeight: '600', color: '#414751' },
  notificationList: { gap: Spacing.md },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    backgroundColor: '#FFFFFF',
    ...Shadow.card,
  },
  cardRead: {
    opacity: 0.82,
    backgroundColor: '#F8FAFC',
  },
  itemAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  notificationIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: { flex: 1, gap: 4 },
  cardMeta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  categoryLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.blue600,
    textTransform: 'uppercase',
  },
  time: { fontSize: 12, color: '#64748B' },
  cardTitle: { fontSize: 14, fontWeight: '600', color: '#0F172A', lineHeight: 20 },
  cardTitleStrong: { fontWeight: '700', color: '#0F172A' },
  description: { fontSize: 13, color: '#475569', lineHeight: 18 },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.blue600,
    marginTop: 6,
  },
  emptyContainer: { alignItems: 'center', paddingVertical: Spacing.xxl, gap: Spacing.sm },
  emptyTitle: { fontSize: FontSize.base, fontWeight: '700', color: '#64748B' },
  emptySubtitle: {
    fontSize: FontSize.xs,
    color: '#94A3B8',
    textAlign: 'center',
    paddingHorizontal: Spacing.xl,
  },
});
