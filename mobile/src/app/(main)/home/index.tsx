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
import type { CommunityPostSummary, DiscoveryPlaceItem } from '@/lib/types/api.types';
import { DISCOVERY_CATEGORIES } from './data';

export default function HomeScreen() {
  const [discoveryPlaces, setDiscoveryPlaces] = useState<DiscoveryPlaceItem[]>([]);
  const [isDiscoveryStale, setIsDiscoveryStale] = useState(false);
  const [activeCategory, setActiveCategory] = useState('all');
  const [communityPosts, setCommunityPosts] = useState<CommunityPostSummary[]>([]);
  const [selectedEvidencePlace, setSelectedEvidencePlace] = useState<DiscoveryPlaceItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const fetchData = useCallback(async () => {
    setError('');
    try {
      const [discoveryRes, postsRes] = await Promise.all([
        placesApi.getDiscoveryPlaces({ limit: 20 }).catch(() => ({ data: [], isStale: false, updatedAt: null, expiresAt: null })),
        communityApi.listPosts({ limit: 4 }).catch(() => ({ data: [], total: 0 })),
      ]);

      setDiscoveryPlaces(discoveryRes?.data || []);
      setIsDiscoveryStale(discoveryRes?.isStale || false);
      setCommunityPosts(Array.isArray(postsRes?.data) ? postsRes.data : []);
    } catch {
      setError('Không thể tải một số dữ liệu trang chủ. Hãy thử kéo xuống để làm mới.');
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

  const goToChat = () => router.push('/chat');

  const filteredPlaces = activeCategory === 'all'
    ? discoveryPlaces
    : discoveryPlaces.filter((p) => p.category === activeCategory);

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

            {/* Community Plans from API */}
            <View style={styles.section}>
              <View style={styles.aiHeader}>
                <Text style={styles.sectionTitle}>Kế hoạch cộng đồng</Text>
                <Pressable onPress={() => router.push('/(main)/community' as never)}>
                  <Text style={styles.seeAll}>Xem tất cả</Text>
                </Pressable>
              </View>

              {communityPosts.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Text style={styles.emptyText}>Chưa có kế hoạch chia sẻ nào từ cộng đồng.</Text>
                </View>
              ) : (
                <View style={styles.communityList}>
                  {communityPosts.map((post) => (
                    <Pressable
                      key={post.id}
                      style={styles.communityItem}
                      onPress={() =>
                        router.push({
                          pathname: '/community-plan-detail' as any,
                          params: {
                            id: String(post.id),
                            title: post.title || 'Hành trình khám phá',
                            author: post.user?.fullName || 'Thành viên WEGO',
                            image: post.coverImage || undefined,
                          },
                        })
                      }
                    >
                      <Image
                        source={{
                          uri:
                            post.coverImage ||
                            'https://images.unsplash.com/photo-1511497584788-87676104235f?w=500&auto=format&fit=crop',
                        }}
                        style={styles.communityThumb}
                      />
                      <View style={styles.communityInfo}>
                        <View style={styles.communityHeader}>
                          <View style={[styles.communityTag, { backgroundColor: '#DBEAFE' }]}>
                            <Text style={[styles.communityTagText, { color: '#1E40AF' }]}>Cộng đồng</Text>
                          </View>
                          <Text style={styles.communityMeta}>
                            {new Date(post.createdAt).toLocaleDateString('vi-VN')}
                          </Text>
                        </View>
                        <Text style={styles.communityTitle} numberOfLines={1}>
                          {post.title || post.content.slice(0, 35)}
                        </Text>
                        <Text style={styles.communityJoined}>
                          ❤️ {post.likeCount} lượt thích • 💬 {post.commentCount} bình luận
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
                    </Pressable>
                  ))}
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
  communityList: {
    gap: Spacing.sm,
  },
  communityItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    padding: Spacing.sm,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.separator,
    ...Shadow.card,
  },
  communityThumb: {
    width: 60,
    height: 60,
    borderRadius: BorderRadius.md,
    marginRight: Spacing.md,
  },
  communityInfo: {
    flex: 1,
    gap: 3,
  },
  communityHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  communityTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  communityTagText: {
    fontSize: 9,
    fontWeight: '700',
  },
  communityMeta: {
    fontSize: 10,
    color: Colors.textMuted,
  },
  communityTitle: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  communityJoined: {
    fontSize: 11,
    color: Colors.textMuted,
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
