import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { placesApi } from '@/features/places/api/places.api';
import { reviewsApi } from '@/features/reviews/api/reviews.api';
import { getSafeImageSource } from '@/lib/image';
import { SmartImage } from '@/components/SmartImage';
import { router } from '@/lib/navigation';
import { BorderRadius, Colors, FontSize, Spacing } from '@/lib/theme';
import type { PlaceCacheItem, ReviewItem } from '@/lib/types/api.types';

export default function RestaurantDetailScreen() {
  const params = useLocalSearchParams<{
    id?: string;
    placeId?: string;
    googlePlaceId?: string;
    name?: string;
  }>();

  const googlePlaceId =
    params.googlePlaceId || params.id || params.placeId || '';

  const [place, setPlace] = useState<PlaceCacheItem | null>(null);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchDetail = useCallback(async () => {
    if (!googlePlaceId) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const [placeData, reviewsData] = await Promise.all([
        placesApi.getPlaceDetail(googlePlaceId),
        reviewsApi.getReviews(googlePlaceId, 1, 5).catch(() => ({ data: [] })),
      ]);

      setPlace(placeData);
      setReviews(reviewsData.data || []);
    } catch (err: any) {
      setError(
        err?.response?.data?.message || err?.message || 'Không thể tải thông tin nhà hàng.'
      );
    } finally {
      setLoading(false);
    }
  }, [googlePlaceId]);

  useEffect(() => {
    fetchDetail();
  }, [fetchDetail]);

  const handleWriteReview = () => {
    router.push({
      pathname: '/write-review' as any,
      params: {
        googlePlaceId,
        name: place?.name || params.name || 'Nhà hàng',
        location: place?.formattedAddress || '',
      },
    });
  };

  const handleSeeAllReviews = () => {
    router.push({
      pathname: '/reviews-list' as any,
      params: {
        googlePlaceId,
        name: place?.name || params.name || 'Nhà hàng',
      },
    });
  };

  const handleShare = async () => {
    if (!place) return;
    try {
      await Share.share({
        message: `Khám phá nhà hàng ${place.name} trên WeGo: ${place.formattedAddress || ''}`,
      });
    } catch {
      // ignore
    }
  };

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#0060A9" />
        <Text style={styles.loadingText}>Đang tải thông tin quán ăn...</Text>
      </View>
    );
  }

  if (error || !place) {
    return (
      <SafeAreaView style={styles.errorSafe}>
        <View style={styles.errorContainer}>
          <Ionicons name="alert-circle-outline" size={48} color="#EF4444" />
          <Text style={styles.errorTitle}>Lỗi tải dữ liệu</Text>
          <Text style={styles.errorSubtitle}>
            {error || 'Không tìm thấy thông tin địa điểm ẩm thực này.'}
          </Text>
          <Pressable style={styles.retryBtn} onPress={fetchDetail}>
            <Text style={styles.retryBtnText}>Thử lại</Text>
          </Pressable>
          <Pressable style={styles.backLink} onPress={() => router.back()}>
            <Text style={styles.backLinkText}>Quay lại</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const candidatePhotos = (place.photos || []).map((p) => p.photoUrl).filter(Boolean);
  const heroPhotoUrl = candidatePhotos[0] || null;
  const otherCandidatePhotos = candidatePhotos.slice(1);

  // Gallery chỉ hiển thị các ảnh thật khác, không lấy ảnh minh họa
  const gallery = candidatePhotos.filter((url) => url !== heroPhotoUrl).slice(0, 5);

  return (
    <View style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Hero image area */}
        <View style={styles.heroContainer}>
          <SmartImage
            source={heroPhotoUrl ? { uri: heroPhotoUrl } : null}
            candidateUris={otherCandidatePhotos}
            categoryInfo={{
              name: place.name,
              primaryType: place.primaryType || 'restaurant',
            }}
            style={styles.heroImage}
            resizeMode="cover"
            showIllustrationBadge={true}
            badgePosition="bottom-right"
          />
          <LinearGradient
            colors={['rgba(0,0,0,0.4)', 'transparent', 'rgba(0,0,0,0.85)']}
            style={styles.heroGradient}
          />
          <SafeAreaView style={styles.heroSafe}>
            <View style={styles.heroActions}>
              <Pressable style={styles.actionBtn} onPress={() => router.back()}>
                <Ionicons name="arrow-back" size={20} color="#1E293B" />
              </Pressable>
              <Pressable style={styles.actionBtn} onPress={handleShare}>
                <Ionicons name="share-outline" size={20} color="#1E293B" />
              </Pressable>
            </View>

            <View style={styles.heroBottomContent}>
              <Text style={styles.restaurantTitle}>{place.name}</Text>
              <View style={styles.ratingRow}>
                <Ionicons name="star" size={14} color="#F59E0B" />
                <Text style={styles.ratingText}>
                  {place.rating ? place.rating.toFixed(1) : 'Chưa có đánh giá'}
                </Text>
                {place.userRatingsTotal ? (
                  <Text style={styles.reviewCount}>
                    ({place.userRatingsTotal} đánh giá)
                  </Text>
                ) : null}
              </View>
              {place.formattedAddress ? (
                <View style={styles.addressRow}>
                  <Ionicons name="location-outline" size={13} color="rgba(255,255,255,0.8)" />
                  <Text style={styles.addressText} numberOfLines={1}>
                    {place.formattedAddress}
                  </Text>
                </View>
              ) : null}
            </View>
          </SafeAreaView>
        </View>

        {/* Content body */}
        <View style={styles.content}>
          {/* Images Gallery */}
          {gallery.length > 0 && (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Hình ảnh thực tế</Text>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.imagesRow}>
                {gallery.map((img, idx) => (
                  <Image key={idx} source={getSafeImageSource(img)} style={styles.galleryImage} />
                ))}
              </ScrollView>
            </View>
          )}

          {/* Real Metrics Grid */}
          <View style={styles.section}>
            <View style={styles.ratingGrid}>
              {[
                {
                  label: 'Điểm đánh giá',
                  value: place.rating ? `${place.rating.toFixed(1)} / 5.0` : 'Chưa có',
                  icon: 'star-outline',
                },
                {
                  label: 'Lượt đánh giá',
                  value: place.userRatingsTotal ? `${place.userRatingsTotal}+ lượt` : 'Mới',
                  icon: 'people-outline',
                },
                {
                  label: 'Mức giá',
                  value: place.priceLevel ? '$$'.repeat(place.priceLevel) : 'Bình dân',
                  icon: 'cash-outline',
                },
                {
                  label: 'Trạng thái',
                  value: place.businessStatus === 'OPERATIONAL' ? 'Đang mở cửa' : 'Tạm nghỉ',
                  icon: 'time-outline',
                },
              ].map((metric, idx) => (
                <View key={idx} style={styles.ratingCard}>
                  <View style={styles.ratingIconWrapper}>
                    <Ionicons name={metric.icon as any} size={20} color="#1E293B" />
                  </View>
                  <Text style={styles.ratingCardLabel}>{metric.label}</Text>
                  <Text style={styles.ratingCardScore}>{metric.value}</Text>
                </View>
              ))}
            </View>
          </View>

          {/* Reviews List */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>
                Đánh giá ({place.userRatingsTotal || reviews.length})
              </Text>
              <Pressable onPress={handleWriteReview}>
                <Text style={styles.writeReviewLink}>Viết đánh giá</Text>
              </Pressable>
            </View>

            {reviews.length === 0 ? (
              <View style={styles.emptyReviewsCard}>
                <Text style={styles.emptyReviewsText}>Chưa có bài đánh giá nào cho quán này.</Text>
                <Pressable style={styles.writeFirstBtn} onPress={handleWriteReview}>
                  <Text style={styles.writeFirstBtnText}>Viết đánh giá đầu tiên</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.reviewsList}>
                {reviews.map((review) => (
                  <Pressable
                    key={review.id}
                    style={styles.reviewCard}
                    onPress={handleSeeAllReviews}
                  >
                    <View style={styles.reviewTop}>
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
                        <Text style={styles.userName}>
                          {review.user?.fullName || 'Thực khách'}
                        </Text>
                        <View style={styles.starsRow}>
                          {[1, 2, 3, 4, 5].map((s) => (
                            <Ionicons
                              key={s}
                              name={s <= review.rating ? 'star' : 'star-outline'}
                              size={12}
                              color="#F59E0B"
                            />
                          ))}
                        </View>
                      </View>
                      <Text style={styles.reviewDate}>
                        {new Date(review.createdAt).toLocaleDateString('vi-VN')}
                      </Text>
                    </View>
                    {review.content ? (
                      <Text style={styles.reviewText}>{review.content}</Text>
                    ) : null}
                  </Pressable>
                ))}
              </View>
            )}
          </View>

          <View style={{ height: 40 }} />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: '#F8FAFC',
  },
  loadingText: {
    fontSize: FontSize.sm,
    color: '#64748B',
  },
  errorSafe: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  errorContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
    gap: 10,
  },
  errorTitle: {
    fontSize: FontSize.md,
    fontWeight: '700',
    color: '#0F172A',
  },
  errorSubtitle: {
    fontSize: FontSize.sm,
    color: '#64748B',
    textAlign: 'center',
  },
  retryBtn: {
    backgroundColor: '#0060A9',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: BorderRadius.md,
    marginTop: 6,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: FontSize.xs + 1,
  },
  backLink: {
    padding: 8,
  },
  backLinkText: {
    color: '#0060A9',
    fontSize: FontSize.xs,
  },
  heroContainer: {
    height: 320,
    position: 'relative',
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  heroGradient: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
  },
  heroSafe: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'space-between',
    paddingBottom: Spacing.lg,
  },
  heroActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
  },
  actionBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBottomContent: {
    paddingHorizontal: Spacing.lg,
    gap: 4,
  },
  restaurantTitle: {
    color: Colors.white,
    fontSize: FontSize.xl,
    fontWeight: '800',
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  ratingText: {
    color: Colors.white,
    fontSize: FontSize.sm,
    fontWeight: '700',
  },
  reviewCount: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: FontSize.xs,
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  addressText: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: FontSize.xs,
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    gap: Spacing.lg,
  },
  section: {
    gap: Spacing.xs + 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: FontSize.base,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  writeReviewLink: {
    fontSize: FontSize.xs,
    color: '#0060A9',
    fontWeight: '700',
  },
  imagesRow: {
    marginTop: 4,
  },
  galleryImage: {
    width: 120,
    height: 90,
    borderRadius: BorderRadius.md,
    marginRight: 8,
  },
  ratingGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  ratingCard: {
    width: '48%',
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.md,
    padding: Spacing.sm,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    gap: 4,
  },
  ratingIconWrapper: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ratingCardLabel: {
    fontSize: FontSize.xs,
    color: '#64748B',
  },
  ratingCardScore: {
    fontSize: FontSize.sm,
    fontWeight: '800',
    color: '#0F172A',
  },
  reviewsList: {
    gap: 10,
  },
  emptyReviewsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    gap: 8,
  },
  emptyReviewsText: {
    fontSize: FontSize.xs + 1,
    color: '#64748B',
  },
  writeFirstBtn: {
    backgroundColor: '#0060A9',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BorderRadius.sm,
  },
  writeFirstBtnText: {
    color: '#FFFFFF',
    fontSize: FontSize.xs,
    fontWeight: '700',
  },
  reviewCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.md,
    padding: Spacing.sm + 4,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 6,
  },
  reviewTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  userAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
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
    fontSize: 12,
  },
  userInfo: {
    flex: 1,
  },
  userName: {
    fontSize: FontSize.xs + 1,
    fontWeight: '700',
    color: '#0F172A',
  },
  starsRow: {
    flexDirection: 'row',
    gap: 2,
    marginTop: 2,
  },
  reviewDate: {
    fontSize: 10,
    color: '#94A3B8',
  },
  reviewText: {
    fontSize: FontSize.xs,
    color: '#334155',
    lineHeight: 18,
  },
});
