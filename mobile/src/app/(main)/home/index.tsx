import { useResponsiveStyles, useThemeColor } from '@/lib/theme-provider';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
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
import { MainTopBar } from '@/components/MainTopBar';
import { BorderRadius, Colors, FontSize, Shadow, Spacing } from '@/lib/theme';
import { placesApi } from '@/features/places/api/places.api';
import { getHomeRecommendations } from '@/features/places/api/home-recommendations';
import { useAuth } from '@/lib/auth-store';
import { SmartImage } from '@/components/SmartImage';
import type { DiscoveryPlaceItem, ExperienceActivityItem } from '@/lib/types/api.types';
import {
  DISCOVERY_CATEGORIES,
  EXPERIENCE_CITIES,
  EXPERIENCE_TABS,
  PLAY_CATEGORIES,
  FOOD_CATEGORIES,
} from './data';
import {
  DiscoveryCardSkeleton,
  ExperienceCardSkeleton,
  HomeOverviewSkeleton,
} from '@/components/ui/SkeletonPlaceholder';

export default function HomeScreen() {
  const styles = useResponsiveStyles(baseStyles, compactStyles);
  const themeColor = useThemeColor();
  const { user } = useAuth();
  const userId = user?.id;

  const [discoveryPlaces, setDiscoveryPlaces] = useState<DiscoveryPlaceItem[]>([]);
  const [activeCategory, setActiveCategory] = useState('all');
  const activeCategoryRef = useRef('all');
  const discoveryRequestRef = useRef(0);
  const [loadingDiscovery, setLoadingDiscovery] = useState(true);

  // Trải nghiệm địa phương ("Ăn gì, chơi đâu?")
  const [experiences, setExperiences] = useState<ExperienceActivityItem[]>([]);
  const [loadingExp, setLoadingExp] = useState(true);
  const [isExperiencesStale, setIsExperiencesStale] = useState(false);
  const [activeExpCity, setActiveExpCity] = useState('all');
  const [activeExpTab, setActiveExpTab] = useState<'food' | 'play'>('food');
  const [activeExpPlayCategory, setActiveExpPlayCategory] = useState('all');
  const [activeExpFoodCategory, setActiveExpFoodCategory] = useState('all');
  const [showAllExp, setShowAllExp] = useState(false);
  const [selectedEvidenceExp, setSelectedEvidenceExp] = useState<ExperienceActivityItem | null>(
    null,
  );

  const [selectedEvidencePlace, setSelectedEvidencePlace] = useState<DiscoveryPlaceItem | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [discoveryFailed, setDiscoveryFailed] = useState(false);
  const [experiencesFailed, setExperiencesFailed] = useState(false);
  const fetchingRef = useRef(false);
  const fetchReqSeqRef = useRef(0);
  const lastFetchTimeRef = useRef(0);
  const lastFetchUserRef = useRef<number | undefined>(undefined);
  const error = [
    discoveryFailed ? 'điểm đến' : '',
    experiencesFailed ? 'trải nghiệm địa phương' : '',
  ]
    .filter(Boolean)
    .join(' và ');

  const fetchDiscovery = useCallback(
    async (category: string) => {
      const requestId = ++discoveryRequestRef.current;
      setLoadingDiscovery(true);
      setDiscoveryFailed(false);
      try {
        const response = await getHomeRecommendations(Boolean(userId), category);
        if (requestId !== discoveryRequestRef.current) return false;
        setDiscoveryPlaces(response.data);
        return true;
      } catch {
        if (requestId === discoveryRequestRef.current) setDiscoveryFailed(true);
        return false;
      } finally {
        if (requestId === discoveryRequestRef.current) setLoadingDiscovery(false);
      }
    },
    [userId],
  );

  const fetchData = useCallback(
    async (isForceRefresh = false) => {
      if (fetchingRef.current && !isForceRefresh) return;
      fetchingRef.current = true;
      const seq = ++fetchReqSeqRef.current;
      setRefreshing(true);
      try {
        const [discoveryRes, expRes] = await Promise.allSettled([
          fetchDiscovery(activeCategoryRef.current),
          placesApi.getExperiences({ limit: 100 }),
        ]);

        if (seq !== fetchReqSeqRef.current) return;
        setExperiencesFailed(expRes.status === 'rejected');
        if (expRes.status === 'fulfilled') {
          setExperiences(expRes.value.data || []);
          setIsExperiencesStale(expRes.value.isStale || false);
        }
        if (
          discoveryRes.status === 'fulfilled' &&
          discoveryRes.value &&
          expRes.status === 'fulfilled'
        ) {
          lastFetchTimeRef.current = Date.now();
          lastFetchUserRef.current = userId;
        } else {
          lastFetchTimeRef.current = 0;
        }
      } finally {
        if (seq === fetchReqSeqRef.current) {
          fetchingRef.current = false;
          setRefreshing(false);
          setLoadingExp(false);
          setLoading(false);
        }
      }
    },
    [fetchDiscovery, userId],
  );

  useFocusEffect(
    useCallback(() => {
      const isFresh = Date.now() - lastFetchTimeRef.current < 15_000;
      const userChanged = lastFetchUserRef.current !== userId;
      if (!userChanged && lastFetchTimeRef.current > 0 && isFresh) return;
      void fetchData(userChanged);
    }, [fetchData, userId]),
  );

  const onRefresh = useCallback(async () => {
    await fetchData(true);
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
      params: {
        id: exp.googlePlaceId,
        expActivityTitle: exp.activityTitle,
        expCategory: exp.category,
        expVenueName: exp.venueName,
        expCity: exp.city,
        expDistrict: exp.district || undefined,
        expPriceRange: exp.priceRange || undefined,
        expDuration: exp.duration || undefined,
        expBadge: exp.badge || undefined,
        expReason: exp.reason || undefined,
        expPhotoUrl: exp.primaryPhoto?.url || undefined,
        expSources: exp.sources ? JSON.stringify(exp.sources) : undefined,
      },
    });
  };

  const goToChat = () => router.push('/chat');
  const goToSearch = () => router.push('/(main)/search' as never);

  const currentCityLabel =
    EXPERIENCE_CITIES.find((c) => c.id === activeExpCity)?.label || 'Toàn quốc';

  const filteredPlaces =
    activeCategory === 'all'
      ? discoveryPlaces
      : discoveryPlaces.filter((p) => p.category === activeCategory);

  const cityTabExperiences = experiences.filter((exp) => {
    const matchCity =
      activeExpCity === 'all' || exp.city?.toLowerCase().includes(activeExpCity.toLowerCase());
    const isFood = ['food', 'drink', 'dessert'].includes(exp.category?.toLowerCase());
    const matchTab = activeExpTab === 'food' ? isFood : !isFood;
    return matchCity && matchTab;
  });

  const filteredExperiences = cityTabExperiences.filter((exp) => {
    if (activeExpTab === 'play') {
      if (activeExpPlayCategory !== 'all') {
        const cat = (exp.category || '').toLowerCase();
        const title = (exp.activityTitle || '').toLowerCase();
        const reason = (exp.reason || '').toLowerCase();
        const badge = (exp.badge || '').toLowerCase();

        if (activeExpPlayCategory === 'workshop') {
          return cat === 'workshop' || title.includes('workshop') || badge.includes('workshop');
        }
        if (activeExpPlayCategory === 'cooking') {
          return (
            cat === 'cooking' ||
            title.includes('nấu') ||
            title.includes('làm bánh') ||
            title.includes('pha chế') ||
            title.includes('ẩm thực') ||
            reason.includes('nấu') ||
            reason.includes('làm bánh')
          );
        }
        if (activeExpPlayCategory === 'craft') {
          return (
            cat === 'craft' ||
            title.includes('gốm') ||
            title.includes('nến') ||
            title.includes('thủ công') ||
            title.includes('len') ||
            title.includes('da') ||
            title.includes('móc khóa') ||
            title.includes('handmade') ||
            reason.includes('thủ công')
          );
        }
        if (activeExpPlayCategory === 'art') {
          return (
            cat === 'art' ||
            title.includes('vẽ') ||
            title.includes('tranh') ||
            title.includes('tô tượng') ||
            title.includes('cổ phục') ||
            title.includes('nghệ thuật') ||
            reason.includes('vẽ') ||
            reason.includes('tranh')
          );
        }
        if (activeExpPlayCategory === 'sport') {
          return (
            cat === 'sport' ||
            title.includes('bắn cung') ||
            title.includes('bida') ||
            title.includes('board game') ||
            title.includes('leo núi') ||
            title.includes('vận động') ||
            title.includes('thể thao') ||
            badge.includes('vận động') ||
            badge.includes('thể thao')
          );
        }
        if (activeExpPlayCategory === 'outdoor') {
          return (
            cat === 'outdoor' ||
            title.includes('dã ngoại') ||
            title.includes('picnic') ||
            title.includes('dâu') ||
            title.includes('cắm trại') ||
            title.includes('ngoài trời') ||
            title.includes('hái dâu') ||
            title.includes('sông') ||
            title.includes('biển') ||
            title.includes('sup') ||
            title.includes('đạp xe') ||
            title.includes('rừng') ||
            reason.includes('dã ngoại') ||
            reason.includes('picnic') ||
            reason.includes('cắm trại')
          );
        }
        if (activeExpPlayCategory === 'photobooth') {
          return (
            cat === 'photobooth' ||
            title.includes('photobooth') ||
            title.includes('chụp ảnh') ||
            title.includes('studio') ||
            title.includes('film') ||
            reason.includes('photobooth') ||
            reason.includes('chụp ảnh')
          );
        }
        return cat === activeExpPlayCategory.toLowerCase();
      }
    } else {
      if (activeExpFoodCategory !== 'all') {
        const title = (exp.activityTitle || '').toLowerCase();
        const badge = (exp.badge || '').toLowerCase();
        const reason = (exp.reason || '').toLowerCase();
        const cat = (exp.category || '').toLowerCase();

        if (activeExpFoodCategory === 'trending') {
          return (
            badge.includes('quan tâm') ||
            badge.includes('trend') ||
            badge.includes('mới nổi') ||
            badge.includes('hot') ||
            badge.includes('mới') ||
            reason.includes('trend') ||
            reason.includes('mới nổi') ||
            reason.includes('sốt') ||
            reason.includes('xếp hàng') ||
            reason.includes('hot') ||
            reason.includes('“hot”') ||
            reason.includes('bùng nổ') ||
            reason.includes('thu hút')
          );
        }

        if (activeExpFoodCategory === 'specialty') {
          return (
            badge.includes('đặc sản') ||
            badge.includes('vặt') ||
            title.includes('đặc sản') ||
            reason.includes('đặc sản') ||
            cat === 'dessert' ||
            cat === 'drink' ||
            title.includes('ăn vặt') ||
            reason.includes('ăn vặt') ||
            title.includes('chè') ||
            title.includes('bánh tráng') ||
            badge.includes('ăn vặt') ||
            title.includes('kem') ||
            reason.includes('kem') ||
            reason.includes('đà lạt') ||
            reason.includes('xứ quảng') ||
            reason.includes('miền trung') ||
            reason.includes('sài gòn') ||
            reason.includes('hà nội') ||
            reason.includes('cổ truyền') ||
            reason.includes('truyền thống') ||
            badge.includes('truyền thống')
          );
        }

        if (activeExpFoodCategory === 'daily') {
          const isSweetOrDrink = cat === 'dessert' || cat === 'drink';
          return cat === 'food' && !isSweetOrDrink;
        }

        return true;
      }
    }
    return true;
  });

  // Tự động dùng fallback danh sách trải nghiệm của thành phố/tab nếu bộ lọc chi tiết không có kết quả
  const activeExperiences =
    filteredExperiences.length > 0 ? filteredExperiences : cityTabExperiences;

  const displayedExperiences = showAllExp ? activeExperiences : activeExperiences.slice(0, 6);

  return (
    <SafeAreaView style={styles.safe}>
      {/* Top Header */}
      <MainTopBar />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* Search Bar */}
        <View style={styles.searchSection}>
          <Pressable style={styles.searchBar} onPress={goToSearch}>
            <Ionicons
              name="search-outline"
              size={18}
              color={themeColor('#94A3B8')}
              style={{ marginRight: Spacing.xs }}
            />
            <Text style={styles.searchPlaceholder}>Bạn muốn đi đâu hôm nay?</Text>
            <Pressable
              style={styles.aiSparklesBtn}
              onPress={(e) => {
                e.stopPropagation();
                goToChat();
              }}
              hitSlop={8}
              accessibilityLabel="Trợ lý AI WeGo"
            >
              <Ionicons name="sparkles" size={16} color={themeColor('#FFFFFF')} />
            </Pressable>
          </Pressable>
        </View>

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText} accessibilityLiveRegion="polite">
              Không thể cập nhật {error}. Vui lòng kiểm tra kết nối và thử lại.
              {discoveryPlaces.length > 0 || experiences.length > 0
                ? ' Dữ liệu đã tải vẫn được giữ lại.'
                : ''}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={onRefresh}
              disabled={refreshing}
              style={styles.retryButton}
            >
              <Text style={styles.retryText}>{refreshing ? 'Đang thử lại…' : 'Thử lại'}</Text>
            </Pressable>
          </View>
        ) : null}

        {loading ? (
          <HomeOverviewSkeleton />
        ) : (
          <>
            {/* Điểm đến đang được quan tâm (Gộp AI Suggestions + Popular Places) */}
            <View style={styles.section}>
              <View style={styles.discoveryHeader}>
                <View>
                  <View style={styles.subTitleRow}>
                    <Text style={styles.discoverySubTitle}>DÀNH RIÊNG CHO BẠN</Text>
                  </View>
                  <Text style={styles.sectionTitle}>Địa điểm gợi ý</Text>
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
                      onPress={() => {
                        if (activeCategoryRef.current === cat.id) return;
                        activeCategoryRef.current = cat.id;
                        setActiveCategory(cat.id);
                        void fetchDiscovery(cat.id);
                      }}
                      style={[styles.catChip, isActive && styles.catChipActive]}
                    >
                      <Ionicons
                        name={cat.icon as any}
                        size={14}
                        color={themeColor(isActive ? Colors.white : Colors.textPrimary)}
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
              {loadingDiscovery && filteredPlaces.length === 0 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.horizontalScroll}
                >
                  {[1, 2, 3].map((k) => (
                    <DiscoveryCardSkeleton key={k} />
                  ))}
                </ScrollView>
              ) : filteredPlaces.length === 0 ? (
                <View style={styles.emptyCategoryWrap}>
                  <Text style={styles.emptyText}>
                    {discoveryFailed
                      ? 'Không thể tải điểm đến. Bấm Thử lại ở trên hoặc kéo xuống để tải lại.'
                      : 'Chưa có điểm đến phù hợp trong danh mục này.'}
                  </Text>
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
                          <Ionicons
                            name="flame"
                            size={11}
                            color={themeColor('#EF4444')}
                            style={{ marginRight: 2 }}
                          />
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
                              <Ionicons
                                name="information-circle"
                                size={16}
                                color={themeColor('#FFFFFF')}
                              />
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
                          <Ionicons
                            name="location-outline"
                            size={12}
                            color={themeColor(Colors.textMuted)}
                          />{' '}
                          {item.formattedAddress}
                        </Text>
                        <Text style={styles.cardReason} numberOfLines={2}>
                          {item.reason}
                        </Text>

                        {/* Footer with WEGO only rating */}
                        <View style={styles.cardFooter}>
                          <View style={styles.ratingRow}>
                            {item.wegoRating ? (
                              <>
                                <Ionicons name="star" size={12} color={themeColor('#F59E0B')} />
                                <Text style={styles.ratingValue}>{item.wegoRating}</Text>
                                <Text style={styles.reviewCount}>
                                  ({item.wegoReviewCount} đánh giá WEGO)
                                </Text>
                              </>
                            ) : (
                              <Text style={styles.noReviewText}>Chưa có đánh giá WEGO</Text>
                            )}
                          </View>

                          <View style={styles.actionBtn}>
                            <Text style={styles.actionBtnText}>
                              {item.placeType === 'REGION' ? 'Khám phá' : 'Chi tiết'}
                            </Text>
                            <Ionicons
                              name="chevron-forward"
                              size={12}
                              color={themeColor(Colors.blue600)}
                            />
                          </View>
                        </View>
                      </View>
                    </Pressable>
                  ))}
                </ScrollView>
              )}
            </View>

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
                        color={themeColor(isActive ? Colors.white : Colors.blue600)}
                        style={{ marginRight: 3 }}
                      />
                      <Text style={[styles.cityChipText, isActive && styles.cityChipTextActive]}>
                        {city.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {/* Segmented Switch: "Ăn gì?" / "Chơi đâu?" */}
              <View style={styles.expTabContainer}>
                {EXPERIENCE_TABS.map((tab) => {
                  const isActive = activeExpTab === tab.id;
                  return (
                    <Pressable
                      key={tab.id}
                      onPress={() => setActiveExpTab(tab.id)}
                      style={[styles.expTabBtn, isActive && styles.expTabBtnActive]}
                    >
                      <Ionicons
                        name={tab.id === 'food' ? 'restaurant' : 'sparkles'}
                        size={14}
                        color={themeColor(isActive ? Colors.blue600 : Colors.textMuted)}
                        style={{ marginRight: 6 }}
                      />
                      <Text style={[styles.expTabText, isActive && styles.expTabTextActive]}>
                        {tab.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* Category Filter Pills for "Ăn gì?" or "Chơi đâu?" */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.expCategoryScroll}
              >
                {(activeExpTab === 'play' ? PLAY_CATEGORIES : FOOD_CATEGORIES).map((cat) => {
                  const currentActive =
                    activeExpTab === 'play' ? activeExpPlayCategory : activeExpFoodCategory;
                  const isActive = currentActive === cat.id;
                  return (
                    <Pressable
                      key={cat.id}
                      onPress={() => {
                        if (activeExpTab === 'play') {
                          setActiveExpPlayCategory(cat.id);
                        } else {
                          setActiveExpFoodCategory(cat.id);
                        }
                      }}
                      style={[styles.catChip, isActive && styles.catChipActive]}
                    >
                      <Ionicons
                        name={cat.icon as any}
                        size={13}
                        color={themeColor(isActive ? Colors.white : Colors.textPrimary)}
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
              {loadingExp && experiences.length === 0 ? (
                <View style={styles.expVerticalList}>
                  {[1, 2, 3].map((k) => (
                    <ExperienceCardSkeleton key={k} />
                  ))}
                </View>
              ) : activeExperiences.length === 0 ? (
                <View style={styles.emptyCategoryWrap}>
                  <Text style={styles.emptyText}>
                    {experiencesFailed && experiences.length === 0
                      ? 'Không thể tải trải nghiệm địa phương. Bấm Thử lại ở trên hoặc kéo xuống để tải lại.'
                      : `Chưa có ${activeExpTab === 'food' ? 'món ngon' : 'hoạt động trải nghiệm'} phù hợp tại khu vực này.`}
                  </Text>
                </View>
              ) : (
                <View style={styles.expVerticalList}>
                  {displayedExperiences.map((exp) => {
                    const isFoodItem = ['food', 'drink', 'dessert'].includes(
                      exp.category?.toLowerCase(),
                    );
                    const isTrending =
                      exp.badge?.toLowerCase().includes('đang được quan tâm') ||
                      exp.badge?.toLowerCase().includes('hot trend');

                    return (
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
                              name: exp.activityTitle || exp.venueName,
                              primaryType: exp.category,
                            }}
                            style={styles.expThumbImage}
                            resizeMode="cover"
                            showIllustrationBadge={false}
                          />
                          {exp.badge ? (
                            <View
                              style={[styles.expThumbBadge, isTrending && styles.expThumbBadgeHot]}
                            >
                              {isTrending && (
                                <Ionicons
                                  name="flame"
                                  size={9}
                                  color={themeColor('#FFFFFF')}
                                  style={{ marginRight: 2 }}
                                />
                              )}
                              <Text style={styles.expThumbBadgeText} numberOfLines={1}>
                                {exp.badge}
                              </Text>
                            </View>
                          ) : null}
                        </View>

                        {/* Nội dung bên phải */}
                        <View style={styles.expItemRight}>
                          {/* 1. Tên món ăn / Tên hoạt động làm tiêu đề chính */}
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
                                <Ionicons
                                  name="information-circle-outline"
                                  size={17}
                                  color={themeColor('#94A3B8')}
                                />
                              </Pressable>
                            )}
                          </View>

                          {/* 2. Tên cơ sở/quán xuống dòng phụ */}
                          <View style={styles.expItemSubRow}>
                            <Ionicons
                              name={isFoodItem ? 'storefront-outline' : 'business-outline'}
                              size={12}
                              color={themeColor(isFoodItem ? '#EA580C' : Colors.blue600)}
                            />
                            <Text
                              style={[
                                styles.expItemVenue,
                                isFoodItem && { color: themeColor('#EA580C') },
                              ]}
                              numberOfLines={1}
                            >
                              {exp.venueName}
                            </Text>
                            <Text style={styles.expItemDot}>•</Text>
                            <Text style={styles.expItemCategory}>
                              {isFoodItem
                                ? exp.district
                                  ? `${exp.district}, ${exp.city}`
                                  : exp.city
                                : exp.category === 'cooking'
                                  ? 'Nấu ăn / Làm bánh'
                                  : exp.category === 'craft'
                                    ? 'Thủ công'
                                    : exp.category === 'art'
                                      ? 'Nghệ thuật'
                                      : exp.category === 'sport'
                                        ? 'Vận động'
                                        : exp.category === 'photobooth'
                                          ? 'Photobooth'
                                          : exp.category === 'outdoor'
                                            ? 'Dã ngoại'
                                            : 'Workshop'}
                            </Text>
                          </View>

                          {/* 3. Dòng thông tin: Khu vực · Giá · Thời lượng */}
                          <View style={styles.expItemMetaRow}>
                            <View style={styles.expMetaItem}>
                              <Ionicons
                                name="location-outline"
                                size={11}
                                color={themeColor(Colors.textMuted)}
                              />
                              <Text style={styles.expItemMetaText} numberOfLines={1}>
                                {exp.district || exp.city}
                              </Text>
                            </View>

                            {exp.duration ? (
                              <View style={styles.expMetaItem}>
                                <Ionicons
                                  name="time-outline"
                                  size={11}
                                  color={themeColor('#4338CA')}
                                />
                                <Text
                                  style={[styles.expItemMetaText, { color: themeColor('#4338CA') }]}
                                >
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

                          {/* 4. Dòng lý do / điểm đặc sắc (Bấm để xem toàn văn) */}
                          {exp.reason ? (
                            <Pressable
                              onPress={(e) => {
                                e.stopPropagation();
                                setSelectedEvidenceExp(exp);
                              }}
                              style={styles.expReasonPressWrap}
                            >
                              <Text style={styles.expItemReason} numberOfLines={2}>
                                {exp.reason}
                              </Text>
                              <Text style={styles.expReadMoreText}>Xem trọn vẹn ›</Text>
                            </Pressable>
                          ) : null}
                        </View>
                      </Pressable>
                    );
                  })}

                  {/* Nút Xem tất cả / Thu gọn */}
                  {activeExperiences.length > 6 && (
                    <Pressable
                      style={styles.seeMoreExpBtn}
                      onPress={() => setShowAllExp(!showAllExp)}
                    >
                      <Text style={styles.seeMoreExpText}>
                        {showAllExp
                          ? 'Thu gọn bớt'
                          : `Xem tất cả ${activeExperiences.length} ${activeExpTab === 'food' ? 'món ngon' : 'trải nghiệm'}`}
                      </Text>
                      <Ionicons
                        name={showAllExp ? 'chevron-up' : 'chevron-down'}
                        size={14}
                        color={themeColor(Colors.textPrimary)}
                      />
                    </Pressable>
                  )}
                </View>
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
                <Ionicons name="close" size={20} color={themeColor(Colors.textPrimary)} />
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
                      {src.publishedDate
                        ? new Date(src.publishedDate).toLocaleDateString('vi-VN')
                        : 'Gần đây'}
                    </Text>
                    <View style={styles.sourceLinkWrap}>
                      <Text style={styles.sourceLinkText}>Xem nguồn</Text>
                      <Ionicons name="open-outline" size={12} color={themeColor(Colors.blue600)} />
                    </View>
                  </View>
                </Pressable>
              ))}
            </ScrollView>

            <Pressable style={styles.closeFullBtn} onPress={() => setSelectedEvidencePlace(null)}>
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
              <Pressable onPress={() => setSelectedEvidenceExp(null)} style={styles.modalCloseBtn}>
                <Ionicons name="close" size={20} color={themeColor(Colors.textPrimary)} />
              </Pressable>
            </View>

            <View style={styles.modalVenueBadgeWrap}>
              <Ionicons name="business" size={13} color={themeColor(Colors.blue600)} />
              <Text style={styles.modalVenueText}>{selectedEvidenceExp?.venueName}</Text>
              <Text style={styles.modalVenueCity}>• {selectedEvidenceExp?.city}</Text>
            </View>

            <Text style={styles.modalReason}>{selectedEvidenceExp?.reason}</Text>

            <Text style={styles.sourcesHeader}>
              Nguồn bài viết/thông báo chứng minh cơ sở có hoạt động này:
            </Text>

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
                      {src.publishedDate
                        ? new Date(src.publishedDate).toLocaleDateString('vi-VN')
                        : 'Bài viết/bài đăng cơ sở'}
                    </Text>
                    <View style={styles.sourceLinkWrap}>
                      <Text style={styles.sourceLinkText}>Mở liên kết</Text>
                      <Ionicons name="open-outline" size={12} color={themeColor(Colors.blue600)} />
                    </View>
                  </View>
                </Pressable>
              ))}
            </ScrollView>

            <View style={styles.modalActionButtonsRow}>
              <Pressable
                style={styles.modalGoDetailBtn}
                onPress={() => {
                  const targetExp = selectedEvidenceExp;
                  setSelectedEvidenceExp(null);
                  if (targetExp) {
                    handleExperiencePress(targetExp);
                  }
                }}
              >
                <Text style={styles.modalGoDetailText}>Xem chi tiết địa điểm này</Text>
                <Ionicons name="arrow-forward" size={14} color={themeColor('#FFFFFF')} />
              </Pressable>
              <Pressable
                style={styles.modalCloseSimpleBtn}
                onPress={() => setSelectedEvidenceExp(null)}
              >
                <Text style={styles.modalCloseSimpleText}>Đóng</Text>
              </Pressable>
            </View>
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
          <Ionicons name="sparkles" size={15} color={themeColor('#FFFFFF')} />
          <Text style={styles.fabText}>Trợ lý Wego</Text>
        </LinearGradient>
      </Pressable>
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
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
    color: Colors.textMuted,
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
  retryButton: {
    alignSelf: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    minHeight: 44,
    justifyContent: 'center',
  },
  retryText: {
    color: '#B91C1C',
    fontWeight: '700',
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
    gap: 8,
    flexWrap: 'wrap',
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
    maxWidth: '100%',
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
    gap: 8,
    flexWrap: 'wrap',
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
  // --- EXPERIENCE TAB SWITCHER ("Ăn gì?" / "Chơi đâu?") ---
  expTabContainer: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: BorderRadius.full,
    padding: 3,
    marginTop: Spacing.xs,
    marginBottom: Spacing.sm,
    gap: 4,
  },
  expTabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    borderRadius: BorderRadius.full,
  },
  expTabBtnActive: {
    backgroundColor: Colors.white,
    ...Shadow.card,
  },
  expTabText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  expTabTextActive: {
    color: Colors.blue600,
    fontWeight: '800',
  },
  expCategoryScroll: {
    gap: Spacing.xs,
    paddingVertical: 2,
    marginBottom: Spacing.sm,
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  expThumbBadgeHot: {
    backgroundColor: '#DC2626',
  },
  expThumbBadgeText: {
    fontSize: 8.5,
    fontWeight: '700',
    color: Colors.white,
    textAlign: 'center',
  },
  expItemRight: {
    minWidth: 0,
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
    minWidth: 0,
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
    flexWrap: 'wrap',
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
    flexWrap: 'wrap',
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

  expReasonPressWrap: {
    marginTop: 3,
  },
  expReadMoreText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.blue600,
    marginTop: 2,
  },
  modalActionButtonsRow: {
    flexDirection: 'column',
    gap: 8,
    marginTop: Spacing.md,
  },
  modalGoDetailBtn: {
    backgroundColor: '#0060A9',
    borderRadius: BorderRadius.md,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  modalGoDetailText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: FontSize.sm,
  },
  modalCloseSimpleBtn: {
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCloseSimpleText: {
    color: Colors.textMuted,
    fontSize: FontSize.xs,
    fontWeight: '600',
  },
});

const compactStyles = StyleSheet.create({
  header: { paddingHorizontal: 16 },
  section: { paddingHorizontal: 16 },
  expThumbWrap: { width: 72, height: 80 },
});
