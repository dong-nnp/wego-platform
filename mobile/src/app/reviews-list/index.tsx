import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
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
import { usersApi } from '@/features/profile/api/users.api';
import { router } from '@/lib/navigation';
import { UserAvatar } from '@/components/UserAvatar';
import { BorderRadius, Colors, FontSize, Spacing } from '@/lib/theme';
import { FILTER_TABS } from './data';

interface NormalizedReview {
  id: number;
  rating: number;
  comment?: string;
  spendingRange?: string | null;
  createdAt: string;
  user?: {
    id: number;
    fullName: string;
    avatarUrl: string | null;
  };
  place?: {
    id: number;
    googlePlaceId: string;
    name: string;
    formattedAddress: string;
    rating: number | null;
    coverPhoto: string | null;
  };
  photos: { id: number; url: string }[];
}

function formatSpendingRange(range?: string | null): string | null {
  switch (range) {
    case 'UNDER_50K':
      return '< 50k / người';
    case '50K_150K':
      return '50k – 150k / người';
    case '150K_500K':
      return '150k – 500k / người';
    case 'ABOVE_500K':
      return '> 500k / người';
    default:
      return null;
  }
}

export default function ReviewsListScreen() {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  const params = useLocalSearchParams<{
    googlePlaceId?: string;
    placeId?: string;
    name?: string;
    image?: string;
    location?: string;
    type?: string;
  }>();

  const googlePlaceId = params.googlePlaceId || params.placeId || '';
  const placeName = params.name || 'Địa điểm';
  const isMyReviews = !googlePlaceId || params.type === 'my_reviews';

  const [reviews, setReviews] = useState<NormalizedReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState('Mới nhất');

  const fetchReviews = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      if (isMyReviews) {
        // Mode 1: Đánh giá của chính người dùng
        const res = await usersApi.getMyReviews(1, 30);
        const mapped: NormalizedReview[] = (res.data || []).map((item) => ({
          id: item.id,
          rating: item.rating,
          comment: item.comment || undefined,
          spendingRange: item.spendingRange,
          createdAt: item.createdAt,
          place: item.place,
          photos: (item.photos || []).map((p) => ({
            id: p.id,
            url: p.url,
          })),
        }));
        setReviews(mapped);
      } else {
        // Mode 2: Đánh giá của 1 địa điểm
        const res = await reviewsApi.getReviews(googlePlaceId, 1, 30);
        const mapped: NormalizedReview[] = (res.data || []).map((item) => ({
          id: item.id,
          rating: item.rating,
          comment: item.comment || item.content || undefined,
          spendingRange: item.spendingRange,
          createdAt: item.createdAt,
          user: item.user,
          photos: (item.photos || []).map((p) => ({
            id: p.id,
            url: p.photoUrl || (p as any).url || '',
          })),
        }));
        setReviews(mapped);
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Không thể tải danh sách đánh giá.');
    } finally {
      setLoading(false);
    }
  }, [googlePlaceId, isMyReviews]);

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

  const goToPlaceDetail = (placeGoogleId?: string) => {
    if (!placeGoogleId) return;
    router.push({
      pathname: '/place-detail',
      params: { id: placeGoogleId },
    });
  };

  return (
    <SafeAreaView style={styles.safe}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={20} color={themeColor('#1E293B')} />
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {isMyReviews ? `Đánh giá của tôi (${totalCount})` : `Đánh giá (${totalCount})`}
        </Text>
        {!isMyReviews ? (
          <Pressable
            style={styles.writeBtn}
            onPress={() =>
              router.push({
                pathname: '/write-review' as any,
                params: {
                  googlePlaceId,
                  name: placeName,
                  image: params.image || undefined,
                  location: params.location || undefined,
                },
              })
            }
          >
            <Ionicons name="create-outline" size={20} color={themeColor('#0060A9')} />
          </Pressable>
        ) : (
          <View style={{ width: 36 }} />
        )}
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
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
                  color={themeColor('#F59E0B')}
                />
              ))}
            </View>
            <Text style={styles.totalReviewsText}>
              {isMyReviews ? `${totalCount} lượt đánh giá` : `${totalCount} đánh giá`}
            </Text>
          </View>

          <View style={styles.summaryRight}>
            {starCounts.map(({ star, percentage }) => (
              <View key={star} style={styles.barRow}>
                <Text style={styles.barLabel}>{star}★</Text>
                <View style={styles.barTrack}>
                  <View style={[styles.barFill, { width: `${percentage}%` }]} />
                </View>
                <Text style={styles.barPct}>{percentage}%</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Filter Tabs */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsContainer}
        >
          {FILTER_TABS.map((tab) => {
            const active = activeTab === tab;
            return (
              <Pressable
                key={tab}
                style={[styles.tabChip, active && styles.tabChipActive]}
                onPress={() => setActiveTab(tab)}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>{tab}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Reviews List */}
        <View style={styles.reviewsList}>
          {loading ? (
            <View style={styles.centerContainer}>
              <ActivityIndicator size="small" color={themeColor('#0060A9')} />
              <Text style={styles.loadingText}>Đang tải đánh giá...</Text>
            </View>
          ) : error ? (
            <View style={styles.centerContainer}>
              <Ionicons name="alert-circle-outline" size={36} color={themeColor('#EF4444')} />
              <Text style={styles.errorText}>{error}</Text>
              <Pressable style={styles.retryBtn} onPress={fetchReviews}>
                <Text style={styles.retryBtnText}>Thử lại</Text>
              </Pressable>
            </View>
          ) : filteredReviews.length === 0 ? (
            <View style={styles.centerContainer}>
              <Ionicons name="chatbubbles-outline" size={48} color={themeColor('#CBD5E1')} />
              <Text style={styles.emptyTitle}>Chưa có đánh giá nào</Text>
              <Text style={styles.emptySubtitle}>
                {isMyReviews
                  ? 'Bạn chưa viết đánh giá nào. Hãy trải nghiệm và chia sẻ cảm nhận của mình nhé!'
                  : `Hãy chia sẻ trải nghiệm đầu tiên của bạn về ${placeName}!`}
              </Text>
              {!isMyReviews && (
                <Pressable
                  style={styles.writeFirstBtn}
                  onPress={() =>
                    router.push({
                      pathname: '/write-review' as any,
                      params: {
                        googlePlaceId,
                        name: placeName,
                        image: params.image || undefined,
                        location: params.location || undefined,
                      },
                    })
                  }
                >
                  <Text style={styles.writeFirstBtnText}>Viết đánh giá ngay</Text>
                </Pressable>
              )}
            </View>
          ) : (
            filteredReviews.map((review) => {
              const spendingText = formatSpendingRange(review.spendingRange);

              return (
                <View key={review.id} style={styles.reviewCard}>
                  {/* If in My Reviews mode, show place banner */}
                  {review.place && (
                    <Pressable
                      style={styles.placeHeaderBox}
                      onPress={() => goToPlaceDetail(review.place?.googlePlaceId)}
                    >
                      {review.place.coverPhoto ? (
                        <Image
                          source={{ uri: review.place.coverPhoto }}
                          style={styles.placeHeaderThumb}
                        />
                      ) : (
                        <View style={[styles.placeHeaderThumb, styles.placeHeaderThumbPlaceholder]}>
                          <Ionicons name="location" size={16} color={themeColor('#0060A9')} />
                        </View>
                      )}
                      <View style={{ flex: 1 }}>
                        <Text style={styles.placeHeaderName} numberOfLines={1}>
                          {review.place.name}
                        </Text>
                        <Text style={styles.placeHeaderAddress} numberOfLines={1}>
                          {review.place.formattedAddress}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={16} color={themeColor('#94A3B8')} />
                    </Pressable>
                  )}

                  {/* Review Header (User info or My rating info) */}
                  <View style={styles.reviewHeaderRow}>
                    {!review.place && (
                      <UserAvatar
                        userId={review.user?.id ?? null}
                        url={review.user?.avatarUrl ?? null}
                        name={review.user?.fullName}
                        size={36}
                        style={styles.userAvatar}
                      />
                    )}
                    <View style={styles.userInfo}>
                      {!review.place && (
                        <Text style={styles.userName}>
                          {review.user?.fullName || 'Người dùng WeGo'}
                        </Text>
                      )}
                      <Text style={styles.reviewDate}>
                        {new Date(review.createdAt).toLocaleDateString('vi-VN')}
                      </Text>
                    </View>

                    {/* Star Rating Badge */}
                    <View style={styles.ratingBadge}>
                      <Ionicons
                        name="star"
                        size={11}
                        color={themeColor('#F59E0B')}
                        style={{ marginRight: 3 }}
                      />
                      <Text style={styles.ratingBadgeText}>{review.rating.toFixed(1)}</Text>
                    </View>
                  </View>

                  {/* Spending Range Badge if available */}
                  {spendingText && (
                    <View style={styles.spendingBadge}>
                      <Ionicons name="wallet-outline" size={12} color={themeColor('#059669')} />
                      <Text style={styles.spendingBadgeText}>{spendingText}</Text>
                    </View>
                  )}

                  {/* Comment */}
                  {review.comment ? <Text style={styles.reviewText}>{review.comment}</Text> : null}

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
                          source={{ uri: photo.url }}
                          style={styles.reviewImage}
                        />
                      ))}
                    </ScrollView>
                  )}
                </View>
              );
            })
          )}
        </View>
        <View style={{ height: Spacing.xl }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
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
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  barLabel: {
    fontSize: 10,
    color: '#64748B',
    width: 18,
    textAlign: 'right',
  },
  barTrack: {
    flex: 1,
    height: 6,
    backgroundColor: '#F1F5F9',
    borderRadius: 3,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    backgroundColor: '#F59E0B',
    borderRadius: 3,
  },
  barPct: {
    fontSize: 10,
    color: '#94A3B8',
    width: 26,
    textAlign: 'right',
  },
  tabsContainer: {
    gap: 8,
    paddingVertical: 2,
  },
  tabChip: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  tabChipActive: {
    backgroundColor: '#0060A9',
    borderColor: '#0060A9',
  },
  tabText: {
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: '#475569',
  },
  tabTextActive: {
    color: '#FFFFFF',
  },
  reviewsList: {
    gap: Spacing.md,
  },
  centerContainer: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.md,
    padding: Spacing.xl,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  loadingText: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
  },
  errorText: {
    fontSize: FontSize.xs,
    color: '#EF4444',
    textAlign: 'center',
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
  placeHeaderBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F8FAFC',
    padding: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  placeHeaderThumb: {
    width: 36,
    height: 36,
    borderRadius: 6,
  },
  placeHeaderThumbPlaceholder: {
    backgroundColor: '#E0F2FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeHeaderName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  placeHeaderAddress: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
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
  spendingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  spendingBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#059669',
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
