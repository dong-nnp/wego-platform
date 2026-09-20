import { Ionicons } from '@expo/vector-icons';
import { router } from '@/lib/navigation';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BorderRadius, Colors, FontSize, Shadow, Spacing } from '@/lib/theme';
import { MOCK_REWARD_INFO } from './data';

export default function ReviewSuccessScreen() {
  const handleGoHome = () => {
    router.replace('/home');
  };

  const handleSeeReviews = () => {
    router.push('/reviews-list');
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        {/* Large Checkmark Icon */}
        <View style={styles.checkmarkOuter}>
          <View style={styles.checkmarkInner}>
            <Ionicons name="checkmark" size={36} color="#FFFFFF" />
          </View>
        </View>

        {/* Text descriptions */}
        <View style={styles.textContainer}>
          <Text style={styles.successTitle}>Đăng đánh giá thành công!</Text>
          <Text style={styles.successDesc}>
            Cảm ơn bạn đã chia sẻ trải nghiệm với cộng đồng WEGO. Đánh giá của bạn giúp mọi người có những chuyến đi tuyệt vời hơn.
          </Text>
        </View>

        {/* Reward Card */}
        <View style={styles.rewardCard}>
          <View style={styles.rewardIconWrapper}>
            <Ionicons name="ribbon-outline" size={24} color="#1E293B" />
          </View>
          <View style={styles.rewardTextInfo}>
            <Text style={styles.rewardPoints}>{MOCK_REWARD_INFO.points}</Text>
            <Text style={styles.rewardRankUp}>{MOCK_REWARD_INFO.rankUpText}</Text>
          </View>
        </View>

        {/* Navigation CTAs */}
        <View style={styles.btnSection}>
          <Pressable style={styles.primaryBtn} onPress={handleGoHome}>
            <Text style={styles.primaryBtnText}>Quay lại trang chính</Text>
          </Pressable>

          <Pressable style={styles.linkBtn} onPress={handleSeeReviews}>
            <Text style={styles.linkBtnText}>Xem đánh giá của bạn</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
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
    backgroundColor: Colors.blue500,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkmarkIcon: {
    fontSize: 48,
    color: Colors.white,
    fontWeight: 'bold',
  },
  textContainer: {
    alignItems: 'center',
    gap: Spacing.sm,
  },
  successTitle: {
    fontSize: FontSize.lg + 2,
    fontWeight: '800',
    color: Colors.blue700,
    textAlign: 'center',
  },
  successDesc: {
    fontSize: FontSize.sm + 1,
    color: Colors.textMuted,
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
    borderColor: Colors.separator,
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
  rewardIcon: {
    fontSize: 22,
  },
  rewardTextInfo: {
    flex: 1,
    gap: 2,
  },
  rewardPoints: {
    fontSize: FontSize.base,
    fontWeight: '800',
    color: Colors.blue600,
  },
  rewardRankUp: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  btnSection: {
    width: '100%',
    gap: Spacing.md,
    marginTop: Spacing.md,
  },
  primaryBtn: {
    height: 48,
    backgroundColor: Colors.blue500,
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
    color: Colors.blue500,
    fontSize: FontSize.base - 1,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
});
