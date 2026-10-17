import { useResponsiveStyles, useThemeColor } from '@/lib/theme-provider';
import { Ionicons } from '@expo/vector-icons';
import { router } from '@/lib/navigation';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  Switch,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { BorderRadius, Colors, FontSize, Shadow, Spacing } from '@/lib/theme';
import { getRefreshToken } from '@/lib/storage';
import { useAuth } from '@/lib/auth-store';
import { authApi } from '@/features/auth/api/auth.api';
import { toast } from '@/components/ui/Toast';
import { UserAvatar } from '@/components/UserAvatar';
import { settingsGroups } from '../data';

const PUSH_NOTIF_KEY = 'wego_push_notifications_enabled';

export function ProfileSettings() {
  const styles = useResponsiveStyles(baseStyles, compactStyles);
  const themeColor = useThemeColor();

  const { user, logout } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(true);

  useEffect(() => {
    AsyncStorage.getItem(PUSH_NOTIF_KEY)
      .then((val) => {
        if (val !== null) {
          setPushEnabled(val === 'true');
        }
      })
      .catch(() => null);
  }, []);

  const handleTogglePushNotifications = async (val: boolean) => {
    setPushEnabled(val);
    try {
      await AsyncStorage.setItem(PUSH_NOTIF_KEY, String(val));
      if (val) {
        toast.success(
          'Đã bật thông báo ngoài ứng dụng. Bạn sẽ nhận thông báo đẩy khi đóng app.',
          'Thông báo',
        );
      } else {
        toast.info(
          'Đã tắt thông báo ngoài ứng dụng. Bạn sẽ không nhận thông báo đẩy khi đóng app.',
          'Thông báo',
        );
      }
    } catch {
      toast.error('Không thể cập nhật cài đặt thông báo.');
    }
  };

  const handleConfirmLogout = async () => {
    setLoggingOut(true);
    try {
      const refreshToken = await getRefreshToken();
      if (refreshToken) {
        await authApi.logout(refreshToken).catch(() => null);
      }
    } catch {
      // ignore
    } finally {
      await logout();
      setLoggingOut(false);
      setShowLogoutModal(false);
      toast.info('Đã đăng xuất thành công.');
      router.replace('/(auth)/login' as never);
    }
  };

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
      void handleTogglePushNotifications(!pushEnabled);
      return;
    }
    if (id === 'privacy') {
      router.push('/(main)/profile/change-password' as never);
      return;
    }
    if (id === 'support') {
      toast.info(
        'Vui lòng liên hệ support@wego.vn hoặc hotline 1900-WEGO để được hỗ trợ 24/7.',
        'Trợ giúp & Hỗ trợ',
      );
      return;
    }
    if (id === 'language') {
      toast.info('Hiện tại ứng dụng hỗ trợ Tiếng Việt làm ngôn ngữ mặc định.', 'Ngôn ngữ');
      return;
    }
    if (id === 'logout') {
      setShowLogoutModal(true);
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scrollView}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        <View style={styles.hero}>
          <View style={styles.avatarWrap}>
            <UserAvatar size={96} style={styles.avatar} />
            <Pressable
              accessibilityLabel="Chỉnh sửa hồ sơ"
              accessibilityRole="button"
              onPress={() => router.push('/(main)/profile/edit' as never)}
              style={styles.editButton}
            >
              <Ionicons name="pencil" size={14} color={themeColor(Colors.white)} />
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
                    disabled={item.id === 'logout' && loggingOut}
                    onPress={() => void handleItemPress(item.id)}
                    style={styles.row}
                  >
                    <View style={styles.rowLeft}>
                      <View
                        style={[
                          styles.iconWrap,
                          { backgroundColor: themeColor(item.iconBackground, 'background') },
                        ]}
                      >
                        <Image source={item.icon} style={styles.icon} resizeMode="contain" />
                      </View>
                      <Text style={[styles.label, item.variant === 'danger' && styles.dangerLabel]}>
                        {item.id === 'logout' && loggingOut ? 'Đang đăng xuất...' : item.label}
                      </Text>
                    </View>
                    <View style={styles.rowRight}>
                      {item.id === 'notifications' ? (
                        <Switch
                          accessibilityLabel="Bật tắt thông báo ngoài ứng dụng"
                          value={pushEnabled}
                          onValueChange={(val) => void handleTogglePushNotifications(val)}
                          trackColor={{ false: '#94A3B8', true: Colors.blue500 }}
                          thumbColor="#FFFFFF"
                        />
                      ) : (
                        <>
                          {item.value && <Text style={styles.value}>{item.value}</Text>}
                          {item.variant !== 'danger' && (
                            <Ionicons
                              name="chevron-forward"
                              size={18}
                              color={themeColor(Colors.textMuted)}
                            />
                          )}
                        </>
                      )}
                    </View>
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

      {/* Logout Confirmation Modal */}
      <Modal
        visible={showLogoutModal}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => !loggingOut && setShowLogoutModal(false)}
      >
        <View style={styles.modalOverlay}>
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => !loggingOut && setShowLogoutModal(false)}
          />
          <View style={styles.modalCard}>
            <View style={styles.modalIconWrap}>
              <Ionicons name="log-out-outline" size={28} color={themeColor('#DC2626')} />
            </View>
            <Text style={styles.modalTitle}>Đăng xuất tài khoản?</Text>
            <Text style={styles.modalDescription}>
              Bạn có chắc chắn muốn đăng xuất khỏi ứng dụng WeGo? Bạn sẽ cần đăng nhập lại để tiếp
              tục sử dụng các tính năng cá nhân hóa.
            </Text>
            <View style={styles.modalActionsRow}>
              <Pressable
                style={styles.cancelModalBtn}
                onPress={() => setShowLogoutModal(false)}
                disabled={loggingOut}
              >
                <Text style={styles.cancelModalBtnText}>Hủy</Text>
              </Pressable>
              <Pressable
                style={styles.confirmLogoutBtn}
                onPress={handleConfirmLogout}
                disabled={loggingOut}
              >
                {loggingOut ? (
                  <ActivityIndicator size="small" color={themeColor('#FFFFFF')} />
                ) : (
                  <Text style={styles.confirmLogoutBtnText}>Đăng xuất</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const baseStyles = StyleSheet.create({
  container: { flex: 1, width: '100%' },
  scrollView: { flex: 1, width: '100%' },
  content: { padding: Spacing.lg, paddingBottom: Spacing.xxl, gap: Spacing.lg },
  hero: { alignItems: 'center', paddingVertical: Spacing.sm },
  avatarWrap: { width: 104, height: 104 },
  avatar: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 4,
    borderColor: Colors.white,
    ...Shadow.card,
  },
  fallbackAvatar: {
    backgroundColor: Colors.blue500,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
  name: {
    textAlign: 'center',
    marginTop: Spacing.md,
    fontSize: FontSize.lg,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  email: {
    textAlign: 'center',
    marginTop: 2,
    fontSize: FontSize.sm,
    color: Colors.textMuted,
  },
  group: { gap: Spacing.sm },
  groupTitle: {
    marginLeft: Spacing.xs,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Colors.textMuted,
    letterSpacing: 0.5,
  },
  card: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.md,
    ...Shadow.card,
  },
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.sm,
  },
  rowLeft: {
    minWidth: 0,
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: { width: 20, height: 20 },
  label: {
    flexShrink: 1,
    fontSize: FontSize.base,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  dangerLabel: { color: Colors.error },
  rowRight: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  value: { fontSize: FontSize.sm, color: Colors.textMuted },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: Colors.separator },
  footer: { alignItems: 'center', gap: 4, paddingTop: Spacing.md },
  footerText: { fontSize: FontSize.xs, color: Colors.textMuted },

  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
  },
  modalBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  modalCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    padding: Spacing.xl,
    alignItems: 'center',
    ...Shadow.card,
    elevation: 8,
  },
  modalIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
  },
  modalTitle: {
    fontSize: FontSize.lg,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: Spacing.xs,
    textAlign: 'center',
  },
  modalDescription: {
    fontSize: FontSize.sm,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: Spacing.lg,
  },
  modalActionsRow: {
    flexDirection: 'row',
    gap: Spacing.md,
    width: '100%',
  },
  cancelModalBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: BorderRadius.md,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelModalBtnText: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: '#475569',
  },
  confirmLogoutBtn: {
    flex: 1.2,
    paddingVertical: 12,
    borderRadius: BorderRadius.md,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmLogoutBtnText: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});

const compactStyles = StyleSheet.create({ content: { padding: 16 }, modalCard: { padding: 20 } });
