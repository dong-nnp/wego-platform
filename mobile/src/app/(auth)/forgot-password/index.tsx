import { Ionicons } from '@expo/vector-icons';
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
import { BorderRadius, Colors, FontSize, Spacing } from '@/lib/theme';
import { FORGOT_PASSWORD_PLACEHOLDER } from './data';

export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSend = async () => {
    if (!email.trim()) return;
    setLoading(true);
    await new Promise((r) => setTimeout(r, 1000));
    setLoading(false);
    setSent(true);
    // Navigate to OTP after short delay
    setTimeout(() => router.push('/(auth)/otp'), 500);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {/* Back button */}
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={20} color="#1E293B" />
          </Pressable>

          <View style={styles.logoSection}>
            <WegoLogo variant="blue" size="md" />
          </View>

          <View style={styles.card}>
            {/* Icon */}
            <View style={styles.iconWrapper}>
              <Ionicons name="lock-closed-outline" size={32} color="#1E293B" />
            </View>

            <Text style={styles.title}>Quên mật khẩu?</Text>
            <Text style={styles.subtitle}>
              Nhập email của bạn và chúng tôi sẽ gửi mã xác thực để đặt lại mật khẩu.
            </Text>

            <FormInput
              label="Email"
              value={email}
              onChangeText={setEmail}
              placeholder={FORGOT_PASSWORD_PLACEHOLDER.email}
              type="email"
              autoFocus
            />

            <PrimaryButton
              label={sent ? 'Đã gửi mã' : 'Gửi mã xác thực'}
              onPress={handleSend}
              loading={loading}
              disabled={sent}
              fullWidth
            />

            <Pressable onPress={() => router.back()} style={styles.backRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Ionicons name="arrow-back" size={14} color={Colors.textMuted} />
                <Text style={styles.backText}>Quay lại đăng nhập</Text>
              </View>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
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
    shadowColor: Colors.blue300,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 3,
  },
  backIcon: { fontSize: 18, color: Colors.blue500 },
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
    shadowColor: Colors.blue300,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 24,
    elevation: 8,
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
  icon: { fontSize: 32 },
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
  backRow: { alignItems: 'center' },
  backText: { fontSize: FontSize.sm, color: Colors.blue500, fontWeight: '600' },
});
