import { useResponsiveStyles, useThemeColor } from '@/lib/theme-provider';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useNavigation } from 'expo-router';
import { router } from '@/lib/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { placesApi } from '@/features/places/api/places.api';
import { SmartImage } from '@/components/SmartImage';
import type { PlaceSearchResultItem } from '@/lib/types/api.types';
import { Colors, Spacing } from '@/lib/theme';
import { SearchPlacesSkeleton } from '@/components/ui/SkeletonPlaceholder';
import {
  clearSearchHistory,
  getSearchHistory,
  removeSearchKeyword,
  saveSearchKeyword,
} from '@/lib/storage';
import {
  CATEGORIES,
  DISTANCE_OPTIONS,
  INITIAL_HISTORY,
  MOOD_TAGS,
  RATING_OPTIONS,
  SORT_OPTIONS,
  SUGGESTIONS,
} from './data';

export default function SearchScreen() {
  const styles = useResponsiveStyles(baseStyles, compactStyles);
  const themeColor = useThemeColor();

  const params = useLocalSearchParams<{ q?: string }>();
  const [searchQuery, setSearchQuery] = useState(params.q || '');
  const [history, setHistory] = useState<string[]>(INITIAL_HISTORY);
  const [showFilterModal, setShowFilterModal] = useState(false);
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();

  // Hide Bottom Tab Bar while filter bottom sheet is open so it docks seamlessly to screen bottom
  useEffect(() => {
    const parent = navigation.getParent();
    if (!parent) return;

    if (showFilterModal) {
      parent.setOptions({
        tabBarStyle: { display: 'none' },
      });
    } else {
      parent.setOptions({
        tabBarStyle: undefined,
      });
    }

    return () => {
      parent.setOptions({
        tabBarStyle: undefined,
      });
    };
  }, [showFilterModal, navigation]);

  useEffect(() => {
    let isMounted = true;
    getSearchHistory().then((stored) => {
      if (isMounted && stored.length > 0) {
        setHistory(stored);
      }
    });
    return () => {
      isMounted = false;
    };
  }, []);

  // Search Results States
  const [searchResults, setSearchResults] = useState<PlaceSearchResultItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState('');

  // Popular Places State (when not searching)
  const [popularPlaces, setPopularPlaces] = useState<PlaceSearchResultItem[]>([]);

  // Filter States
  const [selectedSort, setSelectedSort] = useState<'relevant' | 'near_me' | 'high_rating'>(
    'relevant',
  );
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedRating, setSelectedRating] = useState<string | null>(null);
  const [selectedDistance, setSelectedDistance] = useState<string | null>(null);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);

  // Total active filters count (excluding default 'relevant' sort)
  const activeFiltersCount =
    (selectedSort !== 'relevant' ? 1 : 0) +
    selectedCategories.length +
    (selectedRating ? 1 : 0) +
    (selectedDistance ? 1 : 0) +
    selectedTags.length;

  // User location for distance filter & near_me sort
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);

  const isInVietnam = (lat: number, lng: number) =>
    lat >= 8.18 && lat <= 23.39 && lng >= 102.14 && lng <= 109.46;

  const requestUserLocation = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return null;
      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      let coords = { lat: loc.coords.latitude, lng: loc.coords.longitude };
      // Nếu GPS ở ngoài lãnh thổ Việt Nam (thường do máy ảo Android Emulator mặc định ở California):
      // Fallback về trung tâm Hà Nội (Hoàn Kiếm) để trải nghiệm tìm kiếm & bộ lọc khoảng cách mượt mà
      if (!isInVietnam(coords.lat, coords.lng)) {
        coords = { lat: 21.0285, lng: 105.8542 };
      }
      setUserLocation(coords);
      return coords;
    } catch {
      return null;
    }
  };

  // Load initial popular places
  useEffect(() => {
    placesApi
      .searchPlaces('Việt Nam', 6)
      .then((res) => setPopularPlaces(Array.isArray(res) ? res : (res as any)?.data || []))
      .catch(() => {});
  }, []);

  // Perform search with filters
  const executeSearch = useCallback(
    async (
      query: string,
      customFilters?: {
        sort?: 'relevant' | 'near_me' | 'high_rating';
        categories?: string[];
        rating?: string | null;
        distance?: string | null;
        tags?: string[];
      },
    ) => {
      const trimmed = query.trim();
      const activeSort = customFilters?.sort ?? selectedSort;
      const activeCats = customFilters?.categories ?? selectedCategories;
      const activeRating =
        customFilters?.rating !== undefined ? customFilters.rating : selectedRating;
      const activeDistance =
        customFilters?.distance !== undefined ? customFilters.distance : selectedDistance;
      const activeTags = customFilters?.tags ?? selectedTags;

      const hasFilter =
        activeCats.length > 0 ||
        !!activeRating ||
        !!activeDistance ||
        activeTags.length > 0 ||
        activeSort !== 'relevant';

      if (!trimmed && !hasFilter) {
        setSearchResults([]);
        setIsSearching(false);
        return;
      }

      setIsSearching(true);
      setSearchError('');

      let loc = userLocation;
      if ((activeSort === 'near_me' || activeDistance) && !loc) {
        loc = await requestUserLocation();
      }

      try {
        const results = await placesApi.searchPlaces({
          q: trimmed || undefined,
          limit: 15,
          sort: activeSort,
          category: activeCats.length > 0 ? activeCats.join(',') : undefined,
          minRating: activeRating ? Number(activeRating) : undefined,
          radius: activeDistance ? Number(activeDistance) : undefined,
          lat: loc?.lat,
          lng: loc?.lng,
          tags: activeTags.length > 0 ? activeTags.join(',') : undefined,
        });
        setSearchResults(Array.isArray(results) ? results : (results as any)?.data || []);
        if (trimmed && trimmed.length >= 2) {
          saveSearchKeyword(trimmed)
            .then(setHistory)
            .catch(() => null);
        }
      } catch {
        setSearchError('Không thể tìm kiếm địa điểm lúc này. Vui lòng thử lại.');
      } finally {
        setIsSearching(false);
      }
    },
    [
      selectedSort,
      selectedCategories,
      selectedRating,
      selectedDistance,
      selectedTags,
      userLocation,
    ],
  );

  // Debounced search when typing
  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchQuery.trim().length >= 2) {
        executeSearch(searchQuery);
      } else if (!searchQuery.trim()) {
        if (activeFiltersCount > 0) {
          executeSearch('');
        } else {
          setSearchResults([]);
        }
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [searchQuery, executeSearch, activeFiltersCount]);

  const removeHistoryItem = async (index: number) => {
    const item = history[index];
    if (item) {
      const updated = await removeSearchKeyword(item);
      setHistory(updated);
    }
  };

  const clearAllHistory = async () => {
    await clearSearchHistory();
    setHistory([]);
  };

  const handleSelectKeyword = async (keyword: string) => {
    setSearchQuery(keyword);
    const updated = await saveSearchKeyword(keyword);
    setHistory(updated);
  };

  // Toggle Category selection
  const toggleCategory = (catId: string) => {
    setSelectedCategories((prev) =>
      prev.includes(catId) ? prev.filter((c) => c !== catId) : [...prev, catId],
    );
  };

  // Toggle Tag selection
  const toggleTag = (tagId: string) => {
    setSelectedTags((prev) =>
      prev.includes(tagId) ? prev.filter((t) => t !== tagId) : [...prev, tagId],
    );
  };

  const handleResetFilters = () => {
    setSelectedSort('relevant');
    setSelectedCategories([]);
    setSelectedRating(null);
    setSelectedDistance(null);
    setSelectedTags([]);
    if (searchQuery.trim()) {
      executeSearch(searchQuery, {
        sort: 'relevant',
        categories: [],
        rating: null,
        distance: null,
        tags: [],
      });
    } else {
      setSearchResults([]);
    }
  };

  const handleApplyFilters = () => {
    setShowFilterModal(false);
    executeSearch(searchQuery);
  };

  // Quick toggle from horizontal bar
  const handleQuickSortNearMe = async () => {
    const newSort = selectedSort === 'near_me' ? 'relevant' : 'near_me';
    setSelectedSort(newSort);
    if (newSort === 'near_me' && !userLocation) {
      await requestUserLocation();
    }
    executeSearch(searchQuery, { sort: newSort });
  };

  const handleQuickCategory = (catId: string) => {
    const newCats = selectedCategories.includes(catId)
      ? selectedCategories.filter((c) => c !== catId)
      : [...selectedCategories, catId];
    setSelectedCategories(newCats);
    executeSearch(searchQuery, { categories: newCats });
  };

  const goToPlaceDetail = (googlePlaceId: string) => {
    router.push({
      pathname: '/place-detail',
      params: { id: googlePlaceId },
    });
  };

  const hasQuery = searchQuery.trim().length > 0;

  const isBrowsingOrSearching = hasQuery || activeFiltersCount > 0;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      {/* Search Header */}
      <View style={styles.header}>
        <View style={styles.searchBar}>
          <Ionicons
            name="search-outline"
            size={18}
            color={themeColor('#94A3B8')}
            style={styles.searchIcon}
          />
          <TextInput
            style={styles.input}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Tìm kiếm địa điểm, thành phố..."
            placeholderTextColor={themeColor(Colors.textMuted)}
            returnKeyType="search"
            onSubmitEditing={() => executeSearch(searchQuery)}
          />
          {searchQuery.length > 0 && (
            <Pressable
              onPress={() => {
                setSearchQuery('');
                if (activeFiltersCount > 0) {
                  executeSearch('');
                } else {
                  setSearchResults([]);
                }
              }}
              style={styles.clearBtn}
              hitSlop={8}
            >
              <Ionicons name="close-circle" size={18} color={themeColor('#94A3B8')} />
            </Pressable>
          )}
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Quick Filter Horizontal Scrollbar */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filterScroll}
          contentContainerStyle={styles.filterContainer}
        >
          {/* Main Filter Modal Trigger with Badge */}
          <Pressable
            style={[styles.filterChip, activeFiltersCount > 0 && styles.filterChipActive]}
            onPress={() => setShowFilterModal(true)}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Ionicons
                name="options-outline"
                size={15}
                color={themeColor(activeFiltersCount > 0 ? '#FFFFFF' : '#334155')}
              />
              <Text style={[styles.filterText, activeFiltersCount > 0 && styles.filterTextActive]}>
                Bộ lọc
              </Text>
              {activeFiltersCount > 0 && (
                <View style={styles.badgeCircle}>
                  <Text style={styles.badgeText}>{activeFiltersCount}</Text>
                </View>
              )}
            </View>
          </Pressable>

          {/* Quick Near Me toggle */}
          <Pressable
            style={[styles.filterChip, selectedSort === 'near_me' && styles.filterChipActive]}
            onPress={handleQuickSortNearMe}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Ionicons
                name="navigate-outline"
                size={14}
                color={themeColor(selectedSort === 'near_me' ? '#FFFFFF' : '#334155')}
              />
              <Text
                style={[styles.filterText, selectedSort === 'near_me' && styles.filterTextActive]}
              >
                Gần tôi
              </Text>
            </View>
          </Pressable>

          {/* Quick Categories */}
          {CATEGORIES.slice(0, 3).map((cat) => {
            const active = selectedCategories.includes(cat.id);
            return (
              <Pressable
                key={cat.id}
                style={[styles.filterChip, active && styles.filterChipActive]}
                onPress={() => handleQuickCategory(cat.id)}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Ionicons
                    name={cat.icon}
                    size={14}
                    color={themeColor(active ? '#FFFFFF' : '#334155')}
                  />
                  <Text style={[styles.filterText, active && styles.filterTextActive]}>
                    {cat.label}
                  </Text>
                </View>
              </Pressable>
            );
          })}

          {/* Quick 4.0+ Rating */}
          <Pressable
            style={[styles.filterChip, selectedRating === '4.0' && styles.filterChipActive]}
            onPress={() => {
              const next = selectedRating === '4.0' ? null : '4.0';
              setSelectedRating(next);
              executeSearch(searchQuery, { rating: next });
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
              <Ionicons
                name="star"
                size={13}
                color={themeColor(selectedRating === '4.0' ? '#FFFFFF' : '#F59E0B')}
              />
              <Text
                style={[styles.filterText, selectedRating === '4.0' && styles.filterTextActive]}
              >
                4.0+
              </Text>
            </View>
          </Pressable>
        </ScrollView>

        {/* --- VIEW 1: ACTIVE SEARCH OR BROWSE RESULTS --- */}
        {isBrowsingOrSearching ? (
          <View style={styles.section}>
            {isSearching ? (
              <SearchPlacesSkeleton count={4} />
            ) : searchError ? (
              <View style={{ paddingVertical: Spacing.xl, alignItems: 'center' }}>
                <Ionicons name="alert-circle-outline" size={36} color={themeColor(Colors.error)} />
                <Text
                  style={{
                    marginTop: Spacing.sm,
                    color: themeColor(Colors.error),
                    textAlign: 'center',
                  }}
                >
                  {searchError}
                </Text>
                <Pressable
                  style={{
                    marginTop: Spacing.md,
                    paddingVertical: 8,
                    paddingHorizontal: 16,
                    backgroundColor: themeColor(Colors.blue600, 'background'),
                    borderRadius: 8,
                  }}
                  onPress={() => executeSearch(searchQuery)}
                >
                  <Text style={{ color: themeColor('#FFFFFF'), fontWeight: '600' }}>Thử lại</Text>
                </Pressable>
              </View>
            ) : searchResults.length === 0 ? (
              <View style={{ paddingVertical: Spacing.xxl, alignItems: 'center' }}>
                <Ionicons name="search-outline" size={44} color={themeColor('#CBD5E1')} />
                <Text
                  style={{
                    marginTop: Spacing.md,
                    fontSize: 16,
                    fontWeight: '600',
                    color: themeColor(Colors.textPrimary),
                  }}
                >
                  Không tìm thấy địa điểm
                </Text>
                <Text
                  style={{ marginTop: 4, color: themeColor(Colors.textMuted), textAlign: 'center' }}
                >
                  Không có kết quả nào phù hợp. Hãy thử thay đổi từ khóa hoặc bộ lọc.
                </Text>
                {activeFiltersCount > 0 && (
                  <Pressable
                    style={{
                      marginTop: Spacing.md,
                      paddingVertical: 8,
                      paddingHorizontal: 16,
                      backgroundColor: themeColor('#EFF6FF', 'background'),
                      borderRadius: 8,
                    }}
                    onPress={handleResetFilters}
                  >
                    <Text style={{ color: themeColor('#0066CC'), fontWeight: '600' }}>
                      Xóa bộ lọc
                    </Text>
                  </Pressable>
                )}
              </View>
            ) : (
              <View>
                <Text style={styles.sectionTitle}>
                  {hasQuery
                    ? `Kết quả tìm kiếm (${searchResults.length})`
                    : `Địa điểm phù hợp bộ lọc (${searchResults.length})`}
                </Text>
                <View style={{ gap: Spacing.md, marginTop: Spacing.sm }}>
                  {searchResults.map((place) => (
                    <Pressable
                      key={place.id || place.googlePlaceId}
                      style={styles.placeCard}
                      onPress={() => goToPlaceDetail(place.googlePlaceId)}
                    >
                      <SmartImage
                        source={
                          place.photos?.[0]?.photoUrl || place.primaryPhoto?.url
                            ? { uri: place.photos?.[0]?.photoUrl || place.primaryPhoto?.url }
                            : null
                        }
                        categoryInfo={{
                          name: place.name,
                          primaryType: place.primaryType,
                        }}
                        style={styles.placeCardImage}
                        resizeMode="cover"
                        showIllustrationBadge={true}
                        badgePosition="top-left"
                      />
                      <View style={{ flex: 1, gap: 4 }}>
                        <Text style={styles.placeCardTitle} numberOfLines={1}>
                          {place.name}
                        </Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <Ionicons
                            name="location-outline"
                            size={13}
                            color={themeColor('#64748B')}
                          />
                          <Text
                            style={{ fontSize: 12, color: themeColor('#64748B'), flex: 1 }}
                            numberOfLines={1}
                          >
                            {place.formattedAddress}
                          </Text>
                        </View>
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 10,
                            marginTop: 2,
                          }}
                        >
                          {place.rating !== undefined && place.rating !== null && (
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                              <Ionicons name="star" size={13} color={themeColor('#F59E0B')} />
                              <Text
                                style={{
                                  fontSize: 12,
                                  fontWeight: '700',
                                  color: themeColor('#1E293B'),
                                }}
                              >
                                {Number(place.rating).toFixed(1)}
                              </Text>
                              {place.userRatingsTotal ? (
                                <Text style={{ fontSize: 11, color: themeColor('#94A3B8') }}>
                                  ({place.userRatingsTotal})
                                </Text>
                              ) : null}
                            </View>
                          )}
                          {/* Distance badge if available */}
                          {place.distance !== undefined && place.distance !== null && (
                            <View style={styles.distanceBadge}>
                              <Ionicons
                                name="navigate-outline"
                                size={10}
                                color={themeColor('#0284C7')}
                              />
                              <Text style={styles.distanceBadgeText}>
                                {place.distance < 1000
                                  ? `${place.distance}m`
                                  : `${(place.distance / 1000).toFixed(1)}km`}
                              </Text>
                            </View>
                          )}
                        </View>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color={themeColor('#94A3B8')} />
                    </Pressable>
                  ))}
                </View>
              </View>
            )}
          </View>
        ) : (
          /* --- VIEW 2: SEARCH HISTORY & SUGGESTIONS & POPULAR --- */
          <>
            {/* Search History */}
            {history.length > 0 && (
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>Lịch sử tìm kiếm</Text>
                  <Pressable onPress={clearAllHistory} hitSlop={6}>
                    <Text style={styles.clearAllText}>Xóa tất cả</Text>
                  </Pressable>
                </View>
                <View style={styles.historyList}>
                  {history.map((item, index) => (
                    <View key={item} style={styles.historyItem}>
                      <Pressable
                        style={styles.historyLeft}
                        onPress={() => handleSelectKeyword(item)}
                      >
                        <Ionicons name="time-outline" size={17} color={themeColor('#94A3B8')} />
                        <Text style={styles.historyText} numberOfLines={1}>
                          {item}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => removeHistoryItem(index)}
                        style={styles.historyDelete}
                        hitSlop={6}
                      >
                        <Ionicons name="close" size={16} color={themeColor('#94A3B8')} />
                      </Pressable>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* Suggestions */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Gợi ý cho bạn</Text>
              <View style={styles.suggestionGrid}>
                {SUGGESTIONS.map((item) => (
                  <Pressable
                    key={item.label}
                    style={[styles.suggestionChip, item.trend && styles.suggestionChipActive]}
                    onPress={() => handleSelectKeyword(item.label)}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      {item.trend && (
                        <Ionicons name="trending-up" size={14} color={themeColor('#0066CC')} />
                      )}
                      <Text
                        style={[styles.suggestionLabel, item.trend && styles.suggestionLabelActive]}
                      >
                        {item.label}
                      </Text>
                    </View>
                  </Pressable>
                ))}
              </View>
            </View>

            {/* Popular Destinations from API */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Điểm đến phổ biến</Text>
              {!Array.isArray(popularPlaces) || popularPlaces.length === 0 ? (
                <View style={{ padding: Spacing.md, alignItems: 'center' }}>
                  <Text style={{ color: themeColor(Colors.textMuted) }}>Đang tải điểm đến...</Text>
                </View>
              ) : (
                <View style={styles.gridContainer}>
                  {/* Left Tall Card */}
                  <View style={styles.leftCol}>
                    {popularPlaces[0] && (
                      <Pressable
                        key={popularPlaces[0].id}
                        style={styles.largeCard}
                        onPress={() => goToPlaceDetail(popularPlaces[0].googlePlaceId)}
                      >
                        <SmartImage
                          source={
                            popularPlaces[0].photos?.[0]?.photoUrl ||
                            (popularPlaces[0] as any).primaryPhoto?.url
                              ? {
                                  uri:
                                    popularPlaces[0].photos?.[0]?.photoUrl ||
                                    (popularPlaces[0] as any).primaryPhoto?.url,
                                }
                              : null
                          }
                          categoryInfo={{
                            name: popularPlaces[0].name,
                            primaryType: popularPlaces[0].primaryType,
                          }}
                          style={styles.largeCardImage}
                          resizeMode="cover"
                          showIllustrationBadge={true}
                          badgePosition="top-left"
                        />
                        <View style={styles.cardGradientOverlay} />
                        <View style={styles.cardInfo}>
                          <Text style={styles.cardName}>{popularPlaces[0].name}</Text>
                          <Text style={styles.cardSubtitle}>
                            {popularPlaces[0].formattedAddress}
                          </Text>
                        </View>
                      </Pressable>
                    )}
                  </View>

                  {/* Right column with 2 small cards */}
                  <View style={styles.rightCol}>
                    {popularPlaces.slice(1, 3).map((place) => (
                      <Pressable
                        key={place.id}
                        style={styles.smallCard}
                        onPress={() => goToPlaceDetail(place.googlePlaceId)}
                      >
                        <SmartImage
                          source={
                            place.photos?.[0]?.photoUrl || (place as any).primaryPhoto?.url
                              ? {
                                  uri:
                                    place.photos?.[0]?.photoUrl || (place as any).primaryPhoto?.url,
                                }
                              : null
                          }
                          categoryInfo={{
                            name: place.name,
                            primaryType: place.primaryType,
                          }}
                          style={styles.smallCardImage}
                          resizeMode="cover"
                          showIllustrationBadge={true}
                          badgePosition="top-left"
                        />
                        <View style={styles.cardGradientOverlay} />
                        <View style={styles.cardInfo}>
                          <Text style={styles.cardName} numberOfLines={1}>
                            {place.name}
                          </Text>
                        </View>
                      </Pressable>
                    ))}
                  </View>
                </View>
              )}
            </View>
          </>
        )}

        <View style={{ height: 32 }} />
      </ScrollView>

      {/* Filter Bottom Sheet Modal */}
      <Modal
        visible={showFilterModal}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setShowFilterModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={styles.modalOverlayDismiss} onPress={() => setShowFilterModal(false)} />

          <View style={styles.modalSheet}>
            {/* Drag handle */}
            <View style={styles.dragHandle} />

            {/* Sheet Header */}
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={styles.modalTitle}>Bộ lọc tìm kiếm</Text>
                {activeFiltersCount > 0 && (
                  <View style={styles.badgeCircle}>
                    <Text style={styles.badgeText}>{activeFiltersCount}</Text>
                  </View>
                )}
              </View>
              <Pressable
                onPress={() => setShowFilterModal(false)}
                style={styles.modalCloseBtn}
                hitSlop={8}
              >
                <Ionicons name="close" size={22} color={themeColor('#0F172A')} />
              </Pressable>
            </View>

            {/* Modal Body Scroll */}
            <ScrollView
              style={styles.modalScroll}
              contentContainerStyle={styles.modalContent}
              showsVerticalScrollIndicator={false}
            >
              {/* 1. Sắp xếp theo */}
              <View style={styles.filterSection}>
                <Text style={styles.filterSectionTitle}>Sắp xếp theo</Text>
                <View style={styles.optionsWrap}>
                  {SORT_OPTIONS.map((opt) => {
                    const active = selectedSort === opt.id;
                    return (
                      <Pressable
                        key={opt.id}
                        style={[styles.sortChip, active && styles.sortChipActive]}
                        onPress={() => {
                          setSelectedSort(opt.id);
                          if (opt.id === 'near_me' && !userLocation) {
                            requestUserLocation();
                          }
                        }}
                      >
                        <Text style={[styles.sortChipText, active && styles.sortChipTextActive]}>
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* 2. Danh mục (Categories) */}
              <View style={styles.filterSection}>
                <Text style={styles.filterSectionTitle}>Danh mục</Text>
                <View style={styles.optionsWrap}>
                  {CATEGORIES.map((cat) => {
                    const active = selectedCategories.includes(cat.id);
                    return (
                      <Pressable
                        key={cat.id}
                        style={[styles.categoryChip, active && styles.categoryChipActive]}
                        onPress={() => toggleCategory(cat.id)}
                      >
                        <Ionicons
                          name={cat.icon}
                          size={15}
                          color={themeColor(active ? '#FFFFFF' : '#475569')}
                        />
                        <Text
                          style={[styles.categoryChipText, active && styles.categoryChipTextActive]}
                        >
                          {cat.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* 3. Đánh giá (Google Rating) */}
              <View style={styles.filterSection}>
                <Text style={styles.filterSectionTitle}>Đánh giá Google</Text>
                <View style={styles.ratingRow}>
                  {RATING_OPTIONS.map((rate) => {
                    const active = selectedRating === rate.id;
                    return (
                      <Pressable
                        key={rate.id}
                        style={[styles.ratingCard, active && styles.ratingCardActive]}
                        onPress={() =>
                          setSelectedRating((prev) => (prev === rate.id ? null : rate.id))
                        }
                      >
                        <Ionicons name="star" size={16} color={themeColor('#F59E0B')} />
                        <Text style={[styles.ratingLabel, active && styles.ratingLabelActive]}>
                          {rate.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* 4. Khoảng cách (Radius) */}
              <View style={styles.filterSection}>
                <Text style={styles.filterSectionTitle}>Khoảng cách</Text>
                <View style={styles.optionsWrap}>
                  {DISTANCE_OPTIONS.map((dist) => {
                    const active = selectedDistance === String(dist.radius);
                    return (
                      <Pressable
                        key={dist.id}
                        style={[styles.distanceChip, active && styles.distanceChipActive]}
                        onPress={() => {
                          const next = active ? null : String(dist.radius);
                          setSelectedDistance(next);
                          if (next && !userLocation) {
                            requestUserLocation();
                          }
                        }}
                      >
                        <Ionicons
                          name="location-outline"
                          size={14}
                          color={themeColor(active ? '#FFFFFF' : '#475569')}
                        />
                        <Text
                          style={[styles.distanceChipText, active && styles.distanceChipTextActive]}
                        >
                          {dist.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* 5. Tags / Phong cách */}
              <View style={styles.filterSection}>
                <Text style={styles.filterSectionTitle}>Phong cách / Tâm trạng</Text>
                <View style={styles.optionsWrap}>
                  {MOOD_TAGS.map((tag) => {
                    const active = selectedTags.includes(tag.id);
                    return (
                      <Pressable
                        key={tag.id}
                        style={[styles.tagChip, active && styles.tagChipActive]}
                        onPress={() => toggleTag(tag.id)}
                      >
                        <Ionicons
                          name={tag.icon}
                          size={14}
                          color={themeColor(active ? '#FFFFFF' : '#475569')}
                        />
                        <Text style={[styles.tagChipText, active && styles.tagChipTextActive]}>
                          {tag.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </ScrollView>

            {/* Bottom Actions Row */}
            <View style={[styles.modalFooter, { paddingBottom: Math.max(insets.bottom, 16) }]}>
              <Pressable style={styles.resetBtn} onPress={handleResetFilters}>
                <Text style={styles.resetBtnText}>Đặt lại</Text>
              </Pressable>

              <Pressable style={styles.applyBtn} onPress={handleApplyFilters}>
                <Text style={styles.applyBtnText}>
                  Áp dụng {activeFiltersCount > 0 ? `(${activeFiltersCount})` : ''}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingHorizontal: 14,
    height: 46,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
  },
  searchIcon: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    fontSize: 14.5,
    color: '#0F172A',
    paddingVertical: 0,
  },
  clearBtn: {
    padding: 4,
  },
  scrollContent: {
    paddingTop: 8,
  },
  filterScroll: {
    maxHeight: 48,
    marginVertical: 8,
  },
  filterContainer: {
    paddingHorizontal: 16,
    gap: 8,
    alignItems: 'center',
  },
  filterChip: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    justifyContent: 'center',
  },
  filterChipActive: {
    backgroundColor: '#0066CC',
    borderColor: '#0066CC',
  },
  filterText: {
    fontSize: 13,
    color: '#334155',
    fontWeight: '500',
  },
  filterTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  badgeCircle: {
    backgroundColor: '#EF4444',
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  section: {
    paddingHorizontal: 16,
    marginTop: 18,
    gap: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  clearAllText: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '600',
  },
  historyList: {
    gap: 8,
  },
  historyItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  historyLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  historyText: {
    fontSize: 14,
    color: '#0F172A',
    fontWeight: '500',
    flex: 1,
  },
  historyDelete: {
    padding: 4,
  },
  suggestionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  suggestionChip: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  suggestionChipActive: {
    backgroundColor: '#EEF4FC',
    borderColor: '#CAD8EF',
  },
  suggestionLabel: {
    fontSize: 13,
    color: '#334155',
    fontWeight: '500',
  },
  suggestionLabelActive: {
    color: '#0066CC',
    fontWeight: '600',
  },
  gridContainer: {
    flexDirection: 'row',
    gap: 12,
  },
  leftCol: {
    flex: 1,
  },
  rightCol: {
    flex: 1,
    gap: 12,
  },
  largeCard: {
    height: 236,
    borderRadius: 16,
    overflow: 'hidden',
    position: 'relative',
  },
  largeCardImage: {
    width: '100%',
    height: '100%',
  },
  smallCard: {
    height: 112,
    borderRadius: 16,
    overflow: 'hidden',
    position: 'relative',
  },
  smallCardImage: {
    width: '100%',
    height: '100%',
  },
  cardGradientOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 27, 43, 0.4)',
  },
  cardInfo: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    right: 12,
  },
  cardName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  cardSubtitle: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.85)',
    marginTop: 2,
  },
  placeCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    gap: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
  },
  placeCardImage: {
    width: 72,
    height: 72,
    borderRadius: 10,
  },
  placeCardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  distanceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#E0F2FE',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  distanceBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0284C7',
  },

  // Modal / Bottom Sheet
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'flex-end',
  },
  modalOverlayDismiss: {
    flex: 1,
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '85%',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 10,
  },
  dragHandle: {
    width: 40,
    height: 4,
    backgroundColor: '#CBD5E1',
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: 10,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
  },
  modalCloseBtn: {
    padding: 4,
  },
  modalScroll: {
    maxHeight: 480,
  },
  modalContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 16,
    gap: 20,
  },
  filterSection: {
    gap: 12,
  },
  filterSectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },

  optionsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  sortChip: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  sortChipActive: {
    backgroundColor: '#0066CC',
    borderColor: '#0066CC',
  },
  sortChipText: {
    fontSize: 13,
    color: '#334155',
    fontWeight: '500',
  },
  sortChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },

  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  categoryChipActive: {
    backgroundColor: '#0066CC',
    borderColor: '#0066CC',
  },
  categoryChipText: {
    fontSize: 13,
    color: '#334155',
    fontWeight: '500',
  },
  categoryChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },

  // Ratings Row
  ratingRow: {
    flexDirection: 'row',
    gap: 10,
  },
  ratingCard: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  ratingCardActive: {
    backgroundColor: '#E0EFFE',
    borderColor: '#0066CC',
    borderWidth: 1.5,
  },
  ratingLabel: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  ratingLabelActive: {
    color: '#0066CC',
  },

  distanceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  distanceChipActive: {
    backgroundColor: '#0066CC',
    borderColor: '#0066CC',
  },
  distanceChipText: {
    fontSize: 13,
    color: '#334155',
    fontWeight: '500',
  },
  distanceChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },

  tagChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  tagChipActive: {
    backgroundColor: '#0066CC',
    borderColor: '#0066CC',
  },
  tagChipText: {
    fontSize: 13,
    color: '#334155',
    fontWeight: '500',
  },
  tagChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },

  // Modal Footer
  modalFooter: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  resetBtn: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#0066CC',
    borderRadius: 24,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetBtnText: {
    color: '#0066CC',
    fontSize: 14,
    fontWeight: '700',
  },
  applyBtn: {
    flex: 1.5,
    backgroundColor: '#0066CC',
    borderRadius: 24,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});

const compactStyles = StyleSheet.create({
  gridContainer: { flexDirection: 'column' },
  largeCard: { height: 180 },
  smallCard: { height: 140 },
  sectionHeader: { flexWrap: 'wrap', gap: 8 },
});
