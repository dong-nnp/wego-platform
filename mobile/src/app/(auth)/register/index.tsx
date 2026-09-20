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
import { REGISTER_PLACEHOLDERS } from './data';

export default function RegisterScreen() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleRegister = async () => {
    setLoading(true);
    await new Promise((r) => setTimeout(r, 1200));
    setLoading(false);
    router.replace('/home');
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
              <FormInput
                label="Họ và tên"
                value={name}
                onChangeText={setName}
                placeholder={REGISTER_PLACEHOLDERS.name}
                type="text"
              />
              <FormInput
                label="Email"
                value={email}
                onChangeText={setEmail}
                placeholder={REGISTER_PLACEHOLDERS.email}
                type="email"
              />
              <FormInput
                label="Mật khẩu"
                value={password}
                onChangeText={setPassword}
                placeholder={REGISTER_PLACEHOLDERS.password}
                type="password"
              />

              <PrimaryButton
                label="Đăng ký"
                onPress={handleRegister}
                loading={loading}
                fullWidth
              />
            </View>

            {/* Terms */}
            <Text style={styles.terms}>
              Bằng cách đăng ký, bạn đồng ý với{' '}
              <Text style={styles.termsLink}>Điều khoản dịch vụ</Text>
              {' '}và{' '}
              <Text style={styles.termsLink}>Chính sách bảo mật</Text>
            </Text>

            <Pressable onPress={() => router.back()} style={styles.loginRow}>
              <Text style={styles.loginText}>
                Đã có tài khoản?{' '}
                <Text style={styles.loginLink}>Đăng nhập</Text>
              </Text>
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
