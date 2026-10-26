import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import { Ionicons } from '@expo/vector-icons';
import { router } from '@/lib/navigation';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { WegoLogo } from '@/components/WegoLogo';
import { UserAvatar } from '@/components/UserAvatar';
import { NotificationBell } from '@/components/NotificationBell';
import { Spacing } from '@/lib/theme';

interface MainTopBarProps {
  style?: StyleProp<ViewStyle>;
  showAvatar?: boolean;
  showSettings?: boolean;
}

export function MainTopBar({ style, showAvatar = true, showSettings = false }: MainTopBarProps) {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  const buttonStyle = [
    styles.iconBtn,
    {
      backgroundColor: themeColor('#FFFFFF', 'background'),
      borderColor: themeColor('#E2E8F0', 'border'),
    },
  ];

  return (
    <View style={[styles.header, style]}>
      <Pressable onPress={() => router.push('/(main)/home' as never)} hitSlop={6}>
        <WegoLogo variant="blue" size="md" />
      </Pressable>

      <View style={styles.headerRight}>
        <Pressable
          accessibilityLabel="Trò chuyện AI"
          accessibilityRole="button"
          onPress={() => router.push('/chat')}
          style={buttonStyle}
          hitSlop={6}
        >
          <Ionicons name="chatbox-outline" size={18} color={themeColor('#1E293B')} />
        </Pressable>

        <NotificationBell size={18} color="#1E293B" style={buttonStyle} />

        {showSettings ? (
          <Pressable
            accessibilityLabel="Cài đặt tài khoản"
            accessibilityRole="button"
            onPress={() => router.push('/(main)/profile/settings' as never)}
            style={buttonStyle}
            hitSlop={6}
          >
            <Ionicons name="settings-outline" size={18} color={themeColor('#1E293B')} />
          </Pressable>
        ) : (
          showAvatar && (
            <Pressable
              accessibilityLabel="Hồ sơ cá nhân"
              accessibilityRole="button"
              onPress={() => router.push('/(main)/profile' as never)}
              hitSlop={6}
            >
              <UserAvatar size={34} style={styles.avatar} />
            </Pressable>
          )
        )}
      </View>
    </View>
  );
}

const baseStyles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.xs + 2,
    backgroundColor: 'transparent',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs + 2,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#0058A8',
  },
});
