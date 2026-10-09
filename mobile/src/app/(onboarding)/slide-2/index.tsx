import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from '@/lib/navigation';
import { ImageBackground, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DotIndicator } from '@/components/DotIndicator';
import { WegoLogo } from '@/components/WegoLogo';
import { BorderRadius, Colors, FontSize, Shadow, Spacing } from '@/lib/theme';
import { SLIDE_2_CONTENT } from './data';

export default function Slide2() {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  const goNext = () => router.push('/(onboarding)/slide-3');
  const goSkip = () => router.push('/(auth)/login');

  return (
    <ImageBackground
      source={require('../../../../assets/images/onboarding-2.jpg')}
      style={styles.bg}
      resizeMode="cover"
    >
      <LinearGradient
        colors={['transparent', 'rgba(0,10,30,0.5)', 'rgba(0,10,30,0.96)']}
        locations={[0.25, 0.5, 1]}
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
            <Text style={styles.title}>{SLIDE_2_CONTENT.title}</Text>
            <Text style={styles.description}>{SLIDE_2_CONTENT.description}</Text>

            <View style={styles.navRow}>
              <DotIndicator total={3} current={1} variant="white" />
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
  bg: { flex: 1 },
  safe: { flex: 1, justifyContent: 'space-between' },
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
