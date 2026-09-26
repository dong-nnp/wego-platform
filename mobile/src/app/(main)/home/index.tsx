import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from '@/lib/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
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
import { useAuth } from '@/lib/auth-store';
import { placesApi } from '@/features/places/api/places.api';
import { communityApi } from '@/features/community/api/community.api';
import type { CommunityPostSummary, PlaceSearchResultItem } from '@/lib/types/api.types';
import { AI_SUGGESTIONS } from './data';

export default function HomeScreen() {
  const { user } = useAuth();
  const [popularPlaces, setPopularPlaces] = useState<PlaceSearchResultItem[]>([]);
  const [communityPosts, setCommunityPosts] = useState<CommunityPostSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const fetchData = useCallback(async () => {
    setError('');
    try {
      const [placesRes, postsRes] = await Promise.all([
        placesApi.searchPlaces('du lịch', 6).catch(() => []),
        communityApi.listPosts({ limit: 4 }).catch(() => ({ data: [], total: 0 })),
      ]);
      const placesList = Array.isArray(placesRes)
        ? placesRes
        : Array.isArray((placesRes as any)?.data)
          ? (placesRes as any).data
          : [];
      setPopularPlaces(placesList);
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

  const goToPlace = (googlePlaceId: string) => {
    router.push({
      pathname: '/place-detail',
      params: { id: googlePlaceId },
    });
  };

  const goToChat = () => router.push('/chat');

  const avatarUri =
    user?.avatarUrl ||
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop';

  return (
    <SafeAreaView style={styles.safe}>
      {/* Top Header */}
      <View style={styles.header}>
        <WegoLogo variant="blue" size="md" />
        <View style={styles.headerRight}>
          <Pressable
            accessibilityLabel="Thông báo"
            accessibilityRole="button"
            onPress={() => router.push('/(main)/notifications' as never)}
            style={styles.iconBtn}
          >
            <Ionicons name="notifications-outline" size={18} color="#1E293B" />
          </Pressable>
          <Pressable onPress={() => router.push('/(main)/profile' as never)}>
            <Image source={{ uri: avatarUri }} style={styles.avatar} />
          </Pressable>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* Search Bar (Bấm vào thanh tìm kiếm đưa thẳng vào màn hình chat) */}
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
          <View style={{ marginHorizontal: Spacing.md, marginBottom: Spacing.sm, padding: Spacing.sm, backgroundColor: '#FEF2F2', borderRadius: 8, borderWidth: 1, borderColor: '#FCA5A5' }}>
            <Text style={{ fontSize: 12, color: '#B91C1C', textAlign: 'center' }}>{error}</Text>
          </View>
        ) : null}

        {loading ? (
          <View style={{ paddingVertical: Spacing.xxl * 2, alignItems: 'center' }}>
            <ActivityIndicator size="large" color={Colors.blue600} />
            <Text style={{ marginTop: Spacing.md, color: Colors.textMuted }}>Đang tải khám phá...</Text>
          </View>
        ) : (
          <>
            {/* AI Recommendations Section */}
            <View style={styles.section}>
              <View style={styles.aiHeader}>
                <View>
                  <Text style={styles.aiSubTitle}>DÀNH RIÊNG CHO BẠN</Text>
                  <Text style={styles.sectionTitle}>Gợi ý từ AI</Text>
                </View>
                <Pressable onPress={goToChat}>
                  <Text style={styles.seeAll}>Khám phá</Text>
                </Pressable>
              </View>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.horizontalScroll}>
                {AI_SUGGESTIONS.map((tour) => (
                  <Pressable key={tour.id} style={styles.aiCard} onPress={goToChat}>
                    <Image source={{ uri: tour.image }} style={styles.aiImage} />
                    <View style={styles.aiBadgeContainer}>
                      <Ionicons name="flash" size={10} color="#1E293B" style={{ marginRight: 2 }} />
                      <Text style={styles.aiBadgeText}>{tour.badge}</Text>
                    </View>
                    <View style={styles.aiInfo}>
                      <Text style={styles.aiTitle}>{tour.title}</Text>
                      <Text style={styles.aiDesc} numberOfLines={2}>{tour.desc}</Text>
                      <View style={styles.aiFooter}>
                        <Text style={styles.aiPrice}>{tour.price}</Text>
                        <View style={styles.ratingRow}>
                          <Ionicons name="star" size={12} color="#F59E0B" />
                          <Text style={styles.aiRating}>{tour.rating}</Text>
                        </View>
                      </View>
                    </View>
                  </Pressable>
                ))}
              </ScrollView>
            </View>

            {/* Popular Destinations from API */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Điểm đến phổ biến</Text>
              {!Array.isArray(popularPlaces) || popularPlaces.length === 0 ? (
                <View style={{ padding: Spacing.lg, alignItems: 'center' }}>
                  <Text style={{ color: Colors.textMuted }}>Chưa có địa điểm phổ biến nào.</Text>
                </View>
              ) : (
                <View style={styles.popularContainer}>
                  {/* First place as large card */}
                  {popularPlaces[0] && (
                    <Pressable
                      style={styles.largeDestCard}
                      onPress={() => goToPlace(popularPlaces[0].googlePlaceId)}
                    >
                      <Image
                        source={{
                          uri:
                            popularPlaces[0].photos?.[0]?.photoUrl ||
                            (popularPlaces[0] as any).primaryPhoto?.url ||
                            'https://images.unsplash.com/photo-1524413840807-0c3cb6fa808d?w=800&auto=format&fit=crop',
                        }}
                        style={styles.largeDestImage}
                      />
                      <View style={styles.overlay} />
                      <View style={styles.largeDestInfo}>
                        <View style={styles.destTag}>
                          <Text style={styles.destTagText}>NỔI BẬT</Text>
                        </View>
                        <Text style={styles.destNameLarge}>{popularPlaces[0].name}</Text>
                      </View>
                    </Pressable>
                  )}

                  {/* Remaining places in row of smaller cards */}
                  <View style={styles.smallDestRow}>
                    {popularPlaces.slice(1, 5).map((place) => (
                      <Pressable
                        key={place.id}
                        style={styles.smallDestCard}
                        onPress={() => goToPlace(place.googlePlaceId)}
                      >
                        <Image
                          source={{
                            uri:
                              place.photos?.[0]?.photoUrl ||
                              (place as any).primaryPhoto?.url ||
                              'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=500&auto=format&fit=crop',
                          }}
                          style={styles.smallDestImage}
                        />
                        <View style={styles.overlay} />
                        <View style={styles.smallDestInfo}>
                          <Text style={styles.destNameSmall} numberOfLines={1}>
                            {place.name}
                          </Text>
                        </View>
                      </Pressable>
                    ))}
                  </View>
                </View>
              )}
            </View>

            {/* Community Plans from API */}
            <View style={styles.section}>
              <View style={styles.aiHeader}>
                <Text style={styles.sectionTitle}>Kế hoạch cộng đồng</Text>
                <Pressable onPress={() => router.push('/(main)/community' as never)}>
                  <Text style={styles.seeAll}>Xem tất cả</Text>
                </Pressable>
              </View>

              {communityPosts.length === 0 ? (
                <View style={{ padding: Spacing.lg, alignItems: 'center' }}>
                  <Text style={{ color: Colors.textMuted }}>Chưa có kế hoạch chia sẻ nào từ cộng đồng.</Text>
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
  headerIcon: {
    fontSize: 16,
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
  searchIcon: { fontSize: 16, marginRight: Spacing.xs, opacity: 0.6 },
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
  aiSparklesIcon: {
    fontSize: 16,
    color: Colors.white,
  },
  filterScroll: {
    maxHeight: 50,
    marginVertical: Spacing.sm,
  },
  filterContainer: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm,
    alignItems: 'center',
  },
  filterChip: {
    backgroundColor: Colors.white,
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    justifyContent: 'center',
  },
  filterChipActive: {
    backgroundColor: '#1E293B',
    borderColor: '#1E293B',
  },
  filterChipContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  filterText: {
    fontSize: FontSize.sm,
    color: Colors.textPrimary,
    fontWeight: '600',
  },
  filterTextActive: {
    color: Colors.white,
  },
  section: {
    paddingHorizontal: Spacing.lg,
    marginTop: Spacing.md,
    gap: Spacing.md,
  },
  aiHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  aiSubTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.blue500,
    letterSpacing: 1,
  },
  sectionTitle: {
    fontSize: FontSize.md,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: 2,
  },
  seeAll: {
    fontSize: FontSize.sm,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  horizontalScroll: {
    paddingVertical: Spacing.xs,
  },
  aiCard: {
    width: 220,
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    marginRight: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.separator,
    ...Shadow.card,
    position: 'relative',
  },
  aiImage: {
    width: '100%',
    height: 120,
  },
  aiBadgeContainer: {
    position: 'absolute',
    top: Spacing.sm,
    left: Spacing.sm,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  aiBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.blue600,
  },
  aiInfo: {
    padding: Spacing.md,
    gap: Spacing.xs,
  },
  aiTitle: {
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  aiDesc: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    lineHeight: 16,
  },
  aiFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.xs,
  },
  aiPrice: {
    fontSize: FontSize.xs,
    fontWeight: '800',
    color: Colors.blue500,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  aiRating: {
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  popularContainer: {
    gap: Spacing.md,
  },
  largeDestCard: {
    height: 160,
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    position: 'relative',
    ...Shadow.card,
  },
  largeDestImage: {
    width: '100%',
    height: '100%',
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 27, 43, 0.4)',
  },
  largeDestInfo: {
    position: 'absolute',
    bottom: Spacing.md,
    left: Spacing.md,
    right: Spacing.md,
    gap: 4,
  },
  destTag: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: BorderRadius.full,
  },
  destTagText: {
    fontSize: 9,
    fontWeight: '800',
    color: Colors.blue600,
  },
  destNameLarge: {
    fontSize: FontSize.lg,
    fontWeight: '800',
    color: Colors.white,
  },
  smallDestRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  smallDestCard: {
    flex: 1,
    height: 100,
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    position: 'relative',
    ...Shadow.card,
  },
  smallDestImage: {
    width: '100%',
    height: '100%',
  },
  smallDestInfo: {
    position: 'absolute',
    bottom: Spacing.sm,
    left: Spacing.sm,
  },
  destNameSmall: {
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Colors.white,
  },
  communityList: {
    gap: Spacing.sm,
  },
  communityItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.md,
    padding: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.separator,
    ...Shadow.card,
  },
  communityThumb: {
    width: 64,
    height: 64,
    borderRadius: BorderRadius.sm,
  },
  communityInfo: {
    flex: 1,
    marginLeft: Spacing.md,
    gap: 3,
  },
  communityHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  communityTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: BorderRadius.sm,
  },
  communityTagText: {
    fontSize: 9,
    fontWeight: '800',
  },
  communityMeta: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
  },
  communityTitle: {
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  communityJoined: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
  },
  arrowIcon: {
    fontSize: FontSize.lg,
    color: Colors.blue200,
    paddingHorizontal: Spacing.sm,
  },
  fab: {
    position: 'absolute',
    bottom: Spacing.lg,
    right: Spacing.lg,
    borderRadius: BorderRadius.full,
    overflow: 'hidden',
    ...Shadow.button,
    elevation: 8,
  },
  fabGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 18,
    gap: 6,
    borderRadius: BorderRadius.full,
  },
  fabIcon: {
    fontSize: 16,
  },
  fabText: {
    color: Colors.white,
    fontSize: FontSize.sm + 1,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
});
