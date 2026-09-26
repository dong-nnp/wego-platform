import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { reviewsApi } from '@/features/reviews/api/reviews.api';
import { router } from '@/lib/navigation';
import { BorderRadius, Colors, FontSize, Spacing } from '@/lib/theme';
import type { ReviewItem } from '@/lib/types/api.types';
import { FILTER_TABS } from './data';

export default function ReviewsListScreen() {
  const params = useLocalSearchParams<{
    googlePlaceId?: string;
    placeId?: string;
    name?: string;
  }>();

  const googlePlaceId = params.googlePlaceId || params.placeId || '';
  const placeName = params.name || 'Địa điểm';

  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState('Mới nhất');

  const fetchReviews = useCallback(async () => {
    if (!googlePlaceId) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const res = await reviewsApi.getReviews(googlePlaceId, 1, 30);
      setReviews(res.data || []);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Không thể tải danh sách đánh giá.');
    } finally {
      setLoading(false);
    }
  }, [googlePlaceId]);

  useEffect(() => {
    fetchReviews();
  }, [fetchReviews]);

  // Calculate real average rating and distribution
  const totalCount = reviews.length;
  const averageRating =
    totalCount > 0
      ? (reviews.reduce((sum, r) => sum + r.rating, 0) / totalCount).toFixed(1)
      : '0.0';

  const starCounts = [5, 4, 3, 2, 1].map((star) => {
    const count = reviews.filter((r) => Math.round(r.rating) === star).length;
    const percentage = totalCount > 0 ? Math.round((count / totalCount) * 100) : 0;
    return { star, percentage };
  });

  const filteredReviews = reviews.filter((r) => {
    if (activeTab === 'Đánh giá cao') return r.rating >= 4;
    if (activeTab === 'Có hình ảnh') return r.photos && r.photos.length > 0;
    return true; // 'Mới nhất'
  });

  return (
    <SafeAreaView style={styles.safe}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={20} color="#1E293B" />
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>
          Đánh giá ({totalCount})
        </Text>
        <Pressable
          style={styles.writeBtn}
          onPress={() =>
            router.push({
              pathname: '/write-review' as any,
              params: { googlePlaceId, name: placeName },
            })
          }
        >
          <Ionicons name="create-outline" size={20} color="#0060A9" />
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Rating Summary Card */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryLeft}>
            <Text style={styles.averageRating}>{averageRating}</Text>
            <View style={styles.starsRow}>
              {[1, 2, 3, 4, 5].map((s) => (
                <Ionicons
                  key={s}
                  name={s <= Math.round(Number(averageRating)) ? 'star' : 'star-outline'}
                  size={14}
                  color="#F59E0B"
                />
              ))}
            </View>
            <Text style={styles.totalReviewsText}>{totalCount} đánh giá</Text>
          </View>

          <View style={styles.summaryRight}>
            {starCounts.map((dist) => (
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
          {loading ? (
            <View style={styles.centerContainer}>
              <ActivityIndicator size="small" color="#0060A9" />
              <Text style={styles.loadingText}>Đang tải đánh giá...</Text>
            </View>
          ) : error ? (
            <View style={styles.centerContainer}>
              <Ionicons name="alert-circle-outline" size={36} color="#EF4444" />
              <Text style={styles.errorText}>{error}</Text>
              <Pressable style={styles.retryBtn} onPress={fetchReviews}>
                <Text style={styles.retryBtnText}>Thử lại</Text>
              </Pressable>
            </View>
          ) : filteredReviews.length === 0 ? (
            <View style={styles.centerContainer}>
              <Ionicons name="chatbubbles-outline" size={48} color="#CBD5E1" />
              <Text style={styles.emptyTitle}>Chưa có đánh giá nào</Text>
              <Text style={styles.emptySubtitle}>
                Hãy chia sẻ trải nghiệm đầu tiên của bạn về {placeName}!
              </Text>
              <Pressable
                style={styles.writeFirstBtn}
                onPress={() =>
                  router.push({
                    pathname: '/write-review' as any,
                    params: { googlePlaceId, name: placeName },
                  })
                }
              >
                <Text style={styles.writeFirstBtnText}>Viết đánh giá ngay</Text>
              </Pressable>
            </View>
          ) : (
            filteredReviews.map((review) => (
              <View key={review.id} style={styles.reviewCard}>
                <View style={styles.reviewHeaderRow}>
                  {review.user?.avatarUrl ? (
                    <Image source={{ uri: review.user.avatarUrl }} style={styles.userAvatar} />
                  ) : (
                    <View style={[styles.userAvatar, styles.avatarPlaceholder]}>
                      <Text style={styles.avatarLetter}>
                        {review.user?.fullName?.charAt(0) || 'U'}
                      </Text>
                    </View>
                  )}
                  <View style={styles.userInfo}>
                    <Text style={styles.userName}>{review.user?.fullName || 'Người dùng WeGo'}</Text>
                    <Text style={styles.reviewDate}>
                      {new Date(review.createdAt).toLocaleDateString('vi-VN')}
                    </Text>
                  </View>
                  <View style={styles.ratingBadge}>
                    <Ionicons name="star" size={11} color="#F59E0B" style={{ marginRight: 3 }} />
                    <Text style={styles.ratingBadgeText}>{review.rating.toFixed(1)}</Text>
                  </View>
                </View>

                {review.content ? (
                  <Text style={styles.reviewText}>{review.content}</Text>
                ) : null}

                {/* Grid of Images */}
                {review.photos && review.photos.length > 0 && (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.imagesScroll}
                  >
                    {review.photos.map((photo, idx) => (
                      <Image
                        key={photo.id || idx}
                        source={{ uri: photo.photoUrl }}
                        style={styles.reviewImage}
                      />
                    ))}
                  </ScrollView>
                )}
              </View>
            ))
          )}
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
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: FontSize.md,
    fontWeight: '700',
    color: '#0058A8',
    flex: 1,
    textAlign: 'center',
  },
  writeBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    padding: Spacing.md,
    gap: Spacing.md,
  },
  summaryCard: {
    flexDirection: 'row',
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
  },
  summaryLeft: {
    alignItems: 'center',
    paddingRight: Spacing.md,
    borderRightWidth: 1,
    borderRightColor: '#F1F5F9',
    width: 110,
  },
  averageRating: {
    fontSize: FontSize.xxl,
    fontWeight: '800',
    color: '#0F172A',
  },
  starsRow: {
    flexDirection: 'row',
    gap: 2,
    marginVertical: 4,
  },
  totalReviewsText: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
  },
  summaryRight: {
    flex: 1,
    paddingLeft: Spacing.md,
    gap: 4,
  },
  distRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  distStarNum: {
    fontSize: 10,
    color: '#64748B',
    width: 8,
  },
  distBarTrack: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#F1F5F9',
    overflow: 'hidden',
  },
  distBarActive: {
    height: '100%',
    backgroundColor: '#F59E0B',
    borderRadius: 3,
  },
  tabsScroll: {
    marginVertical: 2,
  },
  tabsContainer: {
    flexDirection: 'row',
    gap: 8,
  },
  tabChip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  tabChipActive: {
    backgroundColor: '#0060A9',
    borderColor: '#0060A9',
  },
  tabText: {
    fontSize: FontSize.xs,
    color: '#64748B',
    fontWeight: '500',
  },
  tabTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  reviewsList: {
    gap: 12,
  },
  centerContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xxl,
    gap: 8,
  },
  loadingText: {
    fontSize: FontSize.sm,
    color: '#64748B',
  },
  errorText: {
    fontSize: FontSize.sm,
    color: '#EF4444',
  },
  retryBtn: {
    backgroundColor: '#0060A9',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: BorderRadius.sm,
    marginTop: 4,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: FontSize.xs,
    fontWeight: '700',
  },
  emptyTitle: {
    fontSize: FontSize.md,
    fontWeight: '700',
    color: '#0F172A',
  },
  emptySubtitle: {
    fontSize: FontSize.xs,
    color: '#64748B',
    textAlign: 'center',
    paddingHorizontal: Spacing.lg,
  },
  writeFirstBtn: {
    backgroundColor: '#0060A9',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: BorderRadius.md,
    marginTop: 6,
  },
  writeFirstBtnText: {
    color: '#FFFFFF',
    fontSize: FontSize.xs + 1,
    fontWeight: '700',
  },
  reviewCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  reviewHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  userAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
  },
  avatarPlaceholder: {
    backgroundColor: '#0060A9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  userInfo: {
    flex: 1,
  },
  userName: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: '#0F172A',
  },
  reviewDate: {
    fontSize: 10,
    color: '#94A3B8',
  },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  ratingBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#B45309',
  },
  reviewText: {
    fontSize: FontSize.sm,
    color: '#334155',
    lineHeight: 20,
  },
  imagesScroll: {
    marginTop: 4,
  },
  reviewImage: {
    width: 80,
    height: 80,
    borderRadius: BorderRadius.sm,
    marginRight: 8,
  },
});
