import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { placesApi } from '@/features/places/api/places.api';
import { reviewsApi } from '@/features/reviews/api/reviews.api';
import { getSafeImageSource } from '@/lib/image';
import { SmartImage } from '@/components/SmartImage';
import { router } from '@/lib/navigation';
import { toast } from '@/components/ui/Toast';
import { BorderRadius, Colors, FontSize, Spacing } from '@/lib/theme';
import { PlaceDetailSkeleton } from '@/components/ui/SkeletonPlaceholder';
import type { PlaceCacheItem, ReviewItem, PlaceSearchResultItem } from '@/lib/types/api.types';
import { findExactPlaceMatch } from '@/lib/place-navigation';
import { getFriendlyErrorMessage } from '@/lib/api-client';

const PLACE_TYPE_VIETNAMESE: Record<string, string> = {
  cafe: 'Quán Cafe',
  coffee_shop: 'Tiệm cà phê',
  restaurant: 'Nhà hàng ẩm thực',
  tourist_attraction: 'Điểm du lịch',
  point_of_interest: 'Điểm tham quan',
  museum: 'Bảo tàng',
  park: 'Công viên',
  place_of_worship: 'Chùa / Đền / Nhà thờ',
  lodging: 'Khách sạn / Lưu trú',
  hotel: 'Khách sạn',
  resort_hotel: 'Khu nghỉ dưỡng',
  beach: 'Bãi biển',
  amusement_park: 'Khu vui chơi',
  shopping_mall: 'Mua sắm',
  market: 'Chợ địa phương',
  food: 'Ẩm thực',
  bakery: 'Tiệm bánh',
  bar: 'Quán bar / Pub',
  spa: 'Spa / Thư giãn',
};

