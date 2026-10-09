import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import { Ionicons } from '@expo/vector-icons';
import { router } from '@/lib/navigation';
import { useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BorderRadius, Colors, FontSize, Shadow, Spacing } from '@/lib/theme';

export default function ReviewSuccessScreen() {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  const params = useLocalSearchParams<{
    googlePlaceId?: string;
    placeName?: string;
  }>();

  const handleGoHome = () => {
    router.replace('/(main)/home' as any);
  };

  const handleBackToPlace = () => {
    if (params.googlePlaceId) {
      router.replace({
        pathname: '/place-detail',
        params: { id: params.googlePlaceId },
      } as any);
    } else {
      router.replace('/(main)/search' as any);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        {/* Large Checkmark Icon */}
        <View style={styles.checkmarkOuter}>
          <View style={styles.checkmarkInner}>
            <Ionicons name="checkmark" size={36} color={themeColor('#FFFFFF')} />
          </View>
        </View>

        {/* Text descriptions */}
        <View style={styles.textContainer}>
          <Text style={styles.successTitle}>Đăng đánh giá thành công!</Text>
          <Text style={styles.successDesc}>
            {params.placeName
              ? `Cảm ơn bạn đã chia sẻ trải nghiệm về "${params.placeName}". Đánh giá của bạn giúp cộng đồng WEGO có những chuyến đi tuyệt vời hơn.`
              : 'Cảm ơn bạn đã chia sẻ trải nghiệm với cộng đồng WEGO. Đánh giá của bạn giúp mọi người có những chuyến đi tuyệt vời hơn.'}
          </Text>
        </View>

        {/* Success Card */}
        <View style={styles.rewardCard}>
          <View style={styles.rewardIconWrapper}>
            <Ionicons name="sparkles" size={24} color={themeColor('#0060A9')} />
          </View>
          <View style={styles.rewardTextInfo}>
            <Text style={styles.rewardPoints}>Ghi nhận đóng góp</Text>
            <Text style={styles.rewardRankUp}>
              Đánh giá của bạn đã được xuất bản và hiển thị công khai trên ứng dụng.
            </Text>
          </View>
        </View>

        {/* Navigation CTAs */}
        <View style={styles.btnSection}>
          {params.googlePlaceId ? (
            <>
              <Pressable style={styles.primaryBtn} onPress={handleBackToPlace}>
                <Ionicons
                  name="location-outline"
                  size={18}
                  color={themeColor('#FFFFFF')}
                  style={{ marginRight: 6 }}
                />
                <Text style={styles.primaryBtnText}>Xem lại địa điểm</Text>
              </Pressable>

              <Pressable style={styles.linkBtn} onPress={handleGoHome}>
                <Text style={styles.linkBtnText}>Quay lại trang chính</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Pressable style={styles.primaryBtn} onPress={handleGoHome}>
                <Text style={styles.primaryBtnText}>Quay lại trang chính</Text>
              </Pressable>

              <Pressable style={styles.linkBtn} onPress={handleBackToPlace}>
                <Text style={styles.linkBtnText}>Tiếp tục khám phá địa điểm</Text>
              </Pressable>
            </>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.lg + 8,
    gap: Spacing.xl,
  },
  checkmarkOuter: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadow.card,
  },
  checkmarkInner: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: '#0060A9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  textContainer: {
    alignItems: 'center',
    gap: Spacing.sm,
  },
  successTitle: {
    fontSize: FontSize.lg + 2,
    fontWeight: '800',
    color: '#0058A8',
    textAlign: 'center',
  },
  successDesc: {
    fontSize: FontSize.sm,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 22,
    paddingHorizontal: Spacing.sm,
  },
  rewardCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    gap: Spacing.md,
    width: '100%',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...Shadow.card,
  },
  rewardIconWrapper: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rewardTextInfo: {
    flex: 1,
    gap: 2,
  },
  rewardPoints: {
    fontSize: FontSize.sm + 1,
    fontWeight: '800',
    color: '#0060A9',
  },
  rewardRankUp: {
    fontSize: FontSize.xs,
    color: '#64748B',
    lineHeight: 16,
  },
  btnSection: {
    width: '100%',
    gap: Spacing.md,
    marginTop: Spacing.md,
  },
  primaryBtn: {
    height: 48,
    backgroundColor: '#0060A9',
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadow.button,
  },
  primaryBtnText: {
    color: Colors.white,
    fontSize: FontSize.base,
    fontWeight: '700',
  },
  linkBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.sm,
  },
  linkBtnText: {
    color: '#0060A9',
    fontSize: FontSize.base - 1,
    fontWeight: '700',
  },
});
