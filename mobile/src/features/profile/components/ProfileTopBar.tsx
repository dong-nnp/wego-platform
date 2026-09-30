import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

import { WegoLogo } from '@/components/WegoLogo';
import { UserAvatar } from '@/components/UserAvatar';
import { router } from '@/lib/navigation';
import { Colors, Spacing } from '@/lib/theme';

export function ProfileTopBar() {
  return (
    <View style={styles.topBar}>
      <WegoLogo variant="blue" size="md" />
      <View style={styles.actions}>
        <Pressable
          accessibilityLabel="Tin nhắn"
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => router.push('/chat' as never)}
        >
          <Ionicons name="chatbox-outline" size={20} color={Colors.blue600} />
        </Pressable>
        <Pressable
          accessibilityLabel="Thông báo"
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => router.push('/(main)/notifications' as never)}
        >
          <Ionicons name="notifications-outline" size={20} color={Colors.blue600} />
        </Pressable>
        <Pressable
          accessibilityLabel="Hồ sơ cá nhân"
          accessibilityRole="button"
          onPress={() => router.push('/(main)/profile' as never)}
        >
          <UserAvatar size={34} style={styles.avatar} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: {
    height: 64,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(248,249,255,0.96)',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: Colors.blue500,
  },
  fallbackAvatar: {
    backgroundColor: Colors.blue500,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initialText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
