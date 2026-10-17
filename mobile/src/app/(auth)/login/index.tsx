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
import { SocialButton } from '@/components/SocialButton';
import { WegoLogo } from '@/components/WegoLogo';
import { BorderRadius, Colors, FontSize, Spacing } from '@/lib/theme';
import { LOGIN_PLACEHOLDER } from './data';
import { authApi } from '@/features/auth/api/auth.api';
import { signInWithGoogle } from '@/features/auth/api/google-sign-in';
import { getFriendlyErrorMessage } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-store';
import { toast } from '@/components/ui/Toast';

export default function LoginScreen() {
  const styles = useResponsiveStyles(baseStyles, compactStyles);
  const params = useLocalSearchParams<{ inviteToken?: string }>();
  const inviteToken = parseTripInviteToken(params.inviteToken);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');

  const { login } = useAuth();
  const [generalError, setGeneralError] = useState('');

  const validate = () => {
    let valid = true;
    setEmailError('');
    setPasswordError('');
    setGeneralError('');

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
    }
    return valid;
  };

  const handleLogin = async () => {
    if (loading || googleLoading) return;
    if (!validate()) return;
    setLoading(true);
    setGeneralError('');
    try {
      const res = await authApi.login({
        email: email.trim(),
        password,
      });
      await login(res);
      toast.success('Đăng nhập thành công!');
      router.replace(getPostAuthInviteHref(inviteToken));
    } catch (err) {
      const msg = getFriendlyErrorMessage(err);
      setGeneralError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = () => router.push('/(auth)/forgot-password');
  const handleRegister = () =>
    router.push({
      pathname: '/(auth)/register',
      params: inviteToken ? { inviteToken } : {},
    });
  const handleGoogleLogin = async () => {
    if (loading || googleLoading) return;
    setGoogleLoading(true);
    setGeneralError('');
    try {
      const response = await signInWithGoogle();
      if (!response) return;
      await login(response);
      toast.success('Đăng nhập thành công!');
      router.replace(getPostAuthInviteHref(inviteToken));
    } catch (error) {
      const message = getFriendlyErrorMessage(error);
      setGeneralError(message);
      toast.error(message);
    } finally {
      setGoogleLoading(false);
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
          {/* Logo */}
          <View style={styles.logoSection}>
            <WegoLogo variant="blue" size="lg" />
          </View>

          {/* Card */}
          <View style={styles.card}>
            <Text style={styles.title}>Chào mừng bạn</Text>
            <Text style={styles.subtitle}>Khám phá hành trình của bạn cùng WEGO</Text>

            <View style={styles.form}>
              {!!generalError && (
                <View style={styles.errorBanner}>
                  <Text style={styles.errorBannerText}>{generalError}</Text>
                </View>
              )}
              <FormInput
                label="Email"
                value={email}
                onChangeText={setEmail}
                placeholder={LOGIN_PLACEHOLDER.email}
                type="email"
                error={emailError}
              />

              <FormInput
                label="Mật khẩu"
                value={password}
                onChangeText={setPassword}
                placeholder={LOGIN_PLACEHOLDER.password}
                type="password"
                error={passwordError}
                rightAction={{ label: 'Quên mật khẩu?', onPress: handleForgotPassword }}
              />

              <PrimaryButton
                label="Đăng nhập"
                onPress={handleLogin}
                loading={loading}
                disabled={googleLoading}
                fullWidth
              />
            </View>

            {/* OR separator */}
            <View style={styles.separatorRow}>
              <View style={styles.separatorLine} />
              <Text style={styles.separatorText}>HOẶC</Text>
              <View style={styles.separatorLine} />
            </View>

            {/* Social buttons */}
            <View style={styles.socialRow}>
              <SocialButton
                provider="google"
                onPress={handleGoogleLogin}
                loading={googleLoading}
                disabled={loading}
              />
            </View>

            {/* Register link */}
            <Pressable onPress={handleRegister} style={styles.registerRow}>
              <Text style={styles.registerText}>
                Chưa có tài khoản? <Text style={styles.registerLink}>Đăng ký ngay</Text>
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.xl,
  },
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
  form: {
    gap: Spacing.md,
  },
  separatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  separatorLine: {
    flex: 1,
    height: 1,
    backgroundColor: Colors.separator,
  },
  separatorText: {
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Colors.textMuted,
    letterSpacing: 1,
  },
  socialRow: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginTop: -Spacing.sm,
  },
  registerRow: {
    alignItems: 'center',
    paddingTop: Spacing.xs,
  },
  registerText: {
    fontSize: FontSize.sm,
    color: Colors.textMuted,
  },
  registerLink: {
    color: Colors.blue500,
    fontWeight: '700',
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
});

const compactStyles = StyleSheet.create({
  scroll: { paddingHorizontal: 16 },
  card: { padding: 16 },
  logoSection: { paddingTop: 24, paddingBottom: 24 },
});
