import { useResponsiveStyles, useThemeColor } from '@/lib/theme-provider';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { router } from '@/lib/navigation';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PrimaryButton } from '@/components/PrimaryButton';
import { WegoLogo } from '@/components/WegoLogo';
import { BorderRadius, Colors, FontSize, Shadow, Spacing } from '@/lib/theme';
import { OTP_CONFIG } from './data';
import { authApi } from '@/features/auth/api/auth.api';
import { getFriendlyErrorMessage } from '@/lib/api-client';
import { toast } from '@/components/ui/Toast';

export default function OtpScreen() {
  const styles = useResponsiveStyles(baseStyles, compactStyles);
  const themeColor = useThemeColor();

  const params = useLocalSearchParams<{ email?: string; message?: string }>();
  const email = params.email || '';

  const [otp, setOtp] = useState<string[]>(Array(OTP_CONFIG.length).fill(''));
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [countdown, setCountdown] = useState(OTP_CONFIG.initialCountdown);
  const [error, setError] = useState('');
  const inputRefs = useRef<(TextInput | null)[]>([]);

  const [infoMessage, setInfoMessage] = useState(params.message || '');

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setInterval(() => {
      setCountdown((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  const handleChange = (val: string, idx: number) => {
    setError('');
    const digit = val.replace(/[^0-9]/g, '').slice(-1);
    const newOtp = [...otp];
    newOtp[idx] = digit;
    setOtp(newOtp);
    // Auto advance
    if (digit && idx < OTP_CONFIG.length - 1) {
      inputRefs.current[idx + 1]?.focus();
    }
  };

  const handleKeyPress = (key: string, idx: number) => {
    if (key === 'Backspace' && !otp[idx] && idx > 0) {
      inputRefs.current[idx - 1]?.focus();
    }
  };

  const handleResend = async () => {
    if (!email) {
      setError('Thiếu thông tin email. Vui lòng quay lại bước trước.');
      return;
    }
    setResending(true);
    setError('');
    setInfoMessage('');
    try {
      const res = await authApi.forgotPassword({ email });
      const msg = res.message || 'OTP đã được gửi về email.';
      setInfoMessage(msg);
      toast.info(msg);
      setCountdown(OTP_CONFIG.initialCountdown);
      setOtp(Array(OTP_CONFIG.length).fill(''));
    } catch (err) {
      const msg = getFriendlyErrorMessage(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setResending(false);
    }
  };

  const handleVerify = async () => {
    const code = otp.join('');
    if (code.length < OTP_CONFIG.length) return;
    if (!email) {
      setError('Thiếu thông tin email. Vui lòng quay lại bước trước.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const res = await authApi.verifyOtp({ email, otp: code });
      toast.success('Mã OTP hợp lệ!');
      router.push({
        pathname: '/(auth)/reset-password',
        params: { resetToken: res.resetToken, email },
      });
    } catch (err) {
      const msg = getFriendlyErrorMessage(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const isComplete = otp.every((d) => d !== '');

  return (
    <SafeAreaView style={styles.safe}>
      <Pressable onPress={() => router.back()} style={styles.backBtn}>
        <Ionicons name="arrow-back" size={20} color={themeColor('#1E293B')} />
      </Pressable>

      <View style={styles.container}>
        <View style={styles.logoSection}>
          <WegoLogo variant="blue" size="md" />
        </View>

        <View style={styles.card}>
          <View style={styles.iconWrapper}>
            <Ionicons name="phone-portrait-outline" size={32} color={themeColor('#1E293B')} />
          </View>

          <Text style={styles.title}>Xác thực OTP</Text>
          <Text style={styles.subtitle}>
            Nhập mã 6 chữ số đã được gửi đến{'\n'}
            {email ? <Text style={{ fontWeight: '700' }}>{email}</Text> : 'email của bạn'}
          </Text>

          {!!infoMessage && (
            <View style={styles.successBanner}>
              <Text style={styles.successBannerText}>{infoMessage}</Text>
            </View>
          )}

          {!!error && (
            <View style={styles.errorBanner}>
              <Text style={styles.errorBannerText}>{error}</Text>
            </View>
          )}

          {/* OTP input boxes */}
          <View style={styles.otpRow}>
            {otp.map((digit, i) => (
              <TextInput
                key={i}
                ref={(ref) => {
                  inputRefs.current[i] = ref;
                }}
                style={[styles.otpBox, digit ? styles.otpBoxFilled : undefined]}
                value={digit}
                onChangeText={(val) => handleChange(val, i)}
                onKeyPress={({ nativeEvent }) => handleKeyPress(nativeEvent.key, i)}
                keyboardType="number-pad"
                maxLength={1}
                selectTextOnFocus
              />
            ))}
          </View>

          <PrimaryButton
            label="Xác nhận"
            onPress={handleVerify}
            loading={loading}
            disabled={!isComplete}
            fullWidth
          />

          {/* Resend */}
          <View style={styles.resendRow}>
            <Text style={styles.resendText}>Chưa nhận được mã? </Text>
            {countdown > 0 ? (
              <Text style={styles.countdown}>Gửi lại sau {countdown}s</Text>
            ) : (
              <Pressable onPress={handleResend} disabled={resending}>
                <Text style={styles.resendLink}>{resending ? 'Đang gửi...' : 'Gửi lại'}</Text>
              </Pressable>
            )}
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  backBtn: {
    marginTop: Spacing.md,
    marginLeft: Spacing.lg,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadow.card,
  },
  container: { flex: 1, paddingHorizontal: Spacing.lg },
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
  successBanner: {
    backgroundColor: '#ECFDF5',
    borderColor: '#6EE7B7',
    borderWidth: 1,
    padding: Spacing.sm,
    borderRadius: BorderRadius.md,
  },
  successBannerText: {
    color: '#059669',
    fontSize: FontSize.xs,
    textAlign: 'center',
    fontWeight: '600',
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
  otpRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  otpBox: {
    flex: 1,
    height: 56,
    borderRadius: BorderRadius.md,
    borderWidth: 2,
    borderColor: Colors.inputBorder,
    backgroundColor: Colors.inputBg,
    textAlign: 'center',
    fontSize: FontSize.xl,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  otpBoxFilled: {
    borderColor: Colors.blue400,
    backgroundColor: Colors.blue50,
  },
  resendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  resendText: { fontSize: FontSize.sm, color: Colors.textMuted },
  countdown: { fontSize: FontSize.sm, color: Colors.textMuted, fontWeight: '600' },
  resendLink: { fontSize: FontSize.sm, color: Colors.blue500, fontWeight: '700' },
});

const compactStyles = StyleSheet.create({
  scroll: { paddingHorizontal: 16 },
  card: { padding: 16 },
  otpRow: { gap: 4 },
  otpBox: { minWidth: 0 },
});
