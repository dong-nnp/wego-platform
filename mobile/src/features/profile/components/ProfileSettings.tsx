import { Ionicons } from '@expo/vector-icons';
import { router } from '@/lib/navigation';
import { useState } from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { BorderRadius, Colors, FontSize, Shadow, Spacing } from '@/lib/theme';
import { getRefreshToken } from '@/lib/storage';
import { useAuth } from '@/lib/auth-store';
import { authApi } from '@/features/auth/api/auth.api';
import { profile, settingsGroups } from '../data';

export function ProfileSettings() {
  const { user, logout } = useAuth();
  const [darkMode, setDarkMode] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const handleItemPress = async (id: string) => {
    if (id === 'edit-profile') {
      router.push('/(main)/profile/edit' as never);
      return;
    }
    if (id === 'buy-package') {
      router.push('/pricing' as never);
      return;
    }
    if (id === 'notifications') {
      router.push('/(main)/notifications' as never);
      return;
    }
    if (id === 'logout') {
      Alert.alert('Đăng xuất', 'Bạn có chắc chắn muốn đăng xuất?', [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Đăng xuất',
          style: 'destructive',
          onPress: async () => {
            setLoggingOut(true);
            try {
              const refreshToken = await getRefreshToken();
              if (refreshToken) {
                await authApi.logout(refreshToken).catch(() => null);
              }
            } finally {
              await logout();
              setLoggingOut(false);
              router.replace('/(auth)/login' as never);
            }
          },
        },
      ]);
    }
  };

  return (
    <ScrollView
      style={styles.scrollView}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.content}
    >
      <View style={styles.hero}>
        <View style={styles.avatarWrap}>
          {user?.avatarUrl ? (
            <Image source={{ uri: user.avatarUrl }} style={styles.avatar} />
          ) : (
            <View style={[styles.avatar, styles.fallbackAvatar]}>
              <Text style={styles.fallbackInitial}>
                {(user?.fullName || user?.email || 'U').charAt(0).toUpperCase()}
              </Text>
            </View>
          )}
          <Pressable
            accessibilityLabel="Chỉnh sửa hồ sơ"
            accessibilityRole="button"
            onPress={() => router.push('/(main)/profile/edit' as never)}
            style={styles.editButton}
          >
            <Ionicons name="pencil" size={14} color={Colors.white} />
          </Pressable>
        </View>
        <Text style={styles.name}>{user?.fullName || 'Người dùng'}</Text>
        <Text style={styles.email}>{user?.email || ''}</Text>
      </View>

      {settingsGroups.map((group) => (
        <View key={group.title} style={styles.group}>
          <Text style={styles.groupTitle}>{group.title}</Text>
          <View style={styles.card}>
            {group.items.map((item, index) => (
              <View key={item.id}>
                <Pressable
                  accessibilityRole="button"
                  disabled={item.hasSwitch || (item.id === 'logout' && loggingOut)}
                  onPress={() => void handleItemPress(item.id)}
                  style={styles.row}
                >
                  <View style={styles.rowLeft}>
                    <View style={[styles.iconWrap, { backgroundColor: item.iconBackground }]}>
                      <Image source={item.icon} style={styles.icon} resizeMode="contain" />
                    </View>
                    <Text style={[styles.label, item.variant === 'danger' && styles.dangerLabel]}>
                      {item.id === 'logout' && loggingOut ? 'Đang đăng xuất...' : item.label}
                    </Text>
                  </View>
                  {item.hasSwitch ? (
                    <Switch
                      accessibilityLabel="Chế độ tối"
                      onValueChange={setDarkMode}
                      trackColor={{ false: '#C1C7D3', true: Colors.blue400 }}
                      thumbColor={Colors.white}
                      value={darkMode}
                    />
                  ) : (
                    <View style={styles.rowRight}>
                      {item.value && <Text style={styles.value}>{item.value}</Text>}
                      {item.variant !== 'danger' && (
                        <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
                      )}
                    </View>
                  )}
                </Pressable>
                {index < group.items.length - 1 && <View style={styles.divider} />}
              </View>
            ))}
          </View>
        </View>
      ))}

      <View style={styles.footer}>
        <Text style={styles.footerText}>Phiên bản 2.4.0 (Build 108)</Text>
        <Text style={styles.footerText}>© 2026 WEGO Travel Co.</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollView: { flex: 1, width: '100%' },
  content: { padding: Spacing.lg, paddingBottom: Spacing.xxl, gap: Spacing.lg },
  hero: { alignItems: 'center', paddingVertical: Spacing.sm },
  avatarWrap: { width: 104, height: 104 },
  avatar: { width: 96, height: 96, borderRadius: 48, borderWidth: 4, borderColor: Colors.white, ...Shadow.card },
  fallbackAvatar: { backgroundColor: Colors.blue500, alignItems: 'center', justifyContent: 'center' },
  fallbackInitial: { color: '#FFFFFF', fontSize: 36, fontWeight: '700' },
  editButton: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.blue500,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.white,
  },
  name: { marginTop: Spacing.md, fontSize: FontSize.lg, fontWeight: '800', color: Colors.textPrimary },
  email: { marginTop: 2, fontSize: FontSize.sm, color: Colors.textMuted },
  group: { gap: Spacing.sm },
  groupTitle: { marginLeft: Spacing.xs, fontSize: FontSize.xs, fontWeight: '700', color: Colors.textMuted, letterSpacing: 0.5 },
  card: { backgroundColor: Colors.white, borderRadius: BorderRadius.lg, paddingHorizontal: Spacing.md, ...Shadow.card },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: Spacing.sm },
  rowLeft: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  iconWrap: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 20, height: 20 },
  label: { fontSize: FontSize.base, fontWeight: '600', color: Colors.textPrimary },
  dangerLabel: { color: Colors.error },
  rowRight: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  value: { fontSize: FontSize.sm, color: Colors.textMuted },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: Colors.separator },
  footer: { alignItems: 'center', gap: 4, paddingTop: Spacing.md },
  footerText: { fontSize: FontSize.xs, color: Colors.textMuted },
});
