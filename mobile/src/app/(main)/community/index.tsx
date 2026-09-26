import { Ionicons } from '@expo/vector-icons';
import { router } from '@/lib/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import { communityApi } from '@/features/community/api/community.api';
import type { CommunityPostSummary } from '@/lib/types/api.types';
import { useAuth } from '@/lib/auth-store';

export default function CommunityScreen() {
  const { user } = useAuth();
  const [activeFilter, setActiveFilter] = useState('all');
  const [posts, setPosts] = useState<CommunityPostSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchPosts = useCallback(async () => {
    try {
      const res = await communityApi.listPosts();
      setPosts(res.data || []);
    } catch {
      // Keep existing
    }
  }, []);

  useEffect(() => {
    fetchPosts().finally(() => setLoading(false));
  }, [fetchPosts]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchPosts();
    setRefreshing(false);
  }, [fetchPosts]);

  const handleToggleLike = async (post: CommunityPostSummary) => {
    const isCurrentlyLiked = post.isLiked;
    const newLikeCount = isCurrentlyLiked ? Math.max(0, post.likeCount - 1) : post.likeCount + 1;

    // Optimistic update
    setPosts((prev) =>
      prev.map((p) =>
        p.id === post.id ? { ...p, isLiked: !isCurrentlyLiked, likeCount: newLikeCount } : p,
      ),
    );

    try {
      if (isCurrentlyLiked) {
        await communityApi.unlikePost(post.id);
      } else {
        await communityApi.likePost(post.id);
      }
    } catch {
      // Revert on error
      fetchPosts();
    }
  };

  const userAvatar = user?.avatarUrl
    ? { uri: user.avatarUrl }
    : { uri: 'https://images.unsplash.com/photo-1543466835-00a7907e9de1?w=100&auto=format&fit=crop' };

  return (
    <SafeAreaView style={styles.safe}>
      {/* Header */}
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
            <Image source={userAvatar} style={styles.avatar} />
          </Pressable>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* Page Title */}
        <View style={styles.titleSection}>
          <Text style={styles.pageTitle}>Cộng đồng</Text>
        </View>

        {/* Filters */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filterScroll}
          contentContainerStyle={styles.filterContainer}
        >
          <Pressable
            onPress={() => setActiveFilter('all')}
            style={[styles.filterChip, activeFilter === 'all' && styles.filterChipActive]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Ionicons
                name="compass-outline"
                size={14}
                color={activeFilter === 'all' ? '#FFFFFF' : '#475569'}
              />
              <Text style={[styles.filterText, activeFilter === 'all' && styles.filterTextActive]}>
                Tất cả
              </Text>
            </View>
          </Pressable>
          <Pressable
            onPress={() => setActiveFilter('nature')}
            style={[styles.filterChip, activeFilter === 'nature' && styles.filterChipActive]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Ionicons
                name="leaf-outline"
                size={14}
                color={activeFilter === 'nature' ? '#FFFFFF' : '#475569'}
              />
              <Text
                style={[styles.filterText, activeFilter === 'nature' && styles.filterTextActive]}
              >
                Thiên nhiên
              </Text>
            </View>
          </Pressable>
          <Pressable
            onPress={() => setActiveFilter('food')}
            style={[styles.filterChip, activeFilter === 'food' && styles.filterChipActive]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Ionicons
                name="restaurant-outline"
                size={14}
                color={activeFilter === 'food' ? '#FFFFFF' : '#475569'}
              />
              <Text style={[styles.filterText, activeFilter === 'food' && styles.filterTextActive]}>
                Ẩm thực
              </Text>
            </View>
          </Pressable>
        </ScrollView>

        {loading && posts.length === 0 ? (
          <View style={{ paddingVertical: Spacing.xxl }}>
            <ActivityIndicator size="small" color={Colors.blue600} />
          </View>
        ) : posts.length > 0 ? (
          /* Real posts from API */
          <View style={styles.tourList}>
            {posts.map((post) => {
              const coverUri =
                post.coverImage ||
                'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800&auto=format&fit=crop';
              const authorAvatar =
                post.user.avatarUrl ||
                'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop';

              return (
                <Pressable
                  key={post.id}
                  style={styles.tourCard}
                  onPress={() =>
                    router.push({
                      pathname: '/community-plan-detail' as any,
                      params: {
                        id: String(post.id),
                        title: post.title || 'Hành trình khám phá',
                        author: post.user.fullName,
                        likes: `${post.likeCount} Likes`,
                        image: coverUri,
                      },
                    })
                  }
                >
                  <View style={styles.coverContainer}>
                    <Image source={{ uri: coverUri }} style={styles.coverImage} />
                    <View style={styles.cardHeaderOverlay}>
                      <View style={styles.visibilityBadge}>
                        <Ionicons name="earth" size={13} color="#1E293B" />
                        <Text style={styles.visibilityText}>Công khai</Text>
                      </View>
                      <Pressable
                        style={styles.heartBtn}
                        onPress={() => handleToggleLike(post)}
                      >
                        <Ionicons
                          name={post.isLiked ? 'heart' : 'heart-outline'}
                          size={16}
                          color={post.isLiked ? '#EF4444' : '#1E293B'}
                        />
                      </Pressable>
                    </View>
                  </View>

                  <View style={styles.cardBody}>
                    <View style={styles.cardBodyTop}>
                      <View style={styles.titleCol}>
                        <Text style={styles.tourTitle}>{post.title || 'Hành trình trải nghiệm'}</Text>
                        <Text style={styles.tourDesc} numberOfLines={2}>
                          {post.content}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.authorRow}>
                      <View style={styles.authorLeft}>
                        <Image source={{ uri: authorAvatar }} style={styles.authorAvatar} />
                        <Text style={styles.authorName}>{post.user.fullName}</Text>
                      </View>
                      <View style={styles.authorStats}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                          <Ionicons
                            name={post.isLiked ? 'heart' : 'heart-outline'}
                            size={14}
                            color={post.isLiked ? '#EF4444' : Colors.textMuted}
                          />
                          <Text style={styles.statText}>{post.likeCount}</Text>
                        </View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                          <Ionicons name="chatbubble-outline" size={14} color={Colors.textMuted} />
                          <Text style={styles.statText}>{post.commentCount}</Text>
                        </View>
                      </View>
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>
        ) : (
          /* Empty state when database has no posts */
          <View style={styles.emptyStateContainer}>
            <View style={styles.emptyIconWrap}>
              <Ionicons name="chatbubbles-outline" size={48} color={Colors.blue400} />
            </View>
            <Text style={styles.emptyTitle}>Chưa có bài viết nào</Text>
            <Text style={styles.emptySubtitle}>
              Hiện chưa có bài đăng nào từ cộng đồng. Hãy là người đầu tiên chia sẻ chuyến đi của bạn lên WEGO!
            </Text>
            <Pressable style={styles.refreshBtn} onPress={onRefresh}>
              <Ionicons name="reload" size={15} color="#FFFFFF" />
              <Text style={styles.refreshBtnText}>Làm mới danh sách</Text>
            </Pressable>
          </View>
        )}

        <View style={{ height: Spacing.xxl }} />
      </ScrollView>

      {/* FAB */}
      <Pressable
        style={styles.fab}
        onPress={() => {
          Alert.alert(
            'Tạo bài đăng',
            'Để tạo bài đăng lên cộng đồng, hãy vào mục "Chuyến đi" và chọn kế hoạch bạn muốn chia sẻ.',
            [
              { text: 'Đóng', style: 'cancel' },
              { text: 'Đến Chuyến đi', onPress: () => router.push('/(main)/trip' as never) },
            ],
          );
        }}
      >
        <Ionicons name="add" size={26} color="#FFFFFF" />
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  scrollContent: { paddingBottom: Spacing.lg },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.white,
  },
  titleSection: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xs,
  },
  pageTitle: { fontSize: FontSize.xl, fontWeight: '800', color: Colors.textPrimary },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: { width: 36, height: 36, borderRadius: 18 },
  filterScroll: { marginTop: Spacing.sm },
  filterContainer: { paddingHorizontal: Spacing.lg, gap: Spacing.sm },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
  },
  filterChipActive: { backgroundColor: Colors.blue500 },
  filterText: { fontSize: FontSize.xs, fontWeight: '600', color: '#475569' },
  filterTextActive: { color: '#FFFFFF' },
  tourList: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.lg, gap: Spacing.lg },
  tourCard: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    overflow: 'hidden',
    ...Shadow.card,
  },
  coverContainer: { height: 180, position: 'relative' },
  coverImage: { width: '100%', height: '100%' },
  cardHeaderOverlay: {
    position: 'absolute',
    top: Spacing.sm,
    left: Spacing.sm,
    right: Spacing.sm,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  visibilityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.92)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  visibilityText: { fontSize: FontSize.xs, fontWeight: '700', color: '#1E293B' },
  heartBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: { padding: Spacing.md, gap: Spacing.sm },
  cardBodyTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  titleCol: { flex: 1 },
  tourTitle: { fontSize: FontSize.base, fontWeight: '800', color: Colors.textPrimary },
  tourDesc: { fontSize: FontSize.xs, color: Colors.textMuted, marginTop: 4, lineHeight: 18 },
  authorRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: Spacing.xs,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  authorLeft: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  authorAvatar: { width: 24, height: 24, borderRadius: 12 },
  authorName: { fontSize: FontSize.xs, fontWeight: '600', color: Colors.textPrimary },
  authorStats: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  statText: { fontSize: FontSize.xs, color: Colors.textMuted },
  emptyStateContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.xxl * 1.5,
    gap: Spacing.sm,
  },
  emptyIconWrap: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.blue50,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sm,
  },
  emptyTitle: {
    fontSize: FontSize.lg,
    fontWeight: '800',
    color: Colors.textPrimary,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: FontSize.sm,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 20,
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.blue500,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.md,
    marginTop: Spacing.md,
  },
  refreshBtnText: {
    color: '#FFFFFF',
    fontSize: FontSize.xs,
    fontWeight: '700',
  },
  fab: {
    position: 'absolute',
    bottom: Spacing.xl,
    right: Spacing.lg,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.blue500,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.blue500,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 8,
  },
});
