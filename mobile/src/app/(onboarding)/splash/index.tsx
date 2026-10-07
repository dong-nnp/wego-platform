import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from '@/lib/navigation';
import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WegoLogo } from '@/components/WegoLogo';
import { BorderRadius, Colors, FontSize, Gradients, Shadow, Spacing } from '@/lib/theme';
import { SPLASH_CONTENT } from './data';

export default function SplashScreen() {
  const [logoOpacity] = useState(() => new Animated.Value(0));
  const [logoScale] = useState(() => new Animated.Value(0.8));
  const [taglineOpacity] = useState(() => new Animated.Value(0));
  const [buttonsOpacity] = useState(() => new Animated.Value(0));

  useEffect(() => {
    // Sequential entrance animation
    Animated.sequence([
      Animated.delay(300),
      Animated.parallel([
        Animated.timing(logoOpacity, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.spring(logoScale, { toValue: 1, tension: 50, friction: 7, useNativeDriver: true }),
      ]),
      Animated.delay(200),
      Animated.timing(taglineOpacity, { toValue: 1, duration: 500, useNativeDriver: true }),
      Animated.delay(300),
      Animated.timing(buttonsOpacity, { toValue: 1, duration: 400, useNativeDriver: true }),
    ]).start();
  }, [logoOpacity, logoScale, taglineOpacity, buttonsOpacity]);

  const goToOnboarding = () => router.push('/(onboarding)/slide-1');
  const goToLogin = () => router.push('/(auth)/login');

  return (
    <LinearGradient colors={Gradients.splash} locations={[0, 0.55, 1]} style={styles.container}>
      <SafeAreaView style={styles.safe}>
        {/* Center: Logo & Tagline */}
        <View style={styles.center}>
          <Animated.View style={{ opacity: logoOpacity, transform: [{ scale: logoScale }] }}>
            {/* Decorative brand badge ring */}
            <View style={styles.outerHalo}>
              <View style={styles.glowRing}>
                <WegoLogo variant="brand" size="splash" />
              </View>
            </View>
          </Animated.View>

          <Animated.Text style={[styles.tagline, { opacity: taglineOpacity }]}>
            {SPLASH_CONTENT.tagline}
          </Animated.Text>
        </View>

        {/* Bottom CTA */}
        <Animated.View style={[styles.bottom, { opacity: buttonsOpacity }]}>
          <Pressable style={styles.primaryBtn} onPress={goToOnboarding}>
            <LinearGradient
              colors={['#1E293B', '#0F172A']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.primaryBtnGradient}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={styles.primaryBtnText}>Khởi đầu</Text>
                <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
              </View>
            </LinearGradient>
          </Pressable>

          <Pressable onPress={goToLogin}>
            <Text style={styles.loginLink}>
              Đã có tài khoản? <Text style={styles.loginLinkBold}>Đăng nhập</Text>
            </Text>
          </Pressable>

          {/* Decorative bottom dots */}
          <View style={styles.bottomDots}>
            {[0.3, 0.6, 1, 0.6, 0.3].map((op, i) => (
              <View key={i} style={[styles.decorDot, { opacity: op }]} />
            ))}
          </View>
        </Animated.View>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safe: {
    flex: 1,
    justifyContent: 'space-between',
    paddingBottom: Spacing.xl,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.lg,
  },
  outerHalo: {
    width: 152,
    height: 152,
    borderRadius: 76,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  glowRing: {
    width: 132,
    height: 132,
    borderRadius: 66,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#002B66',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.35,
    shadowRadius: 24,
    elevation: 12,
  },
  tagline: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: FontSize.md,
    fontWeight: '400',
    letterSpacing: 0.5,
    textAlign: 'center',
  },
  bottom: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.md,
    alignItems: 'center',
  },
  primaryBtn: {
    width: '100%',
    borderRadius: BorderRadius.full,
    overflow: 'hidden',
    ...Shadow.button,
  },
  primaryBtnGradient: {
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: BorderRadius.full,
  },
  primaryBtnText: {
    color: Colors.white,
    fontSize: FontSize.md,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  loginLink: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: FontSize.base,
  },
  loginLinkBold: {
    color: Colors.white,
    fontWeight: '700',
  },
  bottomDots: {
    flexDirection: 'row',
    gap: 6,
    marginTop: Spacing.xs,
  },
  decorDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.white,
  },
});
