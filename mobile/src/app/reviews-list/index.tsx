import { Ionicons } from '@expo/vector-icons';
import { router } from '@/lib/navigation';
import { useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BorderRadius, Colors, FontSize, Shadow, Spacing } from '@/lib/theme';
import { MOCK_SUMMARY, MOCK_DETAILED_REVIEWS, FILTER_TABS } from './data';

export default function ReviewsListScreen() {
  const [activeTab, setActiveTab] = useState('Mới nhất');

  return (
    <SafeAreaView style={styles.safe}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={20} color="#1E293B" />
        </Pressable>
        <Text style={styles.headerTitle}>Đánh giá</Text>
        <Pressable style={styles.menuBtn}>
          <Ionicons name="ellipsis-vertical" size={20} color="#1E293B" />
        </Pressable>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {/* Rating Summary Card */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryLeft}>
            <Text style={styles.averageRating}>{MOCK_SUMMARY.averageRating}</Text>
            <View style={styles.starsRow}>
              {[1, 2, 3, 4, 5].map((s) => (
                <Ionicons key={s} name="star" size={14} color="#F59E0B" />
              ))}
            </View>
            <Text style={styles.totalReviewsText}>{MOCK_SUMMARY.totalReviews}</Text>
          </View>

          <View style={styles.summaryRight}>
            {MOCK_SUMMARY.starsDistribution.map((dist) => (
              <View key={dist.star} style={styles.distRow}>
                <Text style={styles.distStarNum}>{dist.star}</Text>
                <View style={styles.distBarTrack}>
                  <View style={[styles.distBarActive, { width: `${dist.percentage}%` }]} />
                </View>
              </View>
            ))}
          </View>
        </View>

        {/* Filter Tabs */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.tabsScroll}
          contentContainerStyle={styles.tabsContainer}
        >
          {FILTER_TABS.map((tab) => (
            <Pressable
              key={tab}
              style={[styles.tabChip, activeTab === tab && styles.tabChipActive]}
              onPress={() => setActiveTab(tab)}
            >
              <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>
                {tab}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        {/* Reviews List */}
        <View style={styles.reviewsList}>
          {MOCK_DETAILED_REVIEWS.map((review) => (
            <View key={review.id} style={styles.reviewCard}>
              <View style={styles.reviewHeaderRow}>
                <Image source={{ uri: review.avatar }} style={styles.userAvatar} />
                <View style={styles.userInfo}>
                  <Text style={styles.userName}>{review.user}</Text>
                  <Text style={styles.reviewDate}>{review.date}</Text>
                </View>
                <View style={styles.ratingBadge}>
                  <Ionicons name="star" size={11} color="#F59E0B" style={{ marginRight: 3 }} />
                  <Text style={styles.ratingBadgeText}>{review.rating.toFixed(1)}</Text>
                </View>
              </View>

              <Text style={styles.reviewText}>{review.text}</Text>

              {/* Grid of Images */}
              {review.images && review.images.length > 0 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.imagesScroll}>
                  {review.images.map((img, idx) => (
                    <Image key={idx} source={{ uri: img }} style={styles.reviewImage} />
                  ))}
                </ScrollView>
              )}
            </View>
          ))}
        </View>
        <View style={{ height: Spacing.xl }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: Colors.separator,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.inputBg,
  },
  backIcon: { fontSize: 18, color: Colors.textPrimary, fontWeight: 'bold' },
  headerTitle: { fontSize: FontSize.md, fontWeight: '700', color: Colors.blue700 },
  menuBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuIcon: { fontSize: 20, color: Colors.textPrimary },
  scrollContent: {
    padding: Spacing.lg,
    gap: Spacing.lg,
  },
  summaryCard: {
    flexDirection: 'row',
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.separator,
    ...Shadow.card,
    gap: Spacing.lg,
  },
  summaryLeft: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  averageRating: {
    fontSize: 40,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  starsRow: {
    flexDirection: 'row',
    gap: 2,
  },
  summaryStar: {
    fontSize: 16,
    color: '#FBBF24',
  },
  totalReviewsText: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    marginTop: 4,
    fontWeight: '600',
  },
  summaryRight: {
    flex: 1.5,
    justifyContent: 'center',
    gap: 6,
  },
  distRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  distStarNum: {
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Colors.textMuted,
    width: 10,
  },
  distBarTrack: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#EFF6FF',
    overflow: 'hidden',
  },
  distBarActive: {
    height: '100%',
    backgroundColor: Colors.blue500,
    borderRadius: 3,
  },
  tabsScroll: {
    maxHeight: 50,
  },
  tabsContainer: {
    gap: Spacing.sm,
  },
  tabChip: {
    backgroundColor: Colors.white,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: Colors.blue100,
    ...Shadow.card,
  },
  tabChipActive: {
    backgroundColor: Colors.blue500,
    borderColor: Colors.blue500,
  },
  tabText: {
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  tabTextActive: {
    color: Colors.white,
  },
  reviewsList: {
    gap: Spacing.md,
  },
  reviewCard: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    gap: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.separator,
    ...Shadow.card,
  },
  reviewHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  userAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  userInfo: {
    flex: 1,
    gap: 2,
  },
  userName: {
    fontSize: FontSize.sm + 1,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  reviewDate: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
  },
  ratingBadge: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  ratingBadgeText: {
    color: Colors.blue600,
    fontWeight: '700',
    fontSize: FontSize.xs,
  },
  reviewText: {
    fontSize: FontSize.sm,
    color: Colors.textMuted,
    lineHeight: 20,
  },
  imagesScroll: {
    marginTop: Spacing.xs,
  },
  reviewImage: {
    width: 120,
    height: 80,
    borderRadius: BorderRadius.md,
    marginRight: Spacing.sm,
  },
});
