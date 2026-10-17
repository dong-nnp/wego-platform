import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from '@/lib/navigation';
import { ImageBackground, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DotIndicator } from '@/components/DotIndicator';
import { WegoLogo } from '@/components/WegoLogo';
import { BorderRadius, Colors, FontSize, Shadow, Spacing } from '@/lib/theme';
import { SLIDE_1_CONTENT } from './data';

export default function Slide1() {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  const goNext = () => router.push('/(onboarding)/slide-2');
  const goSkip = () => router.push('/(auth)/login');

  return (
    <ImageBackground
      source={require('../../../../assets/images/onboarding-1.jpg')}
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
        <ScrollView contentContainerStyle={styles.slideScroll} showsVerticalScrollIndicator={false}>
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
              <View style={styles.badgeContainer}>
                <Ionicons
                  name="sparkles"
                  size={12}
                  color={themeColor('#FFFFFF')}
                  style={{ marginRight: 4 }}
                />
                <Text style={styles.badgeText}>AI POWER</Text>
              </View>
            </View>

            <Text style={styles.title}>{SLIDE_1_CONTENT.title}</Text>
            <Text style={styles.description}>{SLIDE_1_CONTENT.description}</Text>

            {/* Navigation row */}
            <View style={styles.navRow}>
              <DotIndicator total={3} current={0} variant="white" />
              <Pressable style={styles.nextBtn} onPress={goNext}>
                <LinearGradient
                  colors={['#1E293B', '#0F172A']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.nextBtnGradient}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={styles.nextBtnText}>Tiếp tục</Text>
                    <Ionicons name="arrow-forward" size={16} color={themeColor('#FFFFFF')} />
                  </View>
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </ImageBackground>
  );
}

const baseStyles = StyleSheet.create({
  slideScroll: { flexGrow: 1, justifyContent: 'space-between', gap: 24 },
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
  badgeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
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
