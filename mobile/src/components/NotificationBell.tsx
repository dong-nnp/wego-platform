import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from '@/lib/navigation';
import { useAuth } from '@/lib/auth-store';
import { notificationsApi } from '@/features/notifications/api/notifications.api';

interface NotificationBellProps {
  size?: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
}

export function NotificationBell({ size = 18, color = '#1E293B', style }: NotificationBellProps) {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  const { user } = useAuth();
  const [unreadCount, setUnreadCount] = useState<number>(0);

  const fetchUnread = useCallback(async () => {
    if (!user) {
      setUnreadCount(0);
      return;
    }
    try {
      const res = await notificationsApi.getNotifications({ limit: 1 });
      setUnreadCount(res?.unreadCount || 0);
    } catch {
      // silently ignore
    }
  }, [user]);

  useEffect(() => {
    fetchUnread();
  }, [fetchUnread]);

  const handlePress = () => {
    router.push('/(main)/notifications' as never);
  };

  return (
    <Pressable
      accessibilityLabel="Thông báo"
      accessibilityRole="button"
      onPress={handlePress}
      style={[styles.container, style]}
    >
      <Ionicons name="notifications-outline" size={size} color={themeColor(color)} />
      {unreadCount > 0 && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{unreadCount > 99 ? '99+' : unreadCount}</Text>
        </View>
      )}
    </Pressable>
  );
}

const baseStyles = StyleSheet.create({
  container: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: 2,
    right: 2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
    lineHeight: 11,
  },
});
