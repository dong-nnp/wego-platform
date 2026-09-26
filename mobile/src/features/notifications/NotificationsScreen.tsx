import { Ionicons } from '@expo/vector-icons';
import { router } from '@/lib/navigation';
import { useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { WegoLogo } from '@/components/WegoLogo';
import { BorderRadius, Colors, FontSize, Shadow, Spacing } from '@/lib/theme';
import { useAuth } from '@/lib/auth-store';
import {
  initialNotifications,
  notificationFilters,
  NotificationCategory,
  NotificationIcon,
  NotificationItem,
} from './data';

const iconNames: Record<NotificationIcon, keyof typeof Ionicons.glyphMap> = {
  sparkles: 'sparkles',
  restaurant: 'restaurant-outline',
  medal: 'medal-outline',
};

const iconColors: Record<NotificationIcon, { background: string; foreground: string }> = {
  sparkles: { background: '#006B5F', foreground: Colors.white },
  restaurant: { background: '#E7F1FF', foreground: Colors.blue500 },
  medal: { background: '#E7F1FF', foreground: Colors.blue500 },
};

export function NotificationsScreen() {
  const { user } = useAuth();
  const [activeFilter, setActiveFilter] = useState<NotificationCategory>('all');
  const [notifications, setNotifications] = useState(initialNotifications);
  const [invitationState, setInvitationState] = useState<'pending' | 'accepted' | 'declined'>('pending');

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

  const markAsRead = (id: string) => {
    setNotifications((current) =>
      current.map((notification) =>
        notification.id === id ? { ...notification, unread: false } : notification,
      ),
    );
  };

  const markAllAsRead = () => {
    setNotifications((current) =>
      current.map((notification) => ({ ...notification, unread: false })),
    );
  };

  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <View style={styles.topBar}>
        <WegoLogo variant="blue" size="md" />
        <View style={styles.topActions}>
          <Pressable accessibilityLabel="Tin nhắn" accessibilityRole="button" onPress={() => router.push('/chat-history' as never)}>
            <Ionicons name="chatbox-outline" size={21} color={Colors.blue600} />
          </Pressable>
          <Ionicons name="notifications-outline" size={21} color={Colors.blue600} />
          {user?.avatarUrl ? (
            <Image source={{ uri: user.avatarUrl }} style={styles.headerAvatar} />
          ) : (
            <View style={[styles.headerAvatar, styles.avatarPlaceholder]}>
              <Text style={styles.avatarLetter}>
                {user?.fullName?.charAt(0) || user?.email?.charAt(0) || 'U'}
              </Text>
            </View>
          )}
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <View style={styles.headingRow}>
          <View style={styles.headingCopy}>
            <Text style={styles.heading}>Thông báo</Text>
            <Text style={styles.subheading}>Bạn có {unreadCount} thông báo mới</Text>
          </View>
          <Pressable accessibilityRole="button" disabled={unreadCount === 0} onPress={markAllAsRead}>
            <Text style={[styles.markAll, unreadCount === 0 && styles.markAllDisabled]}>
              Đánh dấu tất cả là đã đọc
            </Text>
          </Pressable>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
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
                <Text style={[styles.filterText, selected && styles.filterTextActive]}>{filter.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {today.length > 0 && (
          <NotificationSection
            invitationState={invitationState}
            items={today}
            onInvitationChange={setInvitationState}
            onRead={markAsRead}
            title="Hôm nay"
          />
        )}
        {earlier.length > 0 && (
          <NotificationSection
            invitationState={invitationState}
            items={earlier}
            onInvitationChange={setInvitationState}
            onRead={markAsRead}
            title="Trước đó"
          />
        )}
        {visibleNotifications.length === 0 && (
          <View style={styles.emptyContainer}>
            <Ionicons name="notifications-off-outline" size={48} color="#CBD5E1" />
            <Text style={styles.emptyTitle}>Chưa có thông báo nào</Text>
            <Text style={styles.emptySubtitle}>
              Các thông báo về chuyến đi, cập nhật AI và lời mời từ bạn bè sẽ hiển thị tại đây.
            </Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

interface NotificationSectionProps {
  title: string;
  items: NotificationItem[];
  invitationState: 'pending' | 'accepted' | 'declined';
  onRead: (id: string) => void;
  onInvitationChange: (state: 'accepted' | 'declined') => void;
}

function NotificationSection({
  title,
  items,
  invitationState,
  onRead,
  onInvitationChange,
}: NotificationSectionProps) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.notificationList}>
        {items.map((item) => (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            onPress={() => onRead(item.id)}
            style={[styles.card, !item.unread && styles.cardRead]}
          >
            {item.image ? (
              <Image source={item.image} style={styles.itemImage} />
            ) : (
              <NotificationIconView icon={item.icon ?? 'sparkles'} />
            )}

            <View style={styles.cardBody}>
              <View style={styles.cardMeta}>
                {item.eyebrow ? <Text style={styles.eyebrow}>{item.eyebrow}</Text> : <View />}
                <Text style={styles.time}>{item.time}</Text>
              </View>
              <Text style={[styles.cardTitle, item.actions && styles.cardTitleStrong]}>{item.title}</Text>
              {item.description && <Text style={styles.description}>{item.description}</Text>}
              {item.detailChip && (
                <View style={styles.detailChip}>
                  <View style={styles.detailIcon}>
                    <Ionicons name="restaurant-outline" size={14} color={Colors.textPrimary} />
                  </View>
                  <Text style={styles.detailText}>{item.detailChip}</Text>
                </View>
              )}
              {item.actions && invitationState === 'pending' && (
                <View style={styles.invitationActions}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => onInvitationChange('accepted')}
                    style={styles.acceptButton}
                  >
                    <Text style={styles.acceptText}>Chấp nhận</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => onInvitationChange('declined')}
                    style={styles.declineButton}
                  >
                    <Text style={styles.declineText}>Từ chối</Text>
                  </Pressable>
                </View>
              )}
              {item.actions && invitationState !== 'pending' && (
                <Text style={styles.invitationResult}>
                  {invitationState === 'accepted' ? 'Đã chấp nhận lời mời' : 'Đã từ chối lời mời'}
                </Text>
              )}
            </View>
            {item.unread && <View style={styles.unreadDot} />}
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function NotificationIconView({ icon }: { icon: NotificationIcon }) {
  const colors = iconColors[icon];
  return (
    <View style={[styles.notificationIcon, { backgroundColor: colors.background }]}>
      <Ionicons name={iconNames[icon]} size={21} color={colors.foreground} />
    </View>
  );
}

const styles = StyleSheet.create({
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
  headerAvatar: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: Colors.blue500 },
  content: { paddingHorizontal: 20, paddingTop: Spacing.md, paddingBottom: Spacing.xxl, gap: Spacing.lg },
  headingRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: Spacing.md },
  headingCopy: { flexShrink: 0 },
  heading: { fontSize: 24, lineHeight: 32, fontWeight: '800', color: '#191C1E' },
  subheading: { fontSize: FontSize.xs, lineHeight: 16, fontWeight: '600', color: '#414751' },
  markAll: { maxWidth: 150, textAlign: 'right', fontSize: 13, lineHeight: 18, color: '#004881' },
  markAllDisabled: { opacity: 0.4 },
  filterRow: { gap: Spacing.sm, paddingRight: Spacing.lg },
  filterChip: { minHeight: 36, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: '#E6E8EA' },
  filterChipActive: { backgroundColor: Colors.blue500 },
  filterText: { fontSize: 14, color: '#414751' },
  filterTextActive: { color: Colors.white },
  section: { gap: Spacing.md },
  sectionTitle: { fontSize: 18, lineHeight: 24, fontWeight: '600', color: '#414751' },
  notificationList: { gap: Spacing.md },
  card: {
    minHeight: 112,
    padding: Spacing.md,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
    borderRadius: BorderRadius.xl,
    backgroundColor: Colors.white,
    ...Shadow.card,
  },
  cardRead: { opacity: 0.7, backgroundColor: 'rgba(255,255,255,0.65)' },
  itemImage: { width: 48, height: 48, borderRadius: 24 },
  notificationIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  cardBody: { flex: 1, minWidth: 0 },
  cardMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.sm },
  eyebrow: { fontSize: 10, lineHeight: 15, letterSpacing: 1, color: '#005147' },
  time: { fontSize: 10, lineHeight: 15, color: '#414751' },
  cardTitle: { marginTop: 2, fontSize: 14, lineHeight: 20, color: '#191C1E' },
  cardTitleStrong: { fontSize: 15, fontWeight: '700' },
  description: { marginTop: 5, fontSize: 14, lineHeight: 20, color: '#414751' },
  unreadDot: { width: 8, height: 8, marginTop: 8, borderRadius: 4, backgroundColor: Colors.blue500 },
  detailChip: { alignSelf: 'flex-start', marginTop: Spacing.sm, padding: 6, paddingRight: 10, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 10, backgroundColor: '#EEF0F2' },
  detailIcon: { width: 28, height: 28, borderRadius: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.white },
  detailText: { fontSize: 11, color: '#717782' },
  invitationActions: { marginTop: 12, flexDirection: 'row', gap: Spacing.sm },
  acceptButton: { minHeight: 32, paddingHorizontal: Spacing.md, alignItems: 'center', justifyContent: 'center', borderRadius: 16, backgroundColor: '#004881' },
  acceptText: { fontSize: FontSize.xs, color: Colors.white },
  declineButton: { minHeight: 32, paddingHorizontal: Spacing.md, alignItems: 'center', justifyContent: 'center', borderRadius: 16, borderWidth: 1, borderColor: '#C1C7D3' },
  declineText: { fontSize: FontSize.xs, color: '#191C1E' },
  invitationResult: { marginTop: Spacing.sm, fontSize: FontSize.xs, fontWeight: '600', color: '#006B5F' },
  emptyText: { paddingVertical: 64, textAlign: 'center', fontSize: FontSize.sm, color: Colors.textMuted },
  avatarPlaceholder: { backgroundColor: '#0060A9', alignItems: 'center', justifyContent: 'center' },
  avatarLetter: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  emptyContainer: { alignItems: 'center', justifyContent: 'center', paddingVertical: 64, gap: 8 },
  emptyTitle: { fontSize: FontSize.md, fontWeight: '700', color: '#0F172A' },
  emptySubtitle: { fontSize: FontSize.xs + 1, color: '#64748B', textAlign: 'center', paddingHorizontal: Spacing.lg },
});
