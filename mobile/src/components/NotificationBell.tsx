import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from '@/lib/navigation';
import { useAuth } from '@/lib/auth-store';
import { useNotificationUnreadCount } from '@/features/notifications/notification-store';

interface NotificationBellProps {
  size?: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
}

export function NotificationBell({ size = 18, color = '#1E293B', style }: NotificationBellProps) {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();
  const { user } = useAuth();
  const storeUnreadCount = useNotificationUnreadCount(user?.id ?? null);

  const unreadCount = user ? storeUnreadCount : 0;

  const handlePress = () => {
    router.push('/(main)/notifications' as never);
  };

  return (
    <Pressable
      accessibilityLabel={unreadCount > 0 ? 'Thông báo, có thông báo chưa đọc' : 'Thông báo'}
      accessibilityRole="button"
      onPress={handlePress}
      style={[styles.container, style]}
    >
      <View style={styles.iconWrap}>
        <Ionicons name="notifications-outline" size={size} color={themeColor(color)} />
        {unreadCount > 0 && <View style={styles.badge} />}
      </View>
    </Pressable>
  );
}

const baseStyles = StyleSheet.create({
  container: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrap: {
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    top: -1,
    right: -2,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#EF4444',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
});
