import { Ionicons } from '@expo/vector-icons';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { WegoLogo } from '@/components/WegoLogo';
import { router } from '@/lib/navigation';
import { Colors, Spacing } from '@/lib/theme';
import { useAuth } from '@/lib/auth-store';

export function ProfileTopBar() {
  const { user } = useAuth();
  const avatarUrl = user?.avatarUrl;
  const initial = (user?.fullName || user?.email || 'U').charAt(0).toUpperCase();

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
          {avatarUrl ? (
            <Image source={{ uri: avatarUrl }} style={styles.avatar} />
          ) : (
            <View style={[styles.avatar, styles.fallbackAvatar]}>
              <Text style={styles.initialText}>{initial}</Text>
            </View>
          )}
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
