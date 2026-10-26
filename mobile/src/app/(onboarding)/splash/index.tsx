import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from '@/lib/navigation';
import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WegoLogo } from '@/components/WegoLogo';
import { BorderRadius, FontSize, Shadow, Spacing } from '@/lib/theme';
import { SPLASH_CONTENT } from './data';

export default function SplashScreen() {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  const [logoOpacity] = useState(() => new Animated.Value(0));
  const [logoScale] = useState(() => new Animated.Value(0.85));
  const [taglineOpacity] = useState(() => new Animated.Value(0));
  const [buttonsOpacity] = useState(() => new Animated.Value(0));

  useEffect(() => {
    // Sequential entrance animation
    Animated.sequence([
      Animated.delay(200),
      Animated.parallel([
        Animated.timing(logoOpacity, { toValue: 1, duration: 650, useNativeDriver: true }),
        Animated.spring(logoScale, { toValue: 1, tension: 45, friction: 7, useNativeDriver: true }),
      ]),
      Animated.delay(150),
      Animated.timing(taglineOpacity, { toValue: 1, duration: 450, useNativeDriver: true }),
      Animated.delay(200),
      Animated.timing(buttonsOpacity, { toValue: 1, duration: 400, useNativeDriver: true }),
    ]).start();
  }, [logoOpacity, logoScale, taglineOpacity, buttonsOpacity]);

  const goToOnboarding = () => router.push('/(onboarding)/slide-1');
  const goToLogin = () => router.push('/(auth)/login');

  return (
    <LinearGradient
      colors={[
        themeColor('#FFFFFF', 'background'),
        themeColor('#F0F6FE', 'background'),
        themeColor('#E1EEFD', 'background'),
      ]}
      locations={[0, 0.45, 1]}
      style={styles.container}
    >
      <SafeAreaView style={styles.safe}>
        {/* Center: Brand Logo & Tagline */}
        <View style={styles.center}>
          <Animated.View style={{ opacity: logoOpacity, transform: [{ scale: logoScale }] }}>
            <WegoLogo variant="brand" size="splash" />
          </Animated.View>

          <Animated.View style={{ opacity: taglineOpacity, alignItems: 'center', marginTop: 8 }}>
            <Text style={styles.tagline}>{SPLASH_CONTENT.tagline}</Text>
          </Animated.View>
        </View>

        {/* Bottom CTA */}
        <Animated.View style={[styles.bottom, { opacity: buttonsOpacity }]}>
          <Pressable style={styles.primaryBtn} onPress={goToOnboarding}>
            <LinearGradient
              colors={['#0052B4', '#0066DF']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.primaryBtnGradient}
            >
              <View style={styles.btnContentRow}>
                <Text style={styles.primaryBtnText}>Khởi đầu</Text>
                <Ionicons name="arrow-forward" size={19} color={themeColor('#FFFFFF')} />
              </View>
            </LinearGradient>
          </Pressable>

          <Pressable onPress={goToLogin} style={styles.loginLinkTouch}>
            <Text style={styles.loginLink}>
              Đã có tài khoản? <Text style={styles.loginLinkBold}>Đăng nhập</Text>
            </Text>
          </Pressable>
        </Animated.View>
      </SafeAreaView>
    </LinearGradient>
  );
}

const baseStyles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safe: {
    flex: 1,
    justifyContent: 'space-between',
    paddingBottom: Spacing.xl + 4,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tagline: {
    color: '#475569',
    fontSize: FontSize.md,
    fontWeight: '600',
    letterSpacing: 0.6,
    textAlign: 'center',
  },
  bottom: {
    paddingHorizontal: Spacing.lg,
    gap: 14,
    alignItems: 'center',
  },
  primaryBtn: {
    width: '100%',
    borderRadius: BorderRadius.full,
    shadowColor: '#0052B4',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 18,
    elevation: 8,
  },
  primaryBtnGradient: {
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: BorderRadius.full,
  },
  btnContentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: FontSize.md,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  loginLinkTouch: {
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  loginLink: {
    color: '#64748B',
    fontSize: FontSize.base,
  },
  loginLinkBold: {
    color: '#0052B4',
    fontWeight: '700',
  },
});
