import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import { Ionicons } from '@expo/vector-icons';
import { router } from '@/lib/navigation';
import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ProfileScreenHeader } from '@/features/profile/components';
import { BorderRadius, Colors, FontSize, Shadow, Spacing } from '@/lib/theme';
import { authApi } from '@/features/auth/api/auth.api';
import { toast } from '@/components/ui/Toast';
import { ApiError, getFriendlyErrorMessage } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-store';
import { validateChangePassword } from '@/features/auth/validation/change-password';

export default function ChangePasswordScreen() {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();
  const { logout } = useAuth();
  const submittingRef = useRef(false);

  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showOld, setShowOld] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async () => {
    if (submittingRef.current) return;
    setError('');
    const validationError = validateChangePassword(oldPassword, newPassword, confirmPassword);
    if (validationError) {
      setError(validationError);
      toast.warning(validationError);
      return;
    }

    submittingRef.current = true;
    setLoading(true);
    try {
      await authApi.changePassword({ currentPassword: oldPassword, newPassword });
      await logout();
      toast.success('Đổi mật khẩu thành công. Vui lòng đăng nhập lại bằng mật khẩu mới.');
      router.replace('/(auth)/login');
    } catch (err: unknown) {
      if (
        err instanceof ApiError &&
        err.status === 401 &&
        err.message !== 'Current password is incorrect'
      ) {
        await logout();
        toast.warning('Phiên đăng nhập không còn hợp lệ. Vui lòng đăng nhập lại.');
        router.replace('/(auth)/login');
        return;
      }
      const msg = getFriendlyErrorMessage(err);
      setError(msg);
      toast.error(msg, 'Đổi mật khẩu thất bại');
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <ProfileScreenHeader title="Đổi mật khẩu" />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          {error ? (
            <View style={styles.errorBanner}>
              <Ionicons name="alert-circle" size={18} color={themeColor(Colors.error)} />
              <Text style={styles.errorBannerText}>{error}</Text>
            </View>
          ) : null}

          <View style={styles.card}>
            <View style={styles.infoBox}>
              <Ionicons name="shield-checkmark" size={20} color={themeColor(Colors.blue500)} />
              <Text style={styles.infoText}>
                Mật khẩu mới cần ít nhất 8 ký tự, gồm chữ hoa, chữ thường, số và ký tự đặc biệt. Sau
                khi đổi mật khẩu, bạn cần đăng nhập lại trên các thiết bị.
              </Text>
            </View>

            {/* Mật khẩu hiện tại */}
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>MẬT KHẨU HIỆN TẠI</Text>
              <View style={styles.inputWrap}>
                <Ionicons
                  name="lock-closed-outline"
                  size={18}
                  color={themeColor(Colors.textMuted)}
                  style={styles.fieldIcon}
                />
                <TextInput
                  value={oldPassword}
                  editable={!loading}
                  maxLength={255}
                  autoCorrect={false}
                  onChangeText={(val) => {
                    setOldPassword(val);
                    if (error) setError('');
                  }}
                  placeholder="Nhập mật khẩu hiện tại"
                  placeholderTextColor={themeColor(Colors.textMuted)}
                  secureTextEntry={!showOld}
                  style={styles.input}
                  autoCapitalize="none"
                />
                <Pressable
                  onPress={() => setShowOld((prev) => !prev)}
                  style={styles.eyeBtn}
                  hitSlop={8}
                >
                  <Ionicons
                    name={showOld ? 'eye-off-outline' : 'eye-outline'}
                    size={18}
                    color={themeColor(Colors.textMuted)}
                  />
                </Pressable>
              </View>
            </View>

            {/* Mật khẩu mới */}
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>MẬT KHẨU MỚI</Text>
              <View style={styles.inputWrap}>
                <Ionicons
                  name="key-outline"
                  size={18}
                  color={themeColor(Colors.textMuted)}
                  style={styles.fieldIcon}
                />
                <TextInput
                  value={newPassword}
                  editable={!loading}
                  maxLength={255}
                  autoCorrect={false}
                  onChangeText={(val) => {
                    setNewPassword(val);
                    if (error) setError('');
                  }}
                  placeholder="Nhập mật khẩu mới (ít nhất 8 ký tự)"
                  placeholderTextColor={themeColor(Colors.textMuted)}
                  secureTextEntry={!showNew}
                  style={styles.input}
                  autoCapitalize="none"
                />
                <Pressable
                  onPress={() => setShowNew((prev) => !prev)}
                  style={styles.eyeBtn}
                  hitSlop={8}
                >
                  <Ionicons
                    name={showNew ? 'eye-off-outline' : 'eye-outline'}
                    size={18}
                    color={themeColor(Colors.textMuted)}
                  />
                </Pressable>
              </View>
            </View>

            {/* Xác nhận mật khẩu mới */}
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>XÁC NHẬN MẬT KHẨU MỚI</Text>
              <View style={styles.inputWrap}>
                <Ionicons
                  name="checkmark-circle-outline"
                  size={18}
                  color={themeColor(Colors.textMuted)}
                  style={styles.fieldIcon}
                />
                <TextInput
                  value={confirmPassword}
                  editable={!loading}
                  maxLength={255}
                  autoCorrect={false}
                  onChangeText={(val) => {
                    setConfirmPassword(val);
                    if (error) setError('');
                  }}
                  placeholder="Nhập lại mật khẩu mới"
                  placeholderTextColor={themeColor(Colors.textMuted)}
                  secureTextEntry={!showConfirm}
                  style={styles.input}
                  autoCapitalize="none"
                />
                <Pressable
                  onPress={() => setShowConfirm((prev) => !prev)}
                  style={styles.eyeBtn}
                  hitSlop={8}
                >
                  <Ionicons
                    name={showConfirm ? 'eye-off-outline' : 'eye-outline'}
                    size={18}
                    color={themeColor(Colors.textMuted)}
                  />
                </Pressable>
              </View>
            </View>

            {/* Nút Cập nhật */}
            <Pressable
              accessibilityRole="button"
              onPress={handleSubmit}
              disabled={loading}
              style={[styles.submitBtn, loading && styles.submitBtnDisabled]}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.submitBtnText}>Cập nhật mật khẩu</Text>
              )}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/(auth)/forgot-password')}
              disabled={loading}
            >
              <Text style={styles.resetLink}>Đặt lại mật khẩu qua email (OTP)</Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  resetLink: {
    color: Colors.blue500,
    textAlign: 'center',
    fontWeight: '600',
    paddingVertical: Spacing.sm,
  },
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  flex: {
    flex: 1,
  },
  content: {
    padding: Spacing.md,
    gap: Spacing.md,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: BorderRadius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  errorBannerText: {
    flex: 1,
    fontSize: FontSize.sm,
    color: Colors.error,
    fontWeight: '500',
  },
  card: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    gap: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.separator,
    ...Shadow.card,
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#EFF6FF',
    borderRadius: BorderRadius.md,
    padding: Spacing.sm + 4,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  infoText: {
    flex: 1,
    fontSize: FontSize.xs + 1,
    color: '#1E3A8A',
    lineHeight: 18,
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Colors.textMuted,
    letterSpacing: 0.5,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.inputBg,
    borderWidth: 1.5,
    borderColor: Colors.inputBorder,
    borderRadius: BorderRadius.md,
    paddingHorizontal: 12,
    height: 48,
  },
  fieldIcon: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    fontSize: FontSize.base,
    color: Colors.textPrimary,
    paddingVertical: 0,
    height: '100%',
  },
  eyeBtn: {
    padding: 6,
    marginLeft: 4,
  },
  submitBtn: {
    marginTop: Spacing.xs,
    backgroundColor: Colors.blue500,
    borderRadius: BorderRadius.md,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadow.button,
  },
  submitBtnDisabled: {
    opacity: 0.65,
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: FontSize.base,
    fontWeight: '700',
  },
});
