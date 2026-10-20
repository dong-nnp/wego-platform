import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  AppState,
  type AppStateStatus,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from '@/lib/navigation';
import { BorderRadius, FontSize, Spacing } from '@/lib/theme';
import { tripsApi } from '@/features/trips/api/trips.api';
import { toast } from '@/components/ui/Toast';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { AI_LOADING_STEPS } from './data';

export default function TripLoadingScreen() {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  const params = useLocalSearchParams<{
    tripId?: string;
    destination?: string;
    peopleCount?: string;
    days?: string;
    budget?: string;
    transport?: string;
    companion?: string;
    interests?: string;
    startDate?: string;
    selectedPlaceIds?: string;
  }>();

  const destination = params.destination || 'Điểm đến của bạn';
  const tripId = params.tripId ? Number(params.tripId) : undefined;
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [showConnectionModal, setShowConnectionModal] = useState(false);

  const pulseAnim = useRef(new Animated.Value(1)).current;
  const rotateAnim = useRef(new Animated.Value(0)).current;
  const progressAnim = useRef(new Animated.Value(0)).current;

  const hasNavigatedRef = useRef(false);
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);
  const paramsRef = useRef(params);
  paramsRef.current = params;

  // 1. Loop animations for AI icon and glowing halo (mount once)
  useEffect(() => {
    const pulseLoop = Animated.loop(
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
      ]),
    );
    pulseLoop.start();

    const rotateLoop = Animated.loop(
      Animated.timing(rotateAnim, {
        toValue: 1,
        duration: 4000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    rotateLoop.start();

    return () => {
      pulseLoop.stop();
      rotateLoop.stop();
    };
  }, [pulseAnim, rotateAnim]);

  // 2. Smooth progress bar animation towards 85% while waiting for backend
  useEffect(() => {
    const progressAnimation = Animated.timing(progressAnim, {
      toValue: 85,
      duration: 12000,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    });
    progressAnimation.start();

    return () => {
      progressAnimation.stop();
    };
  }, [progressAnim]);

  // 3. Step sequence progression (UI visual feedback)
  useEffect(() => {
    const t1 = setTimeout(() => setCurrentStepIndex((prev: number) => Math.max(prev, 1)), 1500);
    const t2 = setTimeout(() => setCurrentStepIndex((prev: number) => Math.max(prev, 2)), 3500);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);


  // 4. Polling backend for trip generation status (Recursive setTimeout + AppState)
  useEffect(() => {
    if (!tripId || isNaN(tripId)) {
      console.warn('[trip-loading] No valid tripId provided, returning to trip list');
      const fallbackTimer = setTimeout(() => {
        if (!hasNavigatedRef.current) {
          hasNavigatedRef.current = true;
          router.replace('/(main)/trip' as any);
        }
      }, 1200);
      return () => clearTimeout(fallbackTimer);
    }

    let isMounted = true;
    let consecutiveErrors = 0;
    const startTime = Date.now();
    const maxElapsedMs = 180_000; // 180s = 3 minutes

    const getPollInterval = (elapsedMs: number) => {
      if (elapsedMs < 20_000) return 2000;
      if (elapsedMs < 60_000) return 3000;
      return 5000;
    };

    const navigateToDetail = () => {
      if (hasNavigatedRef.current) return;
      hasNavigatedRef.current = true;

      if (pollTimerRef.current) {
        clearTimeout(pollTimerRef.current);
        pollTimerRef.current = null;
      }

      setCurrentStepIndex(3);

      Animated.timing(progressAnim, {
        toValue: 100,
        duration: 400,
        easing: Easing.ease,
        useNativeDriver: false,
      }).start(({ finished }) => {
        if (!isMounted || !finished) return;
        const p = paramsRef.current;
        router.replace({
          pathname: '/trip-plan-detail' as any,
          params: {
            id: String(tripId),
            destination: p.destination || destination,
            peopleCount: p.peopleCount || '',
            days: p.days || '',
            budget: p.budget || '',
            transport: p.transport || '',
            companion: p.companion || '',
            interests: p.interests || '',
          },
        });
      });
    };

    const checkStatus = async () => {
      if (!isMounted || hasNavigatedRef.current) return;

      const elapsedMs = Date.now() - startTime;
      if (elapsedMs >= maxElapsedMs) {
        hasNavigatedRef.current = true;
        // Quá 180s theo dõi trên màn hình loading: thông báo trung tính khách quan
        // TUYỆT ĐỐI KHÔNG gọi deleteTrip (backend vẫn quản lý vòng đời độc lập)
        toast.info(
          'WEGO chưa nhận được kết quả cuối cùng. Bạn có thể kiểm tra trạng thái trong mục Chuyến đi.',
          'Đang xử lý',
        );
        router.replace('/(main)/trip' as any);
        return;
      }

      try {
        const res = await tripsApi.getGenerateTripStatus(tripId);
        if (!isMounted || hasNavigatedRef.current) return;

        consecutiveErrors = 0;
        const status = (res?.status || (res as any)?.data?.status || '').toUpperCase();

        if (
          status === 'DRAFT' ||
          status === 'CONFIRMED' ||
          status === 'PLANNING' ||
          status === 'COMPLETED'
        ) {
          navigateToDetail();
          return;
        } else if (status === 'GENERATION_FAILED') {
          hasNavigatedRef.current = true;
          // Backend đã hoàn lại credit trong transaction nguyên tử
          toast.error(
            'Hệ thống AI gặp sự cố kết nối tạm thời. Lượt tạo đã được hoàn lại và thông tin đã được giữ để bạn thử lại.',
            'Tạo chuyến đi chưa thành công',
          );
          const p = paramsRef.current;
          router.replace({
            pathname: '/(main)/trip' as any,
            params: {
              view: 'create',
              failed: '1',
              failReason:
                'Hệ thống AI gặp sự cố kết nối hoặc quá tải tạm thời. WEGO đã tự động hoàn lại 1 lượt tạo vào tài khoản của bạn.',
              destination: p.destination || destination,
              days: p.days || '',
              budget: p.budget || '',
              numberOfPeople: p.peopleCount || '',
              travelCompanion: p.companion || '',
              interests: p.interests || '',
              startDate: p.startDate || '',
              selectedPlaceIds: p.selectedPlaceIds || '',
            },
          });
          return;
        }
      } catch (err: any) {
        if (!isMounted || hasNavigatedRef.current) return;
        consecutiveErrors++;
        const errMsg = err?.message || String(err);
        console.warn(`[trip-loading] Polling error (#${consecutiveErrors}):`, errMsg);

        // Terminal errors: 404 or 403
        if (
          err?.status === 404 ||
          err?.status === 403 ||
          errMsg.includes('404') ||
          errMsg.includes('403')
        ) {
          hasNavigatedRef.current = true;
          toast.warning(
            errMsg.includes('403')
              ? 'Bạn không có quyền truy cập chuyến đi này.'
              : 'Không tìm thấy thông tin chuyến đi.',
          );
          router.replace('/(main)/trip' as any);
          return;
        }

        // If 6 consecutive errors (lost network)
        if (consecutiveErrors >= 6) {
          setShowConnectionModal(true);
        }
      }

      // Recursive scheduling: chỉ lập lịch cho lượt poll tiếp theo sau khi lượt hiện tại kết thúc
      if (isMounted && !hasNavigatedRef.current) {
        const nextDelay = getPollInterval(Date.now() - startTime);
        pollTimerRef.current = setTimeout(checkStatus, nextDelay);
      }
    };

    // First check after 800ms
    pollTimerRef.current = setTimeout(checkStatus, 800);

    // AppState listener: Pause khi background, check ngay khi active
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (
        appStateRef.current.match(/inactive|background/) &&
        nextState === 'active' &&
        isMounted &&
        !hasNavigatedRef.current
      ) {
        // App quay lại active: Hủy timer cũ và check ngay lập tức
        if (pollTimerRef.current) clearTimeout(pollTimerRef.current);
        checkStatus();
      }
      appStateRef.current = nextState;
    });

    return () => {
      isMounted = false;
      if (pollTimerRef.current) clearTimeout(pollTimerRef.current);
      appStateSub.remove();
    };
  }, [tripId, destination, progressAnim]);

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
      {/* Top Header Bar: Khám phá tiếp */}
      <View style={styles.topBar}>
        <Pressable
          style={styles.backButton}
          onPress={() => {
            if (pollTimerRef.current) {
              clearTimeout(pollTimerRef.current);
              pollTimerRef.current = null;
            }
            router.replace('/(main)/trip' as any);
          }}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Ionicons name="chevron-back" size={18} color="#0060A9" />
          <Text style={styles.backButtonText}>Khám phá tiếp</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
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
            <LinearGradient colors={['#0060A9', '#0284C7', '#38BDF8']} style={styles.iconGradient}>
              <Ionicons name="sparkles" size={42} color={themeColor('#FFFFFF')} />
            </LinearGradient>
          </Animated.View>
        </View>

        {/* Title & Destination */}
        <Text style={styles.mainTitle}>AI đang thiết kế chuyến đi</Text>
        <Text style={styles.subTitle}>
          Tối ưu hóa lịch trình khám phá <Text style={styles.destHighlight}>{destination}</Text>{' '}
          dành riêng cho bạn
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
                    <Ionicons name="checkmark" size={16} color={themeColor('#FFFFFF')} />
                  ) : (
                    <Ionicons
                      name={step.icon}
                      size={16}
                      color={themeColor(isCurrent ? '#0060A9' : '#94A3B8')}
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

        {/* Thông báo trấn an tự do rời màn hình */}
        <View style={styles.reassuranceBanner}>
          <Ionicons name="sparkles" size={18} color="#0060A9" style={{ marginTop: 2 }} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.reassuranceTitle}>
              Bạn có thể tự do rời màn hình này
            </Text>
            <Text style={styles.reassuranceDesc}>
              AI vẫn tiếp tục tạo lịch trình trong nền. Bạn có thể theo dõi tiến độ bất kỳ lúc nào tại mục <Text style={{ fontWeight: '700' }}>Chuyến đi</Text>.
            </Text>
          </View>
        </View>

        {/* Bottom Tip Badge */}
        <View style={styles.bottomTipContainer}>
          <Ionicons name="bulb-outline" size={16} color={themeColor('#0060A9')} />
          <Text style={styles.bottomTipText}>
            WeGo AI đang cân đối ngân sách và gợi ý các điểm đến phù hợp nhất.
          </Text>
        </View>
      </ScrollView>

      <ConfirmModal
        visible={showConnectionModal}
        title="Mất kết nối máy chủ"
        message="Không thể kiểm tra trạng thái chuyến đi. Bạn có thể xem lại trong mục Chuyến đi."
        variant="warning"
        icon="cloud-offline-outline"
        confirmText="Mục Chuyến đi"
        cancelText="Thử lại"
        onConfirm={() => {
          setShowConnectionModal(false);
          hasNavigatedRef.current = true;
          router.replace('/(main)/trip' as any);
        }}
        onCancel={() => {
          setShowConnectionModal(false);
        }}
      />
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F0F6FF',
  },
  content: {
    flexGrow: 1,
    paddingVertical: 24,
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
  topBar: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: BorderRadius.full,
    backgroundColor: '#F0F9FF',
    borderWidth: 1,
    borderColor: '#BAE6FD',
  },
  backButtonText: {
    fontSize: FontSize.xs + 1,
    fontWeight: '700',
    color: '#0060A9',
  },
  reassuranceBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#F0F9FF',
    borderRadius: BorderRadius.md,
    paddingVertical: 12,
    paddingHorizontal: Spacing.md,
    borderWidth: 1,
    borderColor: '#BAE6FD',
    marginBottom: Spacing.lg,
    width: '100%',
  },
  reassuranceTitle: {
    fontSize: FontSize.xs + 1,
    fontWeight: '700',
    color: '#0369A1',
  },
  reassuranceDesc: {
    fontSize: FontSize.xs,
    color: '#0284C7',
    lineHeight: 18,
  },
});
