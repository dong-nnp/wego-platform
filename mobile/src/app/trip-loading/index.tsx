import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from '@/lib/navigation';
import { BorderRadius, FontSize, Spacing } from '@/lib/theme';
import { AI_LOADING_STEPS } from './data';

export default function TripLoadingScreen() {
  const params = useLocalSearchParams<{
    destination?: string;
    peopleCount?: string;
    days?: string;
    budget?: string;
  }>();

  const destination = params.destination || 'Đà Lạt';
  const [currentStepIndex, setCurrentStepIndex] = useState(0);

  const pulseAnim = useRef(new Animated.Value(1)).current;
  const rotateAnim = useRef(new Animated.Value(0)).current;
  const progressAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Pulse animation for AI icon
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.15,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    ).start();

    // Rotation animation for outer halo
    Animated.loop(
      Animated.timing(rotateAnim, {
        toValue: 1,
        duration: 4000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    ).start();

    // Progress bar animation (0% to 100% in 2.6s)
    Animated.timing(progressAnim, {
      toValue: 100,
      duration: 2600,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    }).start();

    // Step sequence timers
    const t1 = setTimeout(() => setCurrentStepIndex(1), 700);
    const t2 = setTimeout(() => setCurrentStepIndex(2), 1400);
    const t3 = setTimeout(() => setCurrentStepIndex(3), 2100);
    const tFinish = setTimeout(() => {
      router.replace({
        pathname: '/ai-proposal' as any,
        params: {
          destination,
          peopleCount: params.peopleCount || '2',
          days: params.days || '1',
          budget: params.budget || '1.200.000đ',
        },
      });
    }, 2800);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(tFinish);
    };
  }, []);

  const spin = rotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
  });

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.content}>
        {/* Glowing Center AI Hub */}
        <View style={styles.hubContainer}>
          <Animated.View
            style={[
              styles.outerGlowCircle,
              {
                transform: [{ rotate: spin }],
              },
            ]}
          >
            <LinearGradient
              colors={[
                'rgba(0, 96, 169, 0.25)',
                'rgba(56, 189, 248, 0.05)',
                'rgba(0, 96, 169, 0.2)',
              ]}
              style={styles.outerGlowGradient}
            />
          </Animated.View>

          <Animated.View
            style={[
              styles.iconWrapper,
              {
                transform: [{ scale: pulseAnim }],
              },
            ]}
          >
            <LinearGradient
              colors={['#0060A9', '#0284C7', '#38BDF8']}
              style={styles.iconGradient}
            >
              <Ionicons name="sparkles" size={42} color="#FFFFFF" />
            </LinearGradient>
          </Animated.View>
        </View>

        {/* Title & Destination */}
        <Text style={styles.mainTitle}>AI đang thiết kế chuyến đi</Text>
        <Text style={styles.subTitle}>
          Tối ưu hóa lịch trình khám phá{' '}
          <Text style={styles.destHighlight}>{destination}</Text> dành riêng cho bạn
        </Text>

        {/* Progress Bar */}
        <View style={styles.progressBarBg}>
          <Animated.View
            style={[
              styles.progressBarFill,
              {
                width: progressWidth,
              },
            ]}
          />
        </View>

        {/* Step by Step Status Cards */}
        <View style={styles.stepsContainer}>
          {AI_LOADING_STEPS.map((step, index) => {
            const isDone = index < currentStepIndex;
            const isCurrent = index === currentStepIndex;

            return (
              <View
                key={index}
                style={[
                  styles.stepItem,
                  isCurrent && styles.stepItemActive,
                  isDone && styles.stepItemDone,
                ]}
              >
                <View
                  style={[
                    styles.stepIconCircle,
                    isCurrent && styles.stepIconCircleActive,
                    isDone && styles.stepIconCircleDone,
                  ]}
                >
                  {isDone ? (
                    <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                  ) : (
                    <Ionicons
                      name={step.icon}
                      size={16}
                      color={isCurrent ? '#0060A9' : '#94A3B8'}
                    />
                  )}
                </View>

                <View style={styles.stepTextContent}>
                  <Text
                    style={[
                      styles.stepTitle,
                      isCurrent && styles.stepTitleActive,
                      isDone && styles.stepTitleDone,
                    ]}
                  >
                    {step.title}
                  </Text>
                  <Text style={styles.stepSubtitle} numberOfLines={1}>
                    {step.subtitle}
                  </Text>
                </View>

                {isCurrent && (
                  <View style={styles.loadingDotContainer}>
                    <View style={styles.pulsingDot} />
                  </View>
                )}
              </View>
            );
          })}
        </View>

        {/* Bottom Tip Badge */}
        <View style={styles.bottomTipContainer}>
          <Ionicons name="bulb-outline" size={16} color="#0060A9" />
          <Text style={styles.bottomTipText}>
            WeGo AI đang cân đối ngân sách và gợi ý các điểm đến phù hợp nhất.
          </Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F0F6FF',
  },
  content: {
    flex: 1,
    paddingHorizontal: Spacing.lg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  hubContainer: {
    width: 140,
    height: 140,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.lg,
    position: 'relative',
  },
  outerGlowCircle: {
    position: 'absolute',
    width: 130,
    height: 130,
    borderRadius: 65,
    overflow: 'hidden',
  },
  outerGlowGradient: {
    flex: 1,
    borderRadius: 65,
    borderWidth: 2,
    borderColor: 'rgba(0, 96, 169, 0.3)',
    borderStyle: 'dashed',
  },
  iconWrapper: {
    width: 84,
    height: 84,
    borderRadius: 42,
    shadowColor: '#0060A9',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 18,
    elevation: 10,
  },
  iconGradient: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mainTitle: {
    fontSize: FontSize.xl - 2,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
    marginBottom: 6,
  },
  subTitle: {
    fontSize: FontSize.sm + 1,
    color: '#64748B',
    textAlign: 'center',
    marginBottom: Spacing.lg,
    lineHeight: 20,
    paddingHorizontal: Spacing.md,
  },
  destHighlight: {
    fontWeight: '700',
    color: '#0060A9',
  },
  progressBarBg: {
    width: '100%',
    height: 6,
    backgroundColor: '#DBEAFE',
    borderRadius: 3,
    overflow: 'hidden',
    marginBottom: Spacing.xl,
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#0060A9',
    borderRadius: 3,
  },
  stepsContainer: {
    width: '100%',
    gap: 10,
    marginBottom: Spacing.xl,
  },
  stepItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    opacity: 0.6,
  },
  stepItemActive: {
    opacity: 1,
    borderColor: '#93C5FD',
    backgroundColor: '#F8FAFC',
    transform: [{ scale: 1.02 }],
    shadowColor: '#0060A9',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  stepItemDone: {
    opacity: 0.9,
    borderColor: '#BBF7D0',
    backgroundColor: '#FFFFFF',
  },
  stepIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  stepIconCircleActive: {
    backgroundColor: '#DBEAFE',
  },
  stepIconCircleDone: {
    backgroundColor: '#16A34A',
  },
  stepTextContent: {
    flex: 1,
  },
  stepTitle: {
    fontSize: FontSize.sm + 0.5,
    fontWeight: '600',
    color: '#475569',
  },
  stepTitleActive: {
    color: '#0060A9',
    fontWeight: '700',
  },
  stepTitleDone: {
    color: '#0F172A',
  },
  stepSubtitle: {
    fontSize: FontSize.xs,
    color: '#94A3B8',
    marginTop: 2,
  },
  loadingDotContainer: {
    paddingHorizontal: 6,
  },
  pulsingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#0060A9',
  },
  bottomTipContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E0F2FE',
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    borderRadius: BorderRadius.full,
    gap: 8,
    maxWidth: '96%',
  },
  bottomTipText: {
    fontSize: FontSize.xs,
    color: '#0369A1',
    fontWeight: '500',
    flex: 1,
  },
});
