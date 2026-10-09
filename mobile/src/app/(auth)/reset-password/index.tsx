import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { router } from '@/lib/navigation';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FormInput } from '@/components/FormInput';
import { PrimaryButton } from '@/components/PrimaryButton';
import { WegoLogo } from '@/components/WegoLogo';
import { BorderRadius, Colors, FontSize, Shadow, Spacing } from '@/lib/theme';
import { RESET_PASSWORD_LABELS } from './data';
import { authApi } from '@/features/auth/api/auth.api';
import { getFriendlyErrorMessage } from '@/lib/api-client';
import { toast } from '@/components/ui/Toast';

export default function ResetPasswordScreen() {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  const params = useLocalSearchParams<{ resetToken?: string; email?: string }>();
  const resetToken = params.resetToken || '';

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleReset = async () => {
    setError('');
    if (!resetToken) {
      setError('Thiếu mã đặt lại mật khẩu. Vui lòng thử lại từ đầu.');
      return;
    }
    if (password.length < 8) {
      setError('Mật khẩu tối thiểu 8 ký tự');
      return;
    }
    if (password !== confirm) {
      setError('Mật khẩu không khớp');
      return;
    }

    setLoading(true);
    try {
      const res = await authApi.resetPassword({
        resetToken,
        newPassword: password,
      });
      toast.success(
        res.message || 'Mật khẩu của bạn đã được đặt lại thành công. Vui lòng đăng nhập.',
      );
      router.replace('/(auth)/login');
    } catch (err) {
      const msg = getFriendlyErrorMessage(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={20} color={themeColor('#1E293B')} />
          </Pressable>

          <View style={styles.logoSection}>
            <WegoLogo variant="blue" size="md" />
          </View>

          <View style={styles.card}>
            <View style={styles.iconWrapper}>
              <Ionicons name="key-outline" size={32} color={themeColor('#1E293B')} />
            </View>

            <Text style={styles.title}>Đặt mật khẩu mới</Text>
            <Text style={styles.subtitle}>
              Mật khẩu mới phải có ít nhất 8 ký tự bao gồm chữ hoa, chữ thường, số và ký tự đặc biệt
            </Text>

            {!!error && (
              <View style={styles.errorBanner}>
                <Text style={styles.errorBannerText}>{error}</Text>
              </View>
            )}

            <View style={styles.form}>
              <FormInput
                label="Mật khẩu mới"
                value={password}
                onChangeText={setPassword}
                placeholder="Tối thiểu 8 ký tự"
                type="password"
              />
              <FormInput
                label="Xác nhận mật khẩu"
                value={confirm}
                onChangeText={setConfirm}
                placeholder="Nhập lại mật khẩu"
                type="password"
              />

              {/* Password strength indicator */}
              {password.length > 0 && (
                <View style={styles.strengthRow}>
                  {[1, 2, 3, 4].map((level) => (
                    <View
                      key={level}
                      style={[
                        styles.strengthBar,
                        {
                          backgroundColor: themeColor(
                            password.length >= level * 2
                              ? level <= 2
                                ? '#EF4444'
                                : level === 3
                                  ? '#F59E0B'
                                  : Colors.success
                              : Colors.inputBorder,
                            'background',
                          ),
                        },
                      ]}
                    />
                  ))}
                  <Text style={styles.strengthLabel}>
                    {password.length < 4
                      ? RESET_PASSWORD_LABELS.strength[0]
                      : password.length < 6
                        ? RESET_PASSWORD_LABELS.strength[1]
                        : password.length < 8
                          ? RESET_PASSWORD_LABELS.strength[2]
                          : RESET_PASSWORD_LABELS.strength[3]}
                  </Text>
                </View>
              )}

              <PrimaryButton
                label="Đặt lại mật khẩu"
                onPress={handleReset}
                loading={loading}
                fullWidth
              />
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  scroll: { flexGrow: 1, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.xl },
  backBtn: {
    marginTop: Spacing.md,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadow.card,
  },
  logoSection: {
    alignItems: 'center',
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.xl,
  },
  card: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    gap: Spacing.lg,
    ...Shadow.card,
  },
  iconWrapper: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Colors.blue50,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: FontSize.xl,
    fontWeight: '800',
    color: Colors.textPrimary,
    textAlign: 'center',
    marginTop: -Spacing.sm,
  },
  subtitle: {
    fontSize: FontSize.sm,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: -Spacing.sm,
  },
  errorBanner: {
    backgroundColor: '#FEE2E2',
    borderColor: '#FCA5A5',
    borderWidth: 1,
    padding: Spacing.sm,
    borderRadius: BorderRadius.md,
  },
  errorBannerText: {
    color: '#DC2626',
    fontSize: FontSize.xs,
    textAlign: 'center',
    fontWeight: '600',
  },
  form: { gap: Spacing.md },
  strengthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginTop: -Spacing.sm,
  },
  strengthBar: {
    flex: 1,
    height: 4,
    borderRadius: 2,
  },
  strengthLabel: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    width: 60,
    textAlign: 'right',
  },
});
