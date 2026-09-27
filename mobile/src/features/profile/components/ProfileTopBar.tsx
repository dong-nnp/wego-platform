import { Ionicons } from '@expo/vector-icons';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { WegoLogo } from '@/components/WegoLogo';
import { router } from '@/lib/navigation';
import { Colors, Spacing } from '@/lib/theme';
import { profile } from '../data';

export function ProfileTopBar() {
  return (
    <View style={styles.topBar}>
      <WegoLogo variant="blue" size="md" />
      <View style={styles.actions}>
        <Pressable
          accessibilityLabel="Tin nhắn"
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => router.push('/chat-history' as never)}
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
          accessibilityLabel="Cài đặt cá nhân"
          accessibilityRole="button"
          onPress={() => router.push('/(main)/profile/settings' as never)}
        >
          <Image source={profile.settingsAvatar} style={styles.avatar} />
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
});
