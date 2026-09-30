import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from '@/lib/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WegoLogo } from '@/components/WegoLogo';
import { BorderRadius, Colors, FontSize, Shadow, Spacing } from '@/lib/theme';
import { UserAvatar } from '@/components/UserAvatar';
import { placesApi } from '@/features/places/api/places.api';
import { communityApi } from '@/features/community/api/community.api';
import { SmartImage } from '@/components/SmartImage';
import type { CommunityPostSummary, DiscoveryPlaceItem, ExperienceActivityItem } from '@/lib/types/api.types';
import { DISCOVERY_CATEGORIES, EXPERIENCE_CATEGORIES, EXPERIENCE_CITIES } from './data';

export default function HomeScreen() {
  const [discoveryPlaces, setDiscoveryPlaces] = useState<DiscoveryPlaceItem[]>([]);
  const [isDiscoveryStale, setIsDiscoveryStale] = useState(false);
  const [activeCategory, setActiveCategory] = useState('all');

  // Trải nghiệm địa phương ("Ăn gì, chơi đâu?")
  const [experiences, setExperiences] = useState<ExperienceActivityItem[]>([]);
  const [loadingExp, setLoadingExp] = useState(true);
  const [isExperiencesStale, setIsExperiencesStale] = useState(false);
  const [activeExpCity, setActiveExpCity] = useState('all');
  const [activeExpCategory, setActiveExpCategory] = useState('all');
  const [showAllExp, setShowAllExp] = useState(false);
  const [selectedEvidenceExp, setSelectedEvidenceExp] = useState<ExperienceActivityItem | null>(null);

  const [communityPosts, setCommunityPosts] = useState<CommunityPostSummary[]>([]);
  const [selectedEvidencePlace, setSelectedEvidencePlace] = useState<DiscoveryPlaceItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const fetchData = useCallback(async () => {
    setError('');
    try {
      const [discoveryRes, expRes, postsRes] = await Promise.all([
        placesApi.getDiscoveryPlaces({ limit: 20 }).catch(() => ({ data: [], isStale: false, updatedAt: null, expiresAt: null })),
        placesApi.getExperiences({ limit: 20 }).catch(() => ({ data: [], isStale: false, updatedAt: null, expiresAt: null })),
        communityApi.listPosts({ limit: 6 }).catch(() => ({ data: [], total: 0 })),
      ]);

      setDiscoveryPlaces(discoveryRes?.data || []);
      setIsDiscoveryStale(discoveryRes?.isStale || false);

      setExperiences(expRes?.data || []);
      setIsExperiencesStale(expRes?.isStale || false);

      setCommunityPosts(Array.isArray(postsRes?.data) ? postsRes.data : []);
    } catch {
      setError('Không thể tải một số dữ liệu trang chủ. Hãy thử kéo xuống để làm mới.');
    } finally {
      setLoadingExp(false);
    }
  }, []);

  useEffect(() => {
    fetchData().finally(() => setLoading(false));
  }, [fetchData]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchData();
    setRefreshing(false);
  }, [fetchData]);

  const handleDiscoveryPress = (place: DiscoveryPlaceItem) => {
    if (place.placeType === 'REGION') {
      // Vùng du lịch -> Mở màn hình tìm kiếm theo tên vùng
      router.push({
        pathname: '/(main)/search',
        params: { q: place.name },
      } as never);
    } else {
      // Địa điểm cụ thể -> Mở chi tiết địa điểm
      router.push({
        pathname: '/place-detail',
        params: { id: place.googlePlaceId },
      });
    }
  };

  const handleExperiencePress = (exp: ExperienceActivityItem) => {
    router.push({
      pathname: '/place-detail',
      params: { id: exp.googlePlaceId },
    });
  };

  const goToChat = () => router.push('/chat');

  const currentCityLabel = EXPERIENCE_CITIES.find((c) => c.id === activeExpCity)?.label || 'Toàn quốc';

  const filteredPlaces = activeCategory === 'all'
    ? discoveryPlaces
    : discoveryPlaces.filter((p) => p.category === activeCategory);

  const filteredExperiences = experiences.filter((exp) => {
    const matchCity = activeExpCity === 'all' || exp.city?.toLowerCase().includes(activeExpCity.toLowerCase());
    const matchCategory = activeExpCategory === 'all' || exp.category?.toLowerCase() === activeExpCategory.toLowerCase();
    return matchCity && matchCategory;
  });

  const displayedExperiences = showAllExp ? filteredExperiences : filteredExperiences.slice(0, 4);

  return (
    <SafeAreaView style={styles.safe}>
      {/* Top Header */}
      <View style={styles.header}>
        <WegoLogo variant="blue" size="md" />
        <View style={styles.headerRight}>
          <Pressable
            accessibilityLabel="Trò chuyện AI"
            accessibilityRole="button"
            onPress={goToChat}
            style={styles.iconBtn}
          >
            <Ionicons name="chatbox-outline" size={18} color="#1E293B" />
          </Pressable>
          <Pressable
            accessibilityLabel="Thông báo"
            accessibilityRole="button"
            onPress={() => router.push('/(main)/notifications' as never)}
            style={styles.iconBtn}
          >
            <Ionicons name="notifications-outline" size={18} color="#1E293B" />
          </Pressable>
          <Pressable
            accessibilityLabel="Hồ sơ cá nhân"
            accessibilityRole="button"
            onPress={() => router.push('/(main)/profile' as never)}
          >
            <UserAvatar size={34} style={styles.avatar} />
          </Pressable>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* Search Bar */}
        <View style={styles.searchSection}>
          <Pressable style={styles.searchBar} onPress={goToChat}>
            <Ionicons name="search-outline" size={18} color="#94A3B8" style={{ marginRight: Spacing.xs }} />
            <Text style={styles.searchPlaceholder}>Bạn muốn đi đâu hôm nay?</Text>
            <View style={styles.aiSparklesBtn}>
              <Ionicons name="sparkles" size={16} color="#FFFFFF" />
            </View>
          </Pressable>
        </View>

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={Colors.blue600} />
            <Text style={styles.loadingText}>Đang tải khám phá...</Text>
          </View>
        ) : (
          <>
            {/* Điểm đến đang được quan tâm (Gộp AI Suggestions + Popular Places) */}
            {discoveryPlaces.length > 0 && (
              <View style={styles.section}>
                <View style={styles.discoveryHeader}>
                  <View>
                    <View style={styles.subTitleRow}>
                      <Text style={styles.discoverySubTitle}>XU HƯỚNG DU LỊCH</Text>
                      {isDiscoveryStale && (
                        <View style={styles.staleBadge}>
                          <Text style={styles.staleText}>Cập nhật gần đây</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.sectionTitle}>Điểm đến đang được quan tâm</Text>
                  </View>
                </View>

                {/* Category Filter Pills */}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.categoryScroll}
                >
                  {DISCOVERY_CATEGORIES.map((cat) => {
                    const isActive = activeCategory === cat.id;
                    return (
                      <Pressable
                        key={cat.id}
                        onPress={() => setActiveCategory(cat.id)}
                        style={[styles.catChip, isActive && styles.catChipActive]}
                      >
                        <Ionicons
                          name={cat.icon as any}
                          size={14}
                          color={isActive ? Colors.white : Colors.textPrimary}
                          style={{ marginRight: 4 }}
                        />
                        <Text style={[styles.catText, isActive && styles.catTextActive]}>
                          {cat.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                {/* Cards List */}
                {filteredPlaces.length === 0 ? (
                  <View style={styles.emptyCategoryWrap}>
                    <Text style={styles.emptyText}>Chưa có điểm đến phù hợp trong danh mục này.</Text>
                  </View>
                ) : (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.horizontalScroll}
                  >
                    {filteredPlaces.map((item) => (
                      <Pressable
                        key={item.id}
                        style={styles.discoveryCard}
                        onPress={() => handleDiscoveryPress(item)}
                      >
                        <SmartImage
                          source={item.primaryPhoto?.url ? { uri: item.primaryPhoto.url } : null}
                          categoryInfo={{
                            name: item.name,
                            primaryType: item.category,
                          }}
                          style={styles.cardImage}
                          resizeMode="cover"
                          showIllustrationBadge={true}
                          badgePosition="bottom-left"
                        />

                        {/* Top Badges */}
                        <View style={styles.cardTopRow}>
                          <View style={styles.badgeWrap}>
                            <Ionicons name="flame" size={11} color="#EF4444" style={{ marginRight: 2 }} />
                            <Text style={styles.badgeText}>{item.badge}</Text>
                          </View>

                          <View style={styles.topRightActions}>
                            <View style={styles.typeBadge}>
                              <Text style={styles.typeBadgeText}>
                                {item.placeType === 'REGION' ? 'Khu vực' : 'Địa điểm'}
                              </Text>
                            </View>
                            {item.sources && item.sources.length > 0 && (
                              <Pressable
                                accessibilityLabel="Xem nguồn xu hướng"
                                onPress={(e) => {
                                  e.stopPropagation();
                                  setSelectedEvidencePlace(item);
                                }}
                                style={styles.infoBtn}
                              >
                                <Ionicons name="information-circle" size={16} color="#FFFFFF" />
                              </Pressable>
                            )}
                          </View>
                        </View>

                        {/* Card Content */}
                        <View style={styles.cardInfo}>
                          <Text style={styles.cardTitle} numberOfLines={1}>
                            {item.name}
                          </Text>
                          <Text style={styles.cardAddress} numberOfLines={1}>
                            <Ionicons name="location-outline" size={12} color={Colors.textMuted} /> {item.formattedAddress}
                          </Text>
                          <Text style={styles.cardReason} numberOfLines={2}>
                            {item.reason}
                          </Text>

                          {/* Footer with WEGO only rating */}
                          <View style={styles.cardFooter}>
                            <View style={styles.ratingRow}>
                              {item.wegoRating ? (
                                <>
                                  <Ionicons name="star" size={12} color="#F59E0B" />
                                  <Text style={styles.ratingValue}>{item.wegoRating}</Text>
                                  <Text style={styles.reviewCount}>({item.wegoReviewCount} đánh giá WEGO)</Text>
                                </>
                              ) : (
                                <Text style={styles.noReviewText}>Chưa có đánh giá WEGO</Text>
                              )}
                            </View>

                            <View style={styles.actionBtn}>
                              <Text style={styles.actionBtnText}>
                                {item.placeType === 'REGION' ? 'Khám phá' : 'Chi tiết'}
                              </Text>
                              <Ionicons name="chevron-forward" size={12} color={Colors.blue600} />
                            </View>
                          </View>
                        </View>
                      </Pressable>
                    ))}
                  </ScrollView>
                )}
              </View>
            )}

            {/* Mục "Ăn gì, chơi đâu?" - Local Experiences & Workshops (Danh sách dọc, thẻ ngang) */}
            <View style={styles.section}>
              <View style={styles.discoveryHeader}>
                  <View>
                    <View style={styles.subTitleRow}>
                      <Text style={styles.expSubTitle}>TRẢI NGHIỆM ĐỊA PHƯƠNG</Text>
                      {isExperiencesStale && (
                        <View style={styles.staleBadge}>
                          <Text style={styles.staleText}>Cập nhật gần đây</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.sectionTitle}>Ăn gì, chơi đâu? · {currentCityLabel}</Text>
                  </View>
                </View>

                {/* City Filter Chips */}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.cityScroll}
                >
                  {EXPERIENCE_CITIES.map((city) => {
                    const isActive = activeExpCity === city.id;
                    return (
                      <Pressable
                        key={city.id}
                        onPress={() => setActiveExpCity(city.id)}
                        style={[styles.cityChip, isActive && styles.cityChipActive]}
                      >
                        <Ionicons
                          name="location-sharp"
                          size={12}
                          color={isActive ? Colors.white : Colors.blue600}
                          style={{ marginRight: 3 }}
                        />
                        <Text style={[styles.cityChipText, isActive && styles.cityChipTextActive]}>
                          {city.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                {/* Category Filter Pills */}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.categoryScroll}
                >
                  {EXPERIENCE_CATEGORIES.map((cat) => {
                    const isActive = activeExpCategory === cat.id;
                    return (
                      <Pressable
                        key={cat.id}
                        onPress={() => setActiveExpCategory(cat.id)}
                        style={[styles.catChip, isActive && styles.catChipActive]}
                      >
                        <Ionicons
                          name={cat.icon as any}
                          size={13}
                          color={isActive ? Colors.white : Colors.textPrimary}
                          style={{ marginRight: 4 }}
                        />
                        <Text style={[styles.catText, isActive && styles.catTextActive]}>
                          {cat.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                {/* Vertical List of Experience Horizontal Cards */}
                {loadingExp ? (
                  <View style={styles.expVerticalList}>
                    {[1, 2, 3].map((k) => (
                      <View key={k} style={styles.skeletonCard}>
                        <View style={styles.skeletonThumb} />
                        <View style={styles.skeletonContent}>
                          <View style={styles.skeletonLineTitle} />
                          <View style={styles.skeletonLineSub} />
                          <View style={styles.skeletonLineMeta} />
                        </View>
                      </View>
                    ))}
                  </View>
                ) : filteredExperiences.length === 0 ? (
                  <View style={styles.emptyCategoryWrap}>
                    <Text style={styles.emptyText}>Chưa có trải nghiệm phù hợp với bộ lọc này.</Text>
                  </View>
                ) : (
                  <View style={styles.expVerticalList}>
                    {displayedExperiences.map((exp) => (
                      <Pressable
                        key={exp.id}
                        style={styles.expVerticalItem}
                        onPress={() => handleExperiencePress(exp)}
                      >
                        {/* Ảnh bên trái */}
                        <View style={styles.expThumbWrap}>
                          <SmartImage
                            source={exp.primaryPhoto?.url ? { uri: exp.primaryPhoto.url } : null}
                            categoryInfo={{
                              name: exp.venueName,
                              primaryType: exp.category,
                            }}
                            style={styles.expThumbImage}
                            resizeMode="cover"
                            showIllustrationBadge={false}
                          />
                          {exp.badge ? (
                            <View style={styles.expThumbBadge}>
                              <Text style={styles.expThumbBadgeText} numberOfLines={1}>
                                {exp.badge}
                              </Text>
                            </View>
                          ) : null}
                        </View>

                        {/* Nội dung bên phải */}
                        <View style={styles.expItemRight}>
                          {/* 1. Tên hoạt động làm tiêu đề chính */}
                          <View style={styles.expItemHeaderRow}>
                            <Text style={styles.expItemTitle} numberOfLines={2}>
                              {exp.activityTitle}
                            </Text>
                            {exp.sources && exp.sources.length > 0 && (
                              <Pressable
                                accessibilityLabel="Xem nguồn xác minh"
                                onPress={(e) => {
                                  e.stopPropagation();
                                  setSelectedEvidenceExp(exp);
                                }}
                                style={styles.expSmallInfoBtn}
                              >
                                <Ionicons name="information-circle-outline" size={17} color="#94A3B8" />
                              </Pressable>
                            )}
                          </View>

                          {/* 2. Tên cơ sở/quán xuống dòng phụ */}
                          <View style={styles.expItemSubRow}>
                            <Ionicons name="business" size={12} color={Colors.blue600} />
                            <Text style={styles.expItemVenue} numberOfLines={1}>
                              {exp.venueName}
                            </Text>
                            <Text style={styles.expItemDot}>•</Text>
                            <Text style={styles.expItemCategory}>
                              {exp.category === 'craft'
                                ? 'Thủ công'
                                : exp.category === 'art'
                                  ? 'Nghệ thuật'
                                  : exp.category === 'cooking'
                                    ? 'Ẩm thực'
                                    : exp.category === 'sport'
                                      ? 'Vận động'
                                      : exp.category === 'photobooth'
                                        ? 'Photobooth'
                                        : 'Workshop'}
                            </Text>
                          </View>

                          {/* 3. Dòng thông tin: Khu vực · Giá · Thời lượng */}
                          <View style={styles.expItemMetaRow}>
                            <View style={styles.expMetaItem}>
                              <Ionicons name="location-outline" size={11} color={Colors.textMuted} />
                              <Text style={styles.expItemMetaText} numberOfLines={1}>
                                {exp.district || exp.city}
                              </Text>
                            </View>

                            {exp.duration ? (
                              <View style={styles.expMetaItem}>
                                <Ionicons name="time-outline" size={11} color="#4338CA" />
                                <Text style={[styles.expItemMetaText, { color: '#4338CA' }]}>
                                  {exp.duration}
                                </Text>
                              </View>
                            ) : null}

                            {exp.priceRange ? (
                              <View style={styles.expPricePill}>
                                <Text style={styles.expPriceText}>{exp.priceRange}</Text>
                              </View>
                            ) : null}
                          </View>

                          {/* 4. Dòng lý do / điểm đặc sắc */}
                          {exp.reason ? (
                            <Text style={styles.expItemReason} numberOfLines={2}>
                              {exp.reason}
                            </Text>
                          ) : null}
                        </View>
                      </Pressable>
                    ))}

                    {/* Nút Xem tất cả / Thu gọn */}
                    {filteredExperiences.length > 4 && (
                      <Pressable
                        style={styles.seeMoreExpBtn}
                        onPress={() => setShowAllExp(!showAllExp)}
                      >
                        <Text style={styles.seeMoreExpText}>
                          {showAllExp
                            ? 'Thu gọn bớt'
                            : `Xem tất cả ${filteredExperiences.length} trải nghiệm`}
                        </Text>
                        <Ionicons
                          name={showAllExp ? 'chevron-up' : 'chevron-down'}
                          size={14}
                          color={Colors.textPrimary}
                        />
                      </Pressable>
                    )}
                  </View>
                )}
              </View>

            {/* Community Plans - Redesigned Cards */}
            <View style={styles.section}>
              <View style={styles.aiHeader}>
                <View>
                  <Text style={styles.communitySubTitle}>CHIA SẺ TỪ CỘNG ĐỒNG</Text>
                  <Text style={styles.sectionTitle}>Kế hoạch & Lịch trình</Text>
                </View>
                <Pressable onPress={() => router.push('/(main)/community' as never)}>
                  <Text style={styles.seeAll}>Xem tất cả</Text>
                </Pressable>
              </View>

              {communityPosts.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Text style={styles.emptyText}>Chưa có kế hoạch chia sẻ nào từ cộng đồng.</Text>
                </View>
              ) : (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.horizontalScroll}
                >
                  {communityPosts.map((post) => {
                    const fallbackImages = [
                      'https://images.unsplash.com/photo-1528127269322-539801943592?w=600&auto=format&fit=crop',
                      'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=600&auto=format&fit=crop',
                      'https://images.unsplash.com/photo-1511497584788-87676104235f?w=600&auto=format&fit=crop',
                    ];
                    const chosenImage =
                      post.coverImage ||
                      post.media?.[0]?.url ||
                      fallbackImages[post.id % fallbackImages.length];

                    return (
                      <Pressable
                        key={post.id}
                        style={styles.modernCommunityCard}
                        onPress={() =>
                          router.push({
                            pathname: '/community-plan-detail' as any,
                            params: {
                              id: String(post.id),
                              title: post.title || 'Hành trình khám phá',
                              author: post.user?.fullName || 'Thành viên WEGO',
                              image: chosenImage,
                            },
                          })
                        }
                      >
                        {/* Cover Image with Gradient / Overlay */}
                        <View style={styles.commCardImageWrap}>
                          <Image
                            source={{ uri: chosenImage }}
                            style={styles.commCardImage}
                            resizeMode="cover"
                          />
                          {/* Rating Badge */}
                          {post.experienceRating ? (
                            <View style={styles.commRatingBadge}>
                              <Ionicons name="star" size={11} color="#F59E0B" style={{ marginRight: 2 }} />
                              <Text style={styles.commRatingText}>{post.experienceRating}.0</Text>
                            </View>
                          ) : null}

                          <View style={styles.commDateBadge}>
                            <Text style={styles.commDateText}>
                              {new Date(post.createdAt).toLocaleDateString('vi-VN')}
                            </Text>
                          </View>
                        </View>

                        {/* Card Body */}
                        <View style={styles.commCardBody}>
                          {/* User Author Row */}
                          <View style={styles.commAuthorRow}>
                            <UserAvatar
                              size={24}
                              url={post.user?.avatarUrl}
                              name={post.user?.fullName}
                            />
                            <Text style={styles.commAuthorName} numberOfLines={1}>
                              {post.user?.fullName || 'Thành viên WEGO'}
                            </Text>
                            <View style={styles.commVerifiedPill}>
                              <Text style={styles.commVerifiedText}>Lịch trình</Text>
                            </View>
                          </View>

                          {/* Title */}
                          <Text style={styles.commCardTitle} numberOfLines={2}>
                            {post.title || post.content.slice(0, 45)}
                          </Text>

                          {/* Snippet */}
                          <Text style={styles.commCardSnippet} numberOfLines={2}>
                            {post.content}
                          </Text>

                          {/* Footer: Likes, Comments, Action */}
                          <View style={styles.commCardFooter}>
                            <View style={styles.commInteractions}>
                              <View style={styles.commPill}>
                                <Ionicons name="heart" size={12} color="#EF4444" />
                                <Text style={styles.commPillText}>{post.likeCount}</Text>
                              </View>
                              <View style={styles.commPill}>
                                <Ionicons name="chatbubble-outline" size={12} color={Colors.textMuted} />
                                <Text style={styles.commPillText}>{post.commentCount}</Text>
                              </View>
                            </View>

                            <View style={styles.commExploreBtn}>
                              <Text style={styles.commExploreText}>Khám phá</Text>
                              <Ionicons name="arrow-forward" size={12} color={Colors.blue600} />
                            </View>
                          </View>
                        </View>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              )}
            </View>

            <View style={{ height: Spacing.xxl }} />
          </>
        )}
      </ScrollView>

      {/* Evidence Modal: Nguồn xu hướng */}
      <Modal
        visible={Boolean(selectedEvidencePlace)}
        animationType="fade"
        transparent
        onRequestClose={() => setSelectedEvidencePlace(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalSubTitle}>VÌ SAO ĐƯỢC GỢI Ý?</Text>
                <Text style={styles.modalTitle}>{selectedEvidencePlace?.name}</Text>
              </View>
              <Pressable
                onPress={() => setSelectedEvidencePlace(null)}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={20} color={Colors.textPrimary} />
              </Pressable>
            </View>

            <Text style={styles.modalReason}>{selectedEvidencePlace?.reason}</Text>

            <Text style={styles.sourcesHeader}>Các nguồn bài viết đã được đối chiếu:</Text>

            <ScrollView style={styles.sourcesList} showsVerticalScrollIndicator={false}>
              {selectedEvidencePlace?.sources?.map((src, idx) => (
                <Pressable
                  key={idx}
                  onPress={() => {
                    if (src.url) Linking.openURL(src.url).catch(() => {});
                  }}
                  style={styles.sourceItem}
                >
                  <View style={styles.sourceItemTop}>
                    <Text style={styles.sourceTitle} numberOfLines={2}>
                      {src.title || 'Bài viết du lịch'}
                    </Text>
                    {src.isRecent && (
                      <View style={styles.recentSourceBadge}>
                        <Text style={styles.recentSourceText}>≤ 30 ngày</Text>
                      </View>
                    )}
                  </View>
                  <View style={styles.sourceItemBottom}>
                    <Text style={styles.sourceDate}>
                      {src.publishedDate ? new Date(src.publishedDate).toLocaleDateString('vi-VN') : 'Gần đây'}
                    </Text>
                    <View style={styles.sourceLinkWrap}>
                      <Text style={styles.sourceLinkText}>Xem nguồn</Text>
                      <Ionicons name="open-outline" size={12} color={Colors.blue600} />
                    </View>
                  </View>
                </Pressable>
              ))}
            </ScrollView>

            <Pressable
              style={styles.closeFullBtn}
              onPress={() => setSelectedEvidencePlace(null)}
            >
              <Text style={styles.closeFullBtnText}>Đóng</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Evidence Modal: Nguồn xác minh trải nghiệm ("Ăn gì, chơi đâu?") */}
      <Modal
        visible={Boolean(selectedEvidenceExp)}
        animationType="fade"
        transparent
        onRequestClose={() => setSelectedEvidenceExp(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalSubTitle}>XÁC MINH TRẢI NGHIỆM THỰC TẾ</Text>
                <Text style={styles.modalTitle}>{selectedEvidenceExp?.activityTitle}</Text>
              </View>
              <Pressable
                onPress={() => setSelectedEvidenceExp(null)}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={20} color={Colors.textPrimary} />
              </Pressable>
            </View>

            <View style={styles.modalVenueBadgeWrap}>
              <Ionicons name="business" size={13} color={Colors.blue600} />
              <Text style={styles.modalVenueText}>{selectedEvidenceExp?.venueName}</Text>
              <Text style={styles.modalVenueCity}>• {selectedEvidenceExp?.city}</Text>
            </View>

            <Text style={styles.modalReason}>{selectedEvidenceExp?.reason}</Text>

            <Text style={styles.sourcesHeader}>Nguồn bài viết/thông báo chứng minh cơ sở có hoạt động này:</Text>

            <ScrollView style={styles.sourcesList} showsVerticalScrollIndicator={false}>
              {selectedEvidenceExp?.sources?.map((src, idx) => (
                <Pressable
                  key={idx}
                  onPress={() => {
                    if (src.url) Linking.openURL(src.url).catch(() => {});
                  }}
                  style={styles.sourceItem}
                >
                  <View style={styles.sourceItemTop}>
                    <Text style={styles.sourceTitle} numberOfLines={2}>
                      {src.title || 'Thông tin workshop / hoạt động'}
                    </Text>
                    {src.isRecent && (
                      <View style={styles.recentSourceBadge}>
                        <Text style={styles.recentSourceText}>Mới</Text>
                      </View>
                    )}
                  </View>
                  <View style={styles.sourceItemBottom}>
                    <Text style={styles.sourceDate}>
                      {src.publishedDate ? new Date(src.publishedDate).toLocaleDateString('vi-VN') : 'Bài viết/bài đăng cơ sở'}
                    </Text>
                    <View style={styles.sourceLinkWrap}>
                      <Text style={styles.sourceLinkText}>Mở liên kết</Text>
                      <Ionicons name="open-outline" size={12} color={Colors.blue600} />
                    </View>
                  </View>
                </Pressable>
              ))}
            </ScrollView>

            <Pressable
              style={styles.closeFullBtn}
              onPress={() => setSelectedEvidenceExp(null)}
            >
              <Text style={styles.closeFullBtnText}>Đóng</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Extended FAB: Trợ lý Wego */}
      <Pressable style={styles.fab} onPress={goToChat}>
        <LinearGradient
          colors={['#1E293B', '#0F172A']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.fabGradient}
        >
          <Ionicons name="sparkles" size={15} color="#FFFFFF" />
          <Text style={styles.fabText}>Trợ lý Wego</Text>
        </LinearGradient>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  scrollContent: {
    paddingBottom: Spacing.lg,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.white,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.inputBg,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.separator,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: Colors.blue400,
  },
  searchSection: {
    backgroundColor: Colors.white,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.separator,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.inputBg,
    borderRadius: BorderRadius.full,
    paddingLeft: Spacing.md,
    height: 48,
    borderWidth: 1.5,
    borderColor: Colors.inputBorder,
  },
  searchPlaceholder: {
    flex: 1,
    color: Colors.blue200,
    fontSize: FontSize.base,
  },
  aiSparklesBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.blue500,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
    ...Shadow.button,
  },
  errorBox: {
    marginHorizontal: Spacing.md,
    marginBottom: Spacing.sm,
    padding: Spacing.sm,
    backgroundColor: '#FEF2F2',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  errorText: {
    fontSize: 12,
    color: '#B91C1C',
    textAlign: 'center',
  },
  loadingContainer: {
    paddingVertical: Spacing.xxl * 2,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: Spacing.md,
    color: Colors.textMuted,
  },
  section: {
    paddingHorizontal: Spacing.lg,
    marginTop: Spacing.md,
    gap: Spacing.md,
  },
  discoveryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  subTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  discoverySubTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.blue500,
    letterSpacing: 1,
  },
  staleBadge: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: BorderRadius.full,
  },
  staleText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#B45309',
  },
  sectionTitle: {
    fontSize: FontSize.md,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: 2,
  },
  categoryScroll: {
    gap: Spacing.xs,
    paddingVertical: 2,
  },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  catChipActive: {
    backgroundColor: '#1E293B',
    borderColor: '#1E293B',
  },
  catText: {
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  catTextActive: {
    color: Colors.white,
  },
  horizontalScroll: {
    paddingVertical: Spacing.xs,
  },
  discoveryCard: {
    width: 260,
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    marginRight: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.separator,
    ...Shadow.card,
  },
  cardImage: {
    width: '100%',
    height: 140,
  },
  cardTopRow: {
    position: 'absolute',
    top: Spacing.sm,
    left: Spacing.sm,
    right: Spacing.sm,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  badgeWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
    ...Shadow.button,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  topRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  typeBadge: {
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: BorderRadius.full,
  },
  typeBadgeText: {
    fontSize: 9,
    fontWeight: '700',
    color: Colors.white,
  },
  infoBtn: {
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    borderRadius: 12,
    padding: 3,
  },
  cardInfo: {
    padding: Spacing.md,
    gap: Spacing.xs,
  },
  cardTitle: {
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  cardAddress: {
    fontSize: 11,
    color: Colors.textMuted,
  },
  cardReason: {
    fontSize: 12,
    color: Colors.textMuted,
    lineHeight: 16,
    marginTop: 2,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.sm,
    paddingTop: Spacing.xs,
    borderTopWidth: 1,
    borderTopColor: Colors.separator,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  ratingValue: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  reviewCount: {
    fontSize: 10,
    color: Colors.textMuted,
  },
  noReviewText: {
    fontSize: 10,
    color: Colors.textMuted,
    fontStyle: 'italic',
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  actionBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.blue600,
  },
  emptyCategoryWrap: {
    padding: Spacing.lg,
    alignItems: 'center',
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.separator,
  },
  emptyBox: {
    padding: Spacing.lg,
    alignItems: 'center',
  },
  emptyText: {
    color: Colors.textMuted,
    fontSize: FontSize.sm,
  },
  seeAll: {
    fontSize: FontSize.sm,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  aiHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  // --- EXPERIENCE SECTION STYLES ("ĂN GÌ, CHƠI ĐÂU?") ---
  expSubTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: '#0D9488', // Teal accent
    letterSpacing: 1,
  },
  cityScroll: {
    gap: Spacing.xs,
    paddingVertical: 2,
    marginBottom: 4,
  },
  cityChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  cityChipActive: {
    backgroundColor: '#0D9488',
    borderColor: '#0D9488',
  },
  cityChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  cityChipTextActive: {
    color: Colors.white,
  },
  // --- EXPERIENCE SECTION STYLES (Vertical List of Horizontal Cards) ---
  expVerticalList: {
    gap: Spacing.sm,
  },
  expVerticalItem: {
    flexDirection: 'row',
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    padding: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.separator,
    ...Shadow.card,
  },
  expThumbWrap: {
    width: 94,
    height: 94,
    borderRadius: BorderRadius.md,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#E2E8F0',
  },
  expThumbImage: {
    width: '100%',
    height: '100%',
  },
  expThumbBadge: {
    position: 'absolute',
    bottom: 4,
    left: 4,
    right: 4,
    backgroundColor: 'rgba(15, 23, 42, 0.82)',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 3,
  },
  expThumbBadgeText: {
    fontSize: 8.5,
    fontWeight: '700',
    color: Colors.white,
    textAlign: 'center',
  },
  expItemRight: {
    flex: 1,
    marginLeft: Spacing.sm,
    justifyContent: 'space-between',
  },
  expItemHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 4,
  },
  expItemTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
    lineHeight: 18,
  },
  expSmallInfoBtn: {
    padding: 2,
  },
  expItemSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  expItemVenue: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.blue600,
    flexShrink: 1,
  },
  expItemDot: {
    fontSize: 11,
    color: Colors.textMuted,
  },
  expItemCategory: {
    fontSize: 11,
    color: Colors.textMuted,
    fontWeight: '500',
  },
  expItemMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  expMetaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  expItemMetaText: {
    fontSize: 10,
    color: Colors.textMuted,
    fontWeight: '500',
  },
  expPricePill: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 3,
  },
  expPriceText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#047857',
  },
  expItemReason: {
    fontSize: 11,
    color: Colors.textMuted,
    lineHeight: 15,
    marginTop: 4,
  },
  seeMoreExpBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginTop: Spacing.xs,
    gap: 4,
  },
  seeMoreExpText: {
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Colors.textPrimary,
  },

  // --- SKELETON LOADING STYLES ---
  skeletonCard: {
    flexDirection: 'row',
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    padding: Spacing.sm,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    ...Shadow.card,
  },
  skeletonThumb: {
    width: 94,
    height: 94,
    borderRadius: BorderRadius.md,
    backgroundColor: '#E2E8F0',
  },
  skeletonContent: {
    flex: 1,
    marginLeft: Spacing.sm,
    justifyContent: 'space-around',
    paddingVertical: 4,
  },
  skeletonLineTitle: {
    width: '80%',
    height: 15,
    borderRadius: 4,
    backgroundColor: '#E2E8F0',
  },
  skeletonLineSub: {
    width: '50%',
    height: 12,
    borderRadius: 4,
    backgroundColor: '#F1F5F9',
  },
  skeletonLineMeta: {
    width: '65%',
    height: 11,
    borderRadius: 4,
    backgroundColor: '#F1F5F9',
  },

  // --- MODERN COMMUNITY PLANS STYLES ---
  communitySubTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: '#7C3AED',
    letterSpacing: 1,
  },
  modernCommunityCard: {
    width: 275,
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    marginRight: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.separator,
    ...Shadow.card,
  },
  commCardImageWrap: {
    width: '100%',
    height: 140,
    position: 'relative',
    backgroundColor: '#E2E8F0',
  },
  commCardImage: {
    width: '100%',
    height: '100%',
  },
  commRatingBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: BorderRadius.full,
    ...Shadow.button,
  },
  commRatingText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#B45309',
  },
  commDateBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: BorderRadius.full,
  },
  commDateText: {
    fontSize: 9,
    fontWeight: '700',
    color: Colors.white,
  },
  commCardBody: {
    padding: Spacing.md,
    gap: 4,
  },
  commAuthorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginBottom: 2,
  },
  commAuthorName: {
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  commVerifiedPill: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  commVerifiedText: {
    fontSize: 9,
    fontWeight: '700',
    color: Colors.blue600,
  },
  commCardTitle: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Colors.textPrimary,
    lineHeight: 18,
  },
  commCardSnippet: {
    fontSize: 11,
    color: Colors.textMuted,
    lineHeight: 15,
  },
  commCardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.xs,
    paddingTop: Spacing.xs,
    borderTopWidth: 1,
    borderTopColor: Colors.separator,
  },
  commInteractions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  commPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  commPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  commExploreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  commExploreText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.blue600,
  },

  fab: {
    position: 'absolute',
    bottom: Spacing.xl,
    right: Spacing.lg,
    borderRadius: BorderRadius.full,
    overflow: 'hidden',
    ...Shadow.button,
  },
  fabGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    gap: Spacing.xs,
  },
  fabText: {
    color: Colors.white,
    fontSize: FontSize.sm,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.lg,
  },
  modalContent: {
    width: '100%',
    maxHeight: '80%',
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    ...Shadow.card,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: Spacing.sm,
  },
  modalSubTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.blue500,
    letterSpacing: 1,
  },
  modalTitle: {
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: 2,
  },
  modalVenueBadgeWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F0F9FF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    marginBottom: Spacing.xs,
    alignSelf: 'flex-start',
  },
  modalVenueText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.blue700,
  },
  modalVenueCity: {
    fontSize: 11,
    color: Colors.textMuted,
  },
  modalCloseBtn: {
    padding: 4,
  },
  modalReason: {
    fontSize: FontSize.sm,
    color: Colors.textMuted,
    lineHeight: 20,
    marginBottom: Spacing.md,
  },
  sourcesHeader: {
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  sourcesList: {
    maxHeight: 220,
    marginBottom: Spacing.md,
  },
  sourceItem: {
    backgroundColor: Colors.inputBg,
    borderRadius: BorderRadius.md,
    padding: Spacing.sm,
    marginBottom: Spacing.xs,
    borderWidth: 1,
    borderColor: Colors.separator,
  },
  sourceItemTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  sourceTitle: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textPrimary,
    lineHeight: 16,
  },
  recentSourceBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
  },
  recentSourceText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#15803D',
  },
  sourceItemBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  sourceDate: {
    fontSize: 10,
    color: Colors.textMuted,
  },
  sourceLinkWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  sourceLinkText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.blue600,
  },
  closeFullBtn: {
    backgroundColor: '#1E293B',
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
    alignItems: 'center',
  },
  closeFullBtnText: {
    color: Colors.white,
    fontSize: FontSize.sm,
    fontWeight: '700',
  },
});
