import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { ImageBackground, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DotIndicator } from '@/components/DotIndicator';
import { WegoLogo } from '@/components/WegoLogo';
import { BorderRadius, Colors, FontSize, Shadow, Spacing } from '@/lib/theme';

export default function Slide1() {
  const goNext = () => router.push('/(onboarding)/slide-2');
  const goSkip = () => router.push('/(auth)/login');

  return (
    <ImageBackground
      source={require('../../../assets/images/onboarding-1.png')}
      style={styles.bg}
      resizeMode="cover"
    >
      {/* Dark overlay gradient from bottom */}
      <LinearGradient
        colors={['transparent', 'rgba(0,10,30,0.6)', 'rgba(0,10,30,0.97)']}
        locations={[0.2, 0.55, 1]}
        style={StyleSheet.absoluteFill}
      />

      <SafeAreaView style={styles.safe}>
        {/* Top bar */}
        <View style={styles.topBar}>
          <WegoLogo variant="white" size="md" />
          <Pressable onPress={goSkip} style={styles.skipBtn}>
            <Text style={styles.skipText}>Bỏ qua</Text>
          </Pressable>
        </View>

        {/* Bottom content */}
        <View style={styles.content}>
          {/* AI Power badge */}
          <View style={styles.badge}>
            <LinearGradient
              colors={['#3079BE', '#9333EA']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.badgeGradient}
            >
              <Text style={styles.badgeText}>✦ AI POWER</Text>
            </LinearGradient>
          </View>

          <Text style={styles.title}>Gợi ý điểm đến{'\n'}thông minh</Text>
          <Text style={styles.description}>
            Sử dụng AI để tìm kiếm những địa điểm du lịch hoàn hảo nhất dành riêng cho bạn.
          </Text>

          {/* Navigation row */}
          <View style={styles.navRow}>
            <DotIndicator total={3} current={0} variant="white" />
            <Pressable style={styles.nextBtn} onPress={goNext}>
              <LinearGradient
                colors={['#3079BE', '#0060A9']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.nextBtnGradient}
              >
                <Text style={styles.nextBtnText}>Tiếp tục →</Text>
              </LinearGradient>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  bg: {
    flex: 1,
  },
  safe: {
    flex: 1,
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
  },
  skipBtn: {
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.md,
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  skipText: {
    color: Colors.white,
    fontSize: FontSize.sm,
    fontWeight: '500',
  },
  content: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.xl,
    gap: Spacing.md,
  },
  badge: {
    alignSelf: 'flex-start',
  },
  badgeGradient: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
  },
  badgeText: {
    color: Colors.white,
    fontSize: FontSize.xs,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  title: {
    color: Colors.white,
    fontSize: FontSize.xxl,
    fontWeight: '800',
    lineHeight: 40,
  },
  description: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: FontSize.base,
    lineHeight: 22,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.sm,
  },
  nextBtn: {
    borderRadius: BorderRadius.full,
    overflow: 'hidden',
    ...Shadow.button,
  },
  nextBtnGradient: {
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.full,
  },
  nextBtnText: {
    color: Colors.white,
    fontSize: FontSize.base,
    fontWeight: '700',
  },
});
