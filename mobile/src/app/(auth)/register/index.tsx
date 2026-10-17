import { useResponsiveStyles } from '@/lib/theme-provider';
import { router } from '@/lib/navigation';
import { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { getPostAuthInviteHref, parseTripInviteToken } from '@/lib/trip-invite';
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
import { BorderRadius, Colors, FontSize, Spacing } from '@/lib/theme';
import { REGISTER_PLACEHOLDERS } from './data';
import { authApi } from '@/features/auth/api/auth.api';
import { getFriendlyErrorMessage } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-store';
import { toast } from '@/components/ui/Toast';

export default function RegisterScreen() {
  const styles = useResponsiveStyles(baseStyles, compactStyles);
  const params = useLocalSearchParams<{ inviteToken?: string }>();
  const inviteToken = parseTripInviteToken(params.inviteToken);

  const { login } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const [nameError, setNameError] = useState('');
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [generalError, setGeneralError] = useState('');

  const validate = () => {
    let valid = true;
    setNameError('');
    setEmailError('');
    setPasswordError('');
    setGeneralError('');

    if (!name.trim()) {
      setNameError('Vui lòng nhập họ và tên');
      valid = false;
    }
    if (!email.trim()) {
      setEmailError('Vui lòng nhập email');
      valid = false;
    } else if (!/\S+@\S+\.\S+/.test(email)) {
      setEmailError('Email không hợp lệ');
      valid = false;
    }
    if (!password.trim()) {
      setPasswordError('Vui lòng nhập mật khẩu');
      valid = false;
    } else if (password.length < 8) {
      setPasswordError('Mật khẩu phải tối thiểu 8 ký tự');
      valid = false;
    } else if (!/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^a-zA-Z0-9])/.test(password)) {
      setPasswordError('Mật khẩu phải gồm chữ hoa, chữ thường, số và ký tự đặc biệt');
      valid = false;
    }
    return valid;
  };

  const handleRegister = async () => {
    if (!validate()) return;
    setLoading(true);
    setGeneralError('');
    try {
      const res = await authApi.register({
        fullName: name.trim(),
        email: email.trim(),
        password,
      });
      await login(res);
      toast.success('Đăng ký tài khoản thành công!');
      router.replace(getPostAuthInviteHref(inviteToken));
    } catch (err) {
      const msg = getFriendlyErrorMessage(err);
      setGeneralError(msg);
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
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.logoSection}>
            <WegoLogo variant="blue" size="lg" />
          </View>

          <View style={styles.card}>
            <Text style={styles.title}>Tạo tài khoản</Text>
            <Text style={styles.subtitle}>Tham gia WEGO và bắt đầu hành trình của bạn</Text>

            <View style={styles.form}>
              {!!generalError && (
                <View style={styles.errorBanner}>
                  <Text style={styles.errorBannerText}>{generalError}</Text>
                </View>
              )}

              <FormInput
                label="Họ và tên"
                value={name}
                onChangeText={setName}
                placeholder={REGISTER_PLACEHOLDERS.name}
                type="text"
                error={nameError}
              />
              <FormInput
                label="Email"
                value={email}
                onChangeText={setEmail}
                placeholder={REGISTER_PLACEHOLDERS.email}
                type="email"
                error={emailError}
              />
              <FormInput
                label="Mật khẩu"
                value={password}
                onChangeText={setPassword}
                placeholder={REGISTER_PLACEHOLDERS.password}
                type="password"
                error={passwordError}
              />

              <PrimaryButton label="Đăng ký" onPress={handleRegister} loading={loading} fullWidth />
            </View>

            {/* Terms */}
            <Text style={styles.terms}>
              Bằng cách đăng ký, bạn đồng ý với{' '}
              <Text style={styles.termsLink}>Điều khoản dịch vụ</Text> và{' '}
              <Text style={styles.termsLink}>Chính sách bảo mật</Text>
            </Text>

            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/(auth)/login',
                  params: inviteToken ? { inviteToken } : {},
                })
              }
              style={styles.loginRow}
            >
              <Text style={styles.loginText}>
                Đã có tài khoản? <Text style={styles.loginLink}>Đăng nhập</Text>
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  scroll: { flexGrow: 1, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.xl },
  logoSection: {
    alignItems: 'center',
    paddingTop: Spacing.xxxl,
    paddingBottom: Spacing.xl,
  },
  card: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    gap: Spacing.lg,
    shadowColor: Colors.blue300,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 24,
    elevation: 8,
  },
  title: {
    fontSize: FontSize.xl,
    fontWeight: '800',
    color: Colors.textPrimary,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: FontSize.sm,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: -Spacing.sm,
  },
  form: { gap: Spacing.md },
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
  terms: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 18,
    marginTop: -Spacing.sm,
  },
  termsLink: { color: Colors.blue500, fontWeight: '600' },
  loginRow: { alignItems: 'center' },
  loginText: { fontSize: FontSize.sm, color: Colors.textMuted },
  loginLink: { color: Colors.blue500, fontWeight: '700' },
});

const compactStyles = StyleSheet.create({
  scroll: { paddingHorizontal: 16 },
  card: { padding: 16 },
});
