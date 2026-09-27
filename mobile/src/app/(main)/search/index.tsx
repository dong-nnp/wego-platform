import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { router } from '@/lib/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { placesApi } from '@/features/places/api/places.api';
import type { PlaceSearchResultItem } from '@/lib/types/api.types';
import { Colors, Spacing } from '@/lib/theme';
import {
  INITIAL_HISTORY,
  RATING_OPTIONS,
  SORT_OPTIONS,
  SUGGESTIONS,
} from './data';

function formatPrice(pct: number): string {
  if (pct <= 0) return '0 VNĐ';
  if (pct >= 99) return '0 – 10tr+ VNĐ';

  const raw = (pct / 100) * 10000000;
  const rounded = Math.round(raw / 100000) * 100000;

  if (rounded < 1000000) {
    return `0 – ${(rounded / 1000).toLocaleString('vi-VN')}k VNĐ`;
  }
  const million = (rounded / 1000000).toFixed(1).replace('.0', '');
  return `0 – ${million}tr VNĐ`;
}

function formatThumbPrice(pct: number): string {
  if (pct <= 0) return '0đ';
  if (pct >= 99) return '10tr+';

  const raw = (pct / 100) * 10000000;
  const rounded = Math.round(raw / 100000) * 100000;

  if (rounded < 1000000) {
    return `${rounded / 1000}k`;
  }
  const million = (rounded / 1000000).toFixed(1).replace('.0', '');
  return `${million}tr`;
}