function getPlaceHighlights(place: PlaceCacheItem): string[] {
  const tags: string[] = [];

  if (place.primaryType) {
    const key = place.primaryType.toLowerCase();
    tags.push(PLACE_TYPE_VIETNAMESE[key] || place.primaryType);
  }

  if (place.rating && place.rating >= 4.5) {
    tags.push('Đánh giá xuất sắc ⭐');
  } else if (place.rating && place.rating >= 4.0) {
    tags.push('Được yêu thích');
  }

  if (place.userRatingsTotal && place.userRatingsTotal >= 200) {
    tags.push('Rất phổ biến');
  } else if (place.userRatingsTotal && place.userRatingsTotal >= 50) {
    tags.push('Nhiều lượt ghé thăm');
  }

  if (place.priceLevel === 1) {
    tags.push('Giá bình dân');
  } else if (place.priceLevel === 2) {
    tags.push('Giá vừa phải');
  } else if (place.priceLevel && place.priceLevel >= 3) {
    tags.push('Cao cấp');
  }

  if (place.businessStatus === 'OPERATIONAL') {
    tags.push('Đang hoạt động');
  }

  return tags.length > 0 ? tags : ['Điểm tham quan'];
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

export default function PlaceDetailScreen() {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  const params = useLocalSearchParams<{
    id?: string;
    placeId?: string;
    googlePlaceId?: string;
    name?: string;
    destination?: string;
    address?: string;
    expActivityTitle?: string;
    expCategory?: string;
    expVenueName?: string;
    expCity?: string;
    expDistrict?: string;
    expPriceRange?: string;
    expDuration?: string;
    expBadge?: string;
    expReason?: string;
    expPhotoUrl?: string;
    expSources?: string;
  }>();

  let expSourcesList: Array<{
    title?: string;
    url?: string;
    isRecent?: boolean;
    publishedDate?: string;
  }> = [];
  if (params.expSources) {
    try {
      expSourcesList = JSON.parse(params.expSources);
    } catch {
      expSourcesList = [];
    }
  }

  const placeIdentifier = params.googlePlaceId || params.id || params.placeId || '';

  const { width: windowWidth } = useWindowDimensions();
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [lightboxVisible, setLightboxVisible] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);

  const [place, setPlace] = useState<PlaceCacheItem | null>(null);
  const googlePlaceId = place?.googlePlaceId || placeIdentifier;
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<PlaceSearchResultItem[]>([]);
  const [isBookmarked, setIsBookmarked] = useState(false);
  const [showMoreDesc, setShowMoreDesc] = useState(false);

  const fetchDetail = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      setCandidates([]);
      let identifier = placeIdentifier;
      if (!identifier && params.name) {
        const results = await placesApi.searchPlaces({
          q: [params.name, params.address || params.destination].filter(Boolean).join(' '),
          limit: 10,
        });
        const exact = findExactPlaceMatch(results, params.name, params.destination);
        if (!exact) {
          setCandidates(results);
          setError(
            results.length
              ? 'Chọn đúng địa điểm để xem chi tiết.'
              : 'Chưa tìm thấy địa điểm này trong dữ liệu.',
          );
          return;
        }
        identifier = exact.googlePlaceId || String(exact.id);
      }
      if (!identifier) {
        setError('Không tìm thấy mã địa điểm.');
        return;
      }

      const [placeData, reviewsData] = await Promise.all([
        placesApi.getPlaceDetail(identifier),
        reviewsApi.getReviews(identifier, 1, 3).catch(() => ({ data: [] })),
      ]);

      setPlace(placeData);
      setIsBookmarked(Boolean(placeData.isFavorited));
      setReviews(reviewsData.data || []);
    } catch (err: unknown) {
      setError(getFriendlyErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [placeIdentifier, params.name, params.address, params.destination]);

  useEffect(() => {
    fetchDetail();
  }, [fetchDetail]);

  const extractCityOrProvince = (address?: string | null): string => {
    if (!address) return '';
    const parts = address
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length >= 2) {
      const last = parts[parts.length - 1].toLowerCase();
      if (last.includes('việt nam') || last.includes('vietnam')) {
        const candidate = parts[parts.length - 2];
        return candidate.replace(/^(Thành phố|Tỉnh|TP\.?)\s+/i, '').trim();
      }
      const candidate = parts[parts.length - 1];
      return candidate.replace(/^(Thành phố|Tỉnh|TP\.?)\s+/i, '').trim();
    }
    return '';
  };

  const handleCreatePlan = () => {
    const destinationCity = extractCityOrProvince(place?.formattedAddress);
    const pCacheId = place?.id ? String(place.id) : undefined;
    const gPlaceId = place?.googlePlaceId || (googlePlaceId ? String(googlePlaceId) : undefined);

    router.push({
      pathname: '/(main)/trip' as any,
      params: {
        view: 'create',
        ...(destinationCity ? { destination: destinationCity } : {}),
        ...(gPlaceId ? { googlePlaceId: gPlaceId } : {}),
        ...(pCacheId ? { placeCacheId: pCacheId } : {}),
      },
    });
  };

  const toggleBookmark = async () => {
    const identifier = place?.googlePlaceId || googlePlaceId;
    if (!identifier) return;
    const prev = isBookmarked;
    const next = !prev;
    setIsBookmarked(next);
    try {
      const res = await placesApi.toggleFavorite(identifier);
      setIsBookmarked(res.favorited);
      if (res.favorited) {
        toast.success('Đã lưu địa điểm vào danh sách yêu thích.');
      } else {
        toast.info('Đã bỏ lưu địa điểm.');
      }
    } catch {
      setIsBookmarked(prev);
      toast.error('Không thể lưu địa điểm. Vui lòng thử lại.');
    }
  };

  const handleShare = async () => {
    if (!place) return;
    try {
      await Share.share({
        message: `Khám phá ${place.name} trên WeGo: ${place.formattedAddress || ''}`,
      });
    } catch {
      // ignore
    }
  };

  if (loading) {
    return <PlaceDetailSkeleton />;
  }

  if (error || !place) {
    return (
      <SafeAreaView style={styles.errorSafe}>
        <ScrollView contentContainerStyle={[styles.errorContainer, { flexGrow: 1 }]}>
          <Ionicons name="alert-circle-outline" size={48} color={themeColor('#EF4444')} />
          <Text style={styles.errorTitle}>
            {!googlePlaceId && params.name ? params.name : 'Lỗi tải dữ liệu'}
          </Text>
          <Text style={styles.errorSubtitle}>{error || 'Không tìm thấy địa điểm này.'}</Text>
          {candidates.map((candidate) => (
            <Pressable
              key={candidate.id}
              style={[styles.retryBtn, { width: '100%' }]}
              onPress={() =>
                router.replace({
                  pathname: '/place-detail',
                  params: {
                    googlePlaceId: candidate.googlePlaceId || String(candidate.id),
                    name: candidate.name,
                  },
                })
              }
            >
              <Text style={styles.retryBtnText}>{candidate.name}</Text>
              <Text style={styles.retryBtnText}>{candidate.formattedAddress}</Text>
            </Pressable>
          ))}
          <Pressable style={styles.retryBtn} onPress={fetchDetail}>
            <Text style={styles.retryBtnText}>Thử lại</Text>
          </Pressable>
          <Pressable style={styles.backLink} onPress={() => router.back()}>
            <Text style={styles.backLinkText}>Quay lại</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const dbPhotos = (place.photos || []).map((p: any) => p.url || p.photoUrl).filter(Boolean);
  const candidatePhotos = [...(params.expPhotoUrl ? [params.expPhotoUrl] : []), ...dbPhotos].filter(
    (url, index, self) => Boolean(url) && self.indexOf(url) === index,
  );
  const heroPhotoUrl = candidatePhotos[0] || null;
  const otherCandidatePhotos = candidatePhotos.slice(1);

  // Gallery hiển thị danh sách các ảnh thật
  const gallery = candidatePhotos;

  return (
    <View style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Hero image area with Horizontal Swiper */}
        <View style={styles.heroContainer}>
          {candidatePhotos.length > 1 ? (
            <ScrollView
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={(e) => {
                const offsetX = e.nativeEvent.contentOffset.x;
                const idx = Math.round(offsetX / windowWidth);
                setActivePhotoIdx(idx);
              }}
              style={styles.heroScroll}
            >
              {candidatePhotos.map((url, idx) => (
                <Pressable
                  key={idx}
                  style={{ width: windowWidth, height: 380 }}
                  onPress={() => {
                    setLightboxIndex(idx);
                    setLightboxVisible(true);
                  }}
                >
                  <SmartImage
                    source={{ uri: url }}
                    categoryInfo={{
                      name: place.name,
                      primaryType: place.primaryType,
                    }}
                    style={styles.heroImage}
                    resizeMode="cover"
                    showIllustrationBadge={idx === 0}
                    badgePosition="bottom-right"
                  />
                </Pressable>
              ))}
            </ScrollView>
          ) : (
            <Pressable
              style={{ width: windowWidth, height: 380 }}
              onPress={() => {
                if (heroPhotoUrl) {
                  setLightboxIndex(0);
                  setLightboxVisible(true);
                }
              }}
            >
              <SmartImage
                source={heroPhotoUrl ? { uri: heroPhotoUrl } : null}
                candidateUris={otherCandidatePhotos}
                categoryInfo={{
                  name: place.name,
                  primaryType: place.primaryType,
                }}
                style={styles.heroImage}
                resizeMode="cover"
                showIllustrationBadge={true}
                badgePosition="bottom-right"
              />
            </Pressable>
          )}

          <LinearGradient
            colors={['rgba(0,0,0,0.4)', 'transparent', 'rgba(0,0,0,0.85)']}
            style={styles.heroGradient}
            pointerEvents="none"
          />

          {/* Badge đếm số ảnh khi có nhiều ảnh: 📷 1 / 4 */}
          {candidatePhotos.length > 1 && (
            <View style={styles.photoCountBadge} pointerEvents="none">
              <Ionicons
                name="images"
                size={12}
                color={themeColor('#FFFFFF')}
                style={{ marginRight: 4 }}
              />
              <Text style={styles.photoCountText}>
                {activePhotoIdx + 1} / {candidatePhotos.length}
              </Text>
            </View>
          )}

          <SafeAreaView style={styles.heroSafe} pointerEvents="box-none">
            <View style={styles.heroActions}>
              <Pressable style={styles.actionBtn} onPress={() => router.back()}>
                <Ionicons name="arrow-back" size={20} color={themeColor('#1E293B')} />
              </Pressable>
              <View style={{ flexDirection: 'row', gap: Spacing.xs }}>
                <Pressable
                  style={styles.actionBtn}
                  onPress={toggleBookmark}
                  accessibilityLabel={isBookmarked ? 'Bỏ lưu địa điểm' : 'Lưu địa điểm'}
                  accessibilityRole="button"
                >
                  <Ionicons
                    name={isBookmarked ? 'bookmark' : 'bookmark-outline'}
                    size={20}
                    color={themeColor(isBookmarked ? '#EF4444' : '#1E293B')}
                  />
                </Pressable>
                <Pressable style={styles.actionBtn} onPress={handleShare}>
                  <Ionicons name="share-outline" size={20} color={themeColor('#1E293B')} />
                </Pressable>
              </View>
            </View>

            <View style={styles.heroBottomContent} pointerEvents="box-none">
              <View style={styles.badgeRow}>
                {place.primaryType ? (
                  <View style={styles.typeBadge}>
                    <Text style={styles.typeText}>{place.primaryType}</Text>
                  </View>
                ) : null}
                {place.rating ? (
                  <View style={styles.heroRatingBadge}>
                    <Ionicons
                      name="star"
                      size={11}
                      color={themeColor('#F59E0B')}
                      style={{ marginRight: 3 }}
                    />
                    <Text style={styles.heroRatingText}>{place.rating.toFixed(1)}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.placeTitle}>{place.name}</Text>
              {place.formattedAddress ? (
                <View style={styles.locationRow}>
                  <Ionicons
                    name="location-outline"
                    size={14}
                    color={themeColor('rgba(255,255,255,0.9)')}
                  />
                  <Text style={styles.placeLocation} numberOfLines={1}>
                    {place.formattedAddress}
                  </Text>
                </View>
              ) : null}
            </View>
          </SafeAreaView>
        </View>

        {/* Floating Stats Card */}
        <View style={styles.floatingStatsContainer}>
          <View style={styles.floatingStatsCard}>
            <View style={styles.statCol}>
              <Text style={styles.statLabel}>ĐÁNH GIÁ</Text>
              <Text style={styles.statVal}>
                {place.userRatingsTotal ? `${place.userRatingsTotal}+` : 'Mới'}
              </Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statCol}>
              <Text style={styles.statLabel}>ĐIỂM SỐ</Text>
              <Text style={styles.statVal}>
                {place.rating ? `${place.rating.toFixed(1)} / 5` : 'Chưa có'}
              </Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statCol}>
              <Text style={styles.statLabel}>MỨC GIÁ</Text>
              <Text style={styles.statVal}>
                {place.priceLevel ? '$$'.repeat(place.priceLevel) : 'Bình dân'}
              </Text>
            </View>
          </View>
        </View>

        {/* Content */}
        <View style={styles.content}>
          {/* Featured Experience Section (Hiển thị trọn vẹn thông tin Workshop/Hoạt động khi đi từ thẻ trải nghiệm) */}
          {params.expActivityTitle ? (
            <View style={styles.expFeaturedCard}>
              <View style={styles.expFeaturedHeader}>
                <View style={styles.expFeaturedBadgeWrap}>
                  <Ionicons name="sparkles" size={13} color={themeColor('#7C3AED')} />
                  <Text style={styles.expFeaturedSubTitle}>TRẢI NGHIỆM ĐẶC SẮC TẠI ĐÂY</Text>
                </View>
                {params.expBadge ? (
                  <View style={styles.expFeaturedPill}>
                    <Text style={styles.expFeaturedPillText}>{params.expBadge}</Text>
                  </View>
                ) : null}
              </View>

              <Text style={styles.expFeaturedTitle}>{params.expActivityTitle}</Text>

              {/* Dòng thông tin giá và thời lượng */}
              <View style={styles.expFeaturedMetaRow}>
                {params.expDuration ? (
                  <View style={styles.expFeaturedMetaChip}>
                    <Ionicons name="time-outline" size={13} color={themeColor('#4338CA')} />
                    <Text style={[styles.expFeaturedMetaText, { color: themeColor('#4338CA') }]}>
                      {params.expDuration}
                    </Text>
                  </View>
                ) : null}

                {params.expPriceRange ? (
                  <View style={styles.expFeaturedPriceChip}>
                    <Ionicons name="pricetag-outline" size={13} color={themeColor('#059669')} />
                    <Text style={styles.expFeaturedPriceText}>{params.expPriceRange}</Text>
                  </View>
                ) : null}

                {params.expDistrict || params.expCity ? (
                  <View style={styles.expFeaturedMetaChip}>
                    <Ionicons name="location-outline" size={13} color={themeColor('#64748B')} />
                    <Text style={styles.expFeaturedMetaText}>
                      {params.expDistrict || params.expCity}
                    </Text>
                  </View>
                ) : null}
              </View>

              {/* Toàn bộ mô tả trọn vẹn 100% không bị cắt */}
              {params.expReason ? (
                <View style={styles.expFeaturedReasonBox}>
                  <Text style={styles.expFeaturedReasonTitle}>Mô tả chi tiết & Điểm nổi bật:</Text>
                  <Text style={styles.expFeaturedReasonText}>{params.expReason}</Text>
                </View>
              ) : null}

              {/* Nguồn bài viết xác minh */}
              {expSourcesList.length > 0 && (
                <View style={styles.expFeaturedSourcesWrap}>
                  <Text style={styles.expFeaturedSourcesTitle}>
                    Nguồn bài viết & thông báo cơ sở:
                  </Text>
                  {expSourcesList.map((src, idx) => (
                    <Pressable
                      key={idx}
                      onPress={() => {
                        if (src.url) Linking.openURL(src.url).catch(() => {});
                      }}
                      style={styles.expSourceLinkItem}
                    >
                      <Ionicons
                        name="newspaper-outline"
                        size={13}
                        color={themeColor(Colors.blue600)}
                      />
                      <Text style={styles.expSourceLinkText} numberOfLines={1}>
                        {src.title || 'Xem bài viết giới thiệu'}
                      </Text>
                      <Ionicons name="open-outline" size={12} color={themeColor(Colors.blue600)} />
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          ) : null}

          {/* Tags */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tagsRow}
            style={styles.tagsScroll}
          >
            {getPlaceHighlights(place).map((tag) => (
              <View key={tag} style={styles.tag}>
                <Text style={styles.tagText}>{tag}</Text>
              </View>
            ))}
          </ScrollView>

          {/* Description */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Địa chỉ & Thông tin</Text>
            <Text style={styles.description} numberOfLines={showMoreDesc ? undefined : 3}>
              {place.formattedAddress
                ? `${place.name} toạ lạc tại ${place.formattedAddress}. Đây là điểm đến được gợi ý và tổng hợp thông tin chi tiết bởi WeGo Travel Assistant.`
                : 'Thông tin chi tiết về địa điểm du lịch.'}
            </Text>
            {place.phoneNumber ? (
              <Text style={styles.contactRow}>📞 {place.phoneNumber}</Text>
            ) : null}
            {place.website ? <Text style={styles.contactRow}>🌐 {place.website}</Text> : null}
            <Pressable onPress={() => setShowMoreDesc(!showMoreDesc)}>
              <Text style={styles.showMoreText}>{showMoreDesc ? 'Thu gọn ▲' : 'Xem thêm ▼'}</Text>
            </Pressable>
          </View>

          {/* Photo Gallery */}
          {gallery.length > 0 && (
            <View style={styles.section}>
              <View style={styles.galleryHeader}>
                <Text style={styles.sectionTitle}>Hình ảnh nổi bật ({gallery.length})</Text>
                <Text style={styles.gallerySubHint}>Chạm để phóng to</Text>
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.galleryRow}
              >
                {gallery.map((img, idx) => (
                  <Pressable
                    key={idx}
                    onPress={() => {
                      setLightboxIndex(idx);
                      setLightboxVisible(true);
                    }}
                    style={styles.galleryThumbWrap}
                  >
                    <Image source={getSafeImageSource(img)} style={styles.galleryImage} />
                    <View style={styles.thumbZoomIcon}>
                      <Ionicons name="expand" size={12} color={themeColor('#FFFFFF')} />
                    </View>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          )}

          {/* Reviews Preview Section */}
          <View style={styles.section}>
            <View style={styles.galleryHeader}>
              <Text style={styles.sectionTitle}>
                Đánh giá ({place.userRatingsTotal || reviews.length})
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Pressable
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}
                  onPress={() =>
                    router.push({
                      pathname: '/write-review' as any,
                      params: {
                        googlePlaceId,
                        name: place.name,
                        image: heroPhotoUrl || undefined,
                        location: place.formattedAddress || undefined,
                      },
                    })
                  }
                  hitSlop={8}
                >
                  <Ionicons name="create-outline" size={14} color={themeColor('#0060A9')} />
                  <Text style={[styles.seeAll, { color: themeColor('#0060A9') }]}>
                    Viết đánh giá
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() =>
                    router.push({
                      pathname: '/reviews-list' as any,
                      params: {
                        googlePlaceId,
                        name: place.name,
                        image: heroPhotoUrl || undefined,
                        location: place.formattedAddress || undefined,
                      },
                    })
                  }
                  hitSlop={8}
                >
                  <Text style={styles.seeAll}>Xem tất cả</Text>
                </Pressable>
              </View>
            </View>

            {reviews.length === 0 ? (
              <View style={styles.emptyReviewsCard}>
                <Text style={styles.emptyReviewsText}>Chưa có bài đánh giá nào từ cộng đồng.</Text>
                <Pressable
                  style={styles.writeReviewLink}
                  onPress={() =>
                    router.push({
                      pathname: '/write-review' as any,
                      params: {
                        googlePlaceId,
                        name: place.name,
                        image: heroPhotoUrl || undefined,
                        location: place.formattedAddress || undefined,
                      },
                    })
                  }
                >
                  <Text style={styles.writeReviewLinkText}>Viết đánh giá đầu tiên</Text>
                </Pressable>
              </View>
            ) : (
              reviews.map((rev) => {
                const spending = formatSpendingRange(rev.spendingRange);
                return (
                  <View key={rev.id} style={styles.reviewItem}>
                    <View style={styles.reviewItemHeader}>
                      <Text style={styles.reviewAuthor}>{rev.user?.fullName || 'Du khách'}</Text>
                      <View style={styles.reviewRatingRow}>
                        <Ionicons name="star" size={12} color={themeColor('#F59E0B')} />
                        <Text style={styles.reviewRatingNum}>{rev.rating}</Text>
                      </View>
                    </View>
                    {spending && (
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 4,
                          marginVertical: 3,
                        }}
                      >
                        <Ionicons name="wallet-outline" size={12} color={themeColor('#059669')} />
                        <Text
                          style={{ fontSize: 11, fontWeight: '600', color: themeColor('#059669') }}
                        >
                          Chi tiêu: {spending}
                        </Text>
                      </View>
                    )}
                    {rev.comment || rev.content ? (
                      <Text style={styles.reviewBody}>{rev.comment || rev.content}</Text>
                    ) : null}
                  </View>
                );
              })
            )}

            {reviews.length > 0 && (
              <Pressable
                style={styles.addReviewBottomBtn}
                onPress={() =>
                  router.push({
                    pathname: '/write-review' as any,
                    params: {
                      googlePlaceId,
                      name: place.name,
                      image: heroPhotoUrl || undefined,
                      location: place.formattedAddress || undefined,
                    },
                  })
                }
              >
                <Ionicons name="create-outline" size={16} color={themeColor('#0060A9')} />
                <Text style={styles.addReviewBottomBtnText}>Viết đánh giá của bạn</Text>
              </Pressable>
            )}
          </View>

          <View style={{ height: 100 }} />
        </View>
      </ScrollView>

      {/* Bottom Action Bar */}
      <View style={styles.bottomBar}>
        <Pressable style={styles.submitBtn} onPress={handleCreatePlan}>
          <Text style={styles.submitBtnText}>Lên kế hoạch với điểm này</Text>
        </Pressable>
        <Pressable
          style={[styles.bookmarkBtn, isBookmarked && styles.bookmarkBtnActive]}
          onPress={toggleBookmark}
        >
          <Ionicons
            name={isBookmarked ? 'bookmark' : 'bookmark-outline'}
            size={22}
            color={themeColor(isBookmarked ? Colors.white : Colors.blue500)}
          />
        </Pressable>
      </View>

      {/* Lightbox Modal xem ảnh toàn màn hình */}
      <Modal
        visible={lightboxVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setLightboxVisible(false)}
      >
        <View style={styles.lightboxContainer}>
          <SafeAreaView style={styles.lightboxHeader}>
            <View style={styles.lightboxIndexBadge}>
              <Text style={styles.lightboxIndexText}>
                {lightboxIndex + 1} / {candidatePhotos.length}
              </Text>
            </View>
            <Pressable style={styles.lightboxCloseBtn} onPress={() => setLightboxVisible(false)}>
              <Ionicons name="close" size={24} color={themeColor('#FFFFFF')} />
            </Pressable>
          </SafeAreaView>

          <View style={styles.lightboxBody}>
            {candidatePhotos[lightboxIndex] && (
              <Image
                source={getSafeImageSource(candidatePhotos[lightboxIndex])}
                style={styles.lightboxFullImage}
                resizeMode="contain"
              />
            )}
          </View>

          {candidatePhotos.length > 1 && (
            <View style={styles.lightboxFooter}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.lightboxThumbList}
              >
                {candidatePhotos.map((url, idx) => {
                  const isSelected = idx === lightboxIndex;
                  return (
                    <Pressable
                      key={idx}
                      onPress={() => setLightboxIndex(idx)}
                      style={[styles.lightboxThumbBtn, isSelected && styles.lightboxThumbBtnActive]}
                    >
                      <Image source={getSafeImageSource(url)} style={styles.lightboxThumb} />
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          )}
        </View>
      </Modal>
    </View>
  );
}

const baseStyles = StyleSheet.create({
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
    height: 380,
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
    paddingBottom: Spacing.xl,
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
    gap: Spacing.xs,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    alignItems: 'center',
  },
  typeBadge: {
    backgroundColor: '#0060A9',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  typeText: {
    color: Colors.white,
    fontSize: FontSize.xs - 1,
    fontWeight: '700',
    textTransform: 'capitalize',
  },
  heroRatingBadge: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
    flexDirection: 'row',
    alignItems: 'center',
  },
  heroRatingText: {
    color: Colors.white,
    fontSize: FontSize.xs - 1,
    fontWeight: '700',
  },
  placeTitle: {
    color: Colors.white,
    fontSize: FontSize.xl,
    fontWeight: '800',
    marginTop: 4,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  placeLocation: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: FontSize.sm,
    flex: 1,
  },
  floatingStatsContainer: {
    alignItems: 'center',
    marginTop: -28,
    zIndex: 10,
  },
  floatingStatsCard: {
    width: '90%',
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    flexDirection: 'row',
    paddingVertical: Spacing.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  statCol: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  statLabel: {
    fontSize: 10,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  statVal: {
    fontSize: FontSize.md,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  statDivider: {
    width: 1,
    height: 24,
    backgroundColor: Colors.separator,
  },
  content: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
    gap: Spacing.lg,
  },
  tagsScroll: {
    marginVertical: Spacing.xs,
  },
  tagsRow: {
    gap: Spacing.sm,
  },
  tag: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  tagText: {
    fontSize: FontSize.xs,
    color: '#0060A9',
    fontWeight: '600',
  },
  section: {
    gap: Spacing.xs + 2,
  },
  sectionTitle: {
    fontSize: FontSize.base,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  description: {
    fontSize: FontSize.sm,
    color: '#475569',
    lineHeight: 22,
  },
  contactRow: {
    fontSize: FontSize.xs + 1,
    color: '#0060A9',
    marginTop: 2,
  },
  showMoreText: {
    fontSize: FontSize.xs,
    color: '#0060A9',
    fontWeight: '700',
    marginTop: 4,
  },
  galleryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  seeAll: {
    fontSize: FontSize.xs,
    color: '#0060A9',
    fontWeight: '700',
  },
  galleryRow: {
    marginTop: 4,
  },
  galleryImage: {
    width: 120,
    height: 90,
    borderRadius: BorderRadius.md,
    marginRight: 8,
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
  writeReviewLink: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BorderRadius.sm,
  },
  writeReviewLinkText: {
    fontSize: FontSize.xs,
    color: '#0060A9',
    fontWeight: '700',
  },
  addReviewBottomBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: BorderRadius.md,
    paddingVertical: 10,
    marginTop: 6,
  },
  addReviewBottomBtnText: {
    fontSize: FontSize.xs + 1,
    color: '#0060A9',
    fontWeight: '700',
  },
  reviewItem: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.md,
    padding: Spacing.sm + 4,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 4,
  },
  reviewItemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  reviewAuthor: {
    fontSize: FontSize.xs + 1,
    fontWeight: '700',
    color: '#0F172A',
  },
  reviewRatingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  reviewRatingNum: {
    fontSize: 11,
    fontWeight: '700',
    color: '#B45309',
  },
  reviewBody: {
    fontSize: FontSize.xs,
    color: '#475569',
    lineHeight: 18,
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: Colors.white,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    flexDirection: 'row',
    gap: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.separator,
  },
  submitBtn: {
    flex: 1,
    backgroundColor: '#0060A9',
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    height: 48,
  },
  submitBtnText: {
    color: Colors.white,
    fontSize: FontSize.sm + 1,
    fontWeight: '700',
  },
  bookmarkBtn: {
    width: 48,
    height: 48,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EFF6FF',
  },
  bookmarkBtnActive: {
    backgroundColor: '#0060A9',
    borderColor: '#0060A9',
  },

  heroScroll: {
    width: '100%',
    height: 380,
  },
  photoCountBadge: {
    position: 'absolute',
    bottom: Spacing.xl + 4,
    right: Spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
    zIndex: 10,
  },
  photoCountText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  gallerySubHint: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  galleryThumbWrap: {
    position: 'relative',
    marginRight: 8,
    borderRadius: BorderRadius.md,
    overflow: 'hidden',
  },
  thumbZoomIcon: {
    position: 'absolute',
    right: 5,
    bottom: 5,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    borderRadius: 4,
    padding: 3,
  },
  lightboxContainer: {
    flex: 1,
    backgroundColor: '#000000',
    justifyContent: 'space-between',
  },
  lightboxHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    zIndex: 20,
  },
  lightboxIndexBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
  },
  lightboxIndexText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  lightboxCloseBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lightboxBody: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  lightboxFullImage: {
    width: '100%',
    height: '100%',
  },
  lightboxFooter: {
    paddingVertical: Spacing.md,
    backgroundColor: 'rgba(15, 23, 42, 0.95)',
  },
  lightboxThumbList: {
    paddingHorizontal: Spacing.md,
    gap: Spacing.sm,
  },
  lightboxThumbBtn: {
    width: 54,
    height: 54,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  lightboxThumbBtnActive: {
    borderColor: '#38BDF8',
  },
  lightboxThumb: {
    width: '100%',
    height: '100%',
  },

  // --- FEATURED EXPERIENCE CARD STYLES ---
  expFeaturedCard: {
    backgroundColor: '#FAF5FF',
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.lg,
    borderWidth: 1.5,
    borderColor: '#E9D5FF',
  },
  expFeaturedHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  expFeaturedBadgeWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  expFeaturedSubTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: '#7C3AED',
    letterSpacing: 0.8,
  },
  expFeaturedPill: {
    backgroundColor: '#F3E8FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: '#D8B4FE',
  },
  expFeaturedPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#7E22CE',
  },
  expFeaturedTitle: {
    fontSize: FontSize.md,
    fontWeight: '800',
    color: '#1E1B4B',
    lineHeight: 22,
    marginBottom: Spacing.xs + 2,
  },
  expFeaturedMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
    marginBottom: Spacing.sm,
  },
  expFeaturedMetaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  expFeaturedMetaText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  expFeaturedPriceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  expFeaturedPriceText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#065F46',
  },
  expFeaturedReasonBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.md,
    padding: Spacing.sm + 2,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    gap: 3,
  },
  expFeaturedReasonTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: '#6B21A8',
  },
  expFeaturedReasonText: {
    fontSize: 13,
    color: '#334155',
    lineHeight: 19,
  },
  expFeaturedSourcesWrap: {
    marginTop: Spacing.sm,
    paddingTop: Spacing.xs,
    borderTopWidth: 1,
    borderTopColor: '#F3E8FF',
    gap: 4,
  },
  expFeaturedSourcesTitle: {
    fontSize: 10,
    fontWeight: '700',
    color: '#6B7280',
    textTransform: 'uppercase',
  },
  expSourceLinkItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 3,
  },
  expSourceLinkText: {
    flex: 1,
    fontSize: 11,
    color: Colors.blue600,
    fontWeight: '600',
  },
});