export default function SearchScreen() {
  const params = useLocalSearchParams<{ q?: string }>();
  const [searchQuery, setSearchQuery] = useState(params.q || '');
  const [history, setHistory] = useState(INITIAL_HISTORY);
  const [showFilterModal, setShowFilterModal] = useState(false);

  // Search Results States
  const [searchResults, setSearchResults] = useState<PlaceSearchResultItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState('');

  // Popular Places State (when not searching)
  const [popularPlaces, setPopularPlaces] = useState<PlaceSearchResultItem[]>([]);

  // Filter States
  const [selectedSort, setSelectedSort] = useState('relevant');
  const [pricePosition, setPricePosition] = useState(50); // percentage: 0 to 100
  const [selectedRating, setSelectedRating] = useState('4');

  // Slider measurement refs
  const trackRef = useRef<View>(null);
  const trackWidthRef = useRef<number>(0);
  const trackLeftRef = useRef<number>(0);

  // Load initial popular places
  useEffect(() => {
    placesApi
      .searchPlaces('Việt Nam', 6)
      .then((res) => setPopularPlaces(Array.isArray(res) ? res : (res as any)?.data || []))
      .catch(() => {});
  }, []);

  // Perform search when searchQuery changes
  const executeSearch = useCallback(async (query: string) => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    setSearchError('');
    try {
      const results = await placesApi.searchPlaces(trimmed, 15);
      setSearchResults(Array.isArray(results) ? results : (results as any)?.data || []);
    } catch {
      setSearchError('Không thể tìm kiếm địa điểm lúc này. Vui lòng thử lại.');
    } finally {
      setIsSearching(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchQuery.trim().length >= 2) {
        executeSearch(searchQuery);
      } else if (!searchQuery.trim()) {
        setSearchResults([]);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [searchQuery, executeSearch]);

  const updatePriceFromPageX = (pageX: number) => {
    if (trackWidthRef.current <= 0) return;
    const relX = pageX - trackLeftRef.current;
    const pct = Math.max(0, Math.min(100, (relX / trackWidthRef.current) * 100));
    setPricePosition(pct);
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => {
        trackRef.current?.measure((_x, _y, width, _height, pageX) => {
          trackWidthRef.current = width;
          trackLeftRef.current = pageX;
          const relX = evt.nativeEvent.pageX - pageX;
          const pct = Math.max(0, Math.min(100, (relX / width) * 100));
          setPricePosition(pct);
        });
      },
      onPanResponderMove: (evt) => {
        updatePriceFromPageX(evt.nativeEvent.pageX);
      },
    })
  ).current;

  const removeHistoryItem = (index: number) => {
    setHistory((prev) => prev.filter((_, i) => i !== index));
  };

  const clearAllHistory = () => {
    setHistory([]);
  };

  const handleSelectKeyword = (keyword: string) => {
    setSearchQuery(keyword);
    if (!history.includes(keyword)) {
      setHistory((prev) => [keyword, ...prev.slice(0, 4)]);
    }
  };

  const handleResetFilters = () => {
    setSelectedSort('relevant');
    setPricePosition(50);
    setSelectedRating('4');
  };

  const handleApplyFilters = () => {
    setShowFilterModal(false);
  };

  const goToPlaceDetail = (googlePlaceId: string) => {
    router.push({
      pathname: '/place-detail',
      params: { id: googlePlaceId },
    });
  };

  const hasQuery = searchQuery.trim().length > 0;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      {/* Search Header */}
      <View style={styles.header}>
        <View style={styles.searchBar}>
          <Ionicons
            name="search-outline"
            size={18}
            color="#94A3B8"
            style={styles.searchIcon}
          />
          <TextInput
            style={styles.input}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Tìm kiếm địa điểm, thành phố..."
            placeholderTextColor="#94A3B8"
            returnKeyType="search"
            onSubmitEditing={() => executeSearch(searchQuery)}
          />
          {searchQuery.length > 0 && (
            <Pressable
              onPress={() => setSearchQuery('')}
              style={styles.clearBtn}
              hitSlop={8}
            >
              <Ionicons name="close-circle" size={18} color="#94A3B8" />
            </Pressable>
          )}
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Filters bar */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filterScroll}
          contentContainerStyle={styles.filterContainer}
        >
          <Pressable
            style={[styles.filterChip, styles.filterChipActive]}
            onPress={() => setShowFilterModal(true)}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Ionicons name="options-outline" size={15} color="#FFFFFF" />
              <Text style={[styles.filterText, styles.filterTextActive]}>
                Lọc
              </Text>
            </View>
          </Pressable>

          <Pressable
            style={styles.filterChip}
            onPress={() => setShowFilterModal(true)}
          >
            <Text style={styles.filterText}>Địa điểm</Text>
          </Pressable>
          <Pressable
            style={styles.filterChip}
            onPress={() => setShowFilterModal(true)}
          >
            <Text style={styles.filterText}>Giá cả</Text>
          </Pressable>
          <Pressable
            style={styles.filterChip}
            onPress={() => setShowFilterModal(true)}
          >
            <Text style={styles.filterText}>Đánh giá</Text>
          </Pressable>
        </ScrollView>

        {/* --- VIEW 1: ACTIVE SEARCH RESULTS --- */}
        {hasQuery ? (
          <View style={styles.section}>
            {isSearching ? (
              <View style={{ paddingVertical: Spacing.xxl, alignItems: 'center' }}>
                <ActivityIndicator size="large" color="#0066CC" />
                <Text style={{ marginTop: Spacing.md, color: Colors.textMuted }}>
                  Đang tìm kiếm &quot;{searchQuery}&quot;...
                </Text>
              </View>
            ) : searchError ? (
              <View style={{ paddingVertical: Spacing.xl, alignItems: 'center' }}>
                <Ionicons name="alert-circle-outline" size={36} color={Colors.error} />
                <Text style={{ marginTop: Spacing.sm, color: Colors.error, textAlign: 'center' }}>
                  {searchError}
                </Text>
                <Pressable
                  style={{ marginTop: Spacing.md, paddingVertical: 8, paddingHorizontal: 16, backgroundColor: Colors.blue600, borderRadius: 8 }}
                  onPress={() => executeSearch(searchQuery)}
                >
                  <Text style={{ color: '#FFFFFF', fontWeight: '600' }}>Thử lại</Text>
                </Pressable>
              </View>
            ) : searchResults.length === 0 ? (
              <View style={{ paddingVertical: Spacing.xxl, alignItems: 'center' }}>
                <Ionicons name="search-outline" size={44} color="#CBD5E1" />
                <Text style={{ marginTop: Spacing.md, fontSize: 16, fontWeight: '600', color: Colors.textPrimary }}>
                  Không tìm thấy địa điểm
                </Text>
                <Text style={{ marginTop: 4, color: Colors.textMuted, textAlign: 'center' }}>
                  Không có kết quả nào cho &quot;{searchQuery}&quot;. Hãy thử từ khóa khác.
                </Text>
              </View>
            ) : (
              <View>
                <Text style={styles.sectionTitle}>
                  Kết quả tìm kiếm ({searchResults.length})
                </Text>
                <View style={{ gap: Spacing.md, marginTop: Spacing.sm }}>
                  {searchResults.map((place) => (
                    <Pressable
                      key={place.id || place.googlePlaceId}
                      style={{
                        flexDirection: 'row',
                        backgroundColor: '#FFFFFF',
                        borderRadius: 14,
                        padding: 12,
                        gap: 12,
                        borderWidth: 1,
                        borderColor: '#E2E8F0',
                        alignItems: 'center',
                      }}
                      onPress={() => goToPlaceDetail(place.googlePlaceId)}
                    >
                      <Image
                        source={{
                          uri:
                            place.photos?.[0]?.photoUrl ||
                            'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=300&auto=format&fit=crop',
                        }}
                        style={{ width: 72, height: 72, borderRadius: 10 }}
                      />
                      <View style={{ flex: 1, gap: 4 }}>
                        <Text style={{ fontSize: 15, fontWeight: '700', color: '#0F172A' }} numberOfLines={1}>
                          {place.name}
                        </Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <Ionicons name="location-outline" size={13} color="#64748B" />
                          <Text style={{ fontSize: 12, color: '#64748B', flex: 1 }} numberOfLines={1}>
                            {place.formattedAddress}
                          </Text>
                        </View>
                        {place.rating !== undefined && place.rating !== null && (
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                            <Ionicons name="star" size={13} color="#F59E0B" />
                            <Text style={{ fontSize: 12, fontWeight: '600', color: '#1E293B' }}>
                              {place.rating.toFixed(1)}
                            </Text>
                            {place.userRatingsTotal ? (
                              <Text style={{ fontSize: 11, color: '#94A3B8' }}>
                                ({place.userRatingsTotal} đánh giá)
                              </Text>
                            ) : null}
                          </View>
                        )}
                      </View>
                      <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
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
                        <Ionicons name="time-outline" size={17} color="#94A3B8" />
                        <Text style={styles.historyText} numberOfLines={1}>
                          {item}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => removeHistoryItem(index)}
                        style={styles.historyDelete}
                        hitSlop={6}
                      >
                        <Ionicons name="close" size={16} color="#94A3B8" />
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
                    style={[
                      styles.suggestionChip,
                      item.trend && styles.suggestionChipActive,
                    ]}
                    onPress={() => handleSelectKeyword(item.label)}
                  >
                    <View
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                    >
                      {item.trend && (
                        <Ionicons name="trending-up" size={14} color="#0066CC" />
                      )}
                      <Text
                        style={[
                          styles.suggestionLabel,
                          item.trend && styles.suggestionLabelActive,
                        ]}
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
                  <Text style={{ color: Colors.textMuted }}>Đang tải điểm đến...</Text>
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
                        <Image
                          source={{
                            uri:
                              popularPlaces[0].photos?.[0]?.photoUrl ||
                              (popularPlaces[0] as any).primaryPhoto?.url ||
                              'https://images.unsplash.com/photo-1583258292688-d0213df4a3a8?w=500&auto=format&fit=crop',
                          }}
                          style={styles.largeCardImage}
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
                        <Image
                          source={{
                            uri:
                              place.photos?.[0]?.photoUrl ||
                              (place as any).primaryPhoto?.url ||
                              'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=500&auto=format&fit=crop',
                          }}
                          style={styles.smallCardImage}
                        />
                        <View style={styles.cardGradientOverlay} />
                        <View style={styles.cardInfo}>
                          <Text style={styles.cardName} numberOfLines={1}>{place.name}</Text>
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
        onRequestClose={() => setShowFilterModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            style={styles.modalOverlayDismiss}
            onPress={() => setShowFilterModal(false)}
          />

          <View style={styles.modalSheet}>
            {/* Drag handle */}
            <View style={styles.dragHandle} />

            {/* Sheet Header */}
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Bộ lọc tìm kiếm</Text>
              <Pressable
                onPress={() => setShowFilterModal(false)}
                style={styles.modalCloseBtn}
                hitSlop={8}
              >
                <Ionicons name="close" size={22} color="#0F172A" />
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
                        style={[
                          styles.sortChip,
                          active && styles.sortChipActive,
                        ]}
                        onPress={() => setSelectedSort(opt.id)}
                      >
                        <Text
                          style={[
                            styles.sortChipText,
                            active && styles.sortChipTextActive,
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* 2. Khoảng giá với hiển thị số tiền theo thời gian thực */}
              <View style={styles.filterSection}>
                <View style={styles.sectionTitleRow}>
                  <Text style={styles.filterSectionTitle}>Khoảng giá</Text>
                  <Text style={styles.priceHighlightText}>
                    {formatPrice(pricePosition)}
                  </Text>
                </View>

                {/* Interactive Drag/Touch Slider */}
                <View style={styles.sliderContainer}>
                  <View
                    ref={trackRef}
                    style={styles.sliderTouchArea}
                    onLayout={(e) => {
                      trackWidthRef.current = e.nativeEvent.layout.width;
                      trackRef.current?.measure((_x, _y, width, _height, pageX) => {
                        trackWidthRef.current = width;
                        trackLeftRef.current = pageX;
                      });
                    }}
                    {...panResponder.panHandlers}
                  >
                    <View style={styles.sliderTrack}>
                      <View
                        style={[
                          styles.sliderActiveTrack,
                          { width: `${pricePosition}%` },
                        ]}
                      />
                    </View>

                    {/* Draggable Thumb & Live Tooltip Badge */}
                    <View
                      style={[
                        styles.sliderThumbWrapper,
                        { left: `${pricePosition}%` },
                      ]}
                    >
                      <View style={styles.sliderTooltip}>
                        <Text style={styles.sliderTooltipText}>
                          {formatThumbPrice(pricePosition)}
                        </Text>
                        <View style={styles.tooltipArrow} />
                      </View>
                      <View style={styles.sliderThumb} />
                    </View>
                  </View>

                  {/* Scale Labels */}
                  <View style={styles.sliderScaleRow}>
                    <Text style={styles.scaleText}>0 VNĐ</Text>
                    <Text style={styles.scaleText}>5tr VNĐ</Text>
                    <Text style={styles.scaleText}>10tr+ VNĐ</Text>
                  </View>
                </View>
              </View>

              {/* 3. Đánh giá */}
              <View style={styles.filterSection}>
                <Text style={styles.filterSectionTitle}>Đánh giá</Text>
                <View style={styles.ratingRow}>
                  {RATING_OPTIONS.map((rate) => {
                    const active = selectedRating === rate.id;
                    return (
                      <Pressable
                        key={rate.id}
                        style={[
                          styles.ratingCard,
                          active && styles.ratingCardActive,
                        ]}
                        onPress={() => setSelectedRating(rate.id)}
                      >
                        <View style={styles.starsRow}>
                          {Array.from({ length: rate.stars }).map((_, i) => (
                            <Ionicons
                              key={i}
                              name="star"
                              size={13}
                              color="#F59E0B"
                            />
                          ))}
                        </View>
                        <Text
                          style={[
                            styles.ratingLabel,
                            active && styles.ratingLabelActive,
                          ]}
                        >
                          {rate.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </ScrollView>

            {/* Bottom Actions Row */}
            <View style={styles.modalFooter}>
              <Pressable
                style={styles.resetBtn}
                onPress={handleResetFilters}
              >
                <Text style={styles.resetBtnText}>Đặt lại</Text>
              </Pressable>

              <Pressable
                style={styles.applyBtn}
                onPress={handleApplyFilters}
              >
                <Text style={styles.applyBtnText}>Áp dụng</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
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
    paddingHorizontal: 16,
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
    maxHeight: '80%',
    paddingBottom: 20,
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
    maxHeight: 460,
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
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  priceHighlightText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0066CC',
  },

  // 1. Sort Chips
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

  // 2. Interactive Slider
  sliderContainer: {
    gap: 8,
    marginTop: 18,
  },
  sliderTouchArea: {
    height: 40,
    justifyContent: 'center',
    position: 'relative',
  },
  sliderTrack: {
    height: 6,
    backgroundColor: '#DBEAFE',
    borderRadius: 3,
    overflow: 'hidden',
  },
  sliderActiveTrack: {
    height: '100%',
    backgroundColor: '#0066CC',
    borderRadius: 3,
  },
  sliderThumbWrapper: {
    position: 'absolute',
    top: 10,
    marginLeft: -10,
    alignItems: 'center',
  },
  sliderThumb: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#0066CC',
    borderWidth: 3,
    borderColor: '#FFFFFF',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
    elevation: 4,
  },
  sliderTooltip: {
    position: 'absolute',
    bottom: 24,
    backgroundColor: '#0066CC',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 42,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
    elevation: 3,
  },
  sliderTooltipText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '700',
  },
  tooltipArrow: {
    position: 'absolute',
    bottom: -4,
    width: 0,
    height: 0,
    borderLeftWidth: 4,
    borderRightWidth: 4,
    borderTopWidth: 4,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: '#0066CC',
  },
  sliderScaleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  scaleText: {
    fontSize: 11,
    color: '#64748B',
  },

  // 3. Ratings Row
  ratingRow: {
    flexDirection: 'row',
    gap: 10,
  },
  ratingCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  ratingCardActive: {
    backgroundColor: '#E0EFFE',
    borderColor: '#0066CC',
    borderWidth: 1.5,
  },
  starsRow: {
    flexDirection: 'row',
    gap: 2,
  },
  ratingLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  ratingLabelActive: {
    color: '#0066CC',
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
