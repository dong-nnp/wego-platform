import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from 'expo-router';
import { router } from '@/lib/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { WegoLogo } from '@/components/WegoLogo';
import { BorderRadius, Colors, FontSize, Shadow, Spacing } from '@/lib/theme';
import { communityApi } from '@/features/community/api/community.api';
import { tripsApi } from '@/features/trips/api/trips.api';
import type { CommunityPostSummary, TripSummaryItem } from '@/lib/types/api.types';
import { useAuth } from '@/lib/auth-store';
import { SmartImage } from '@/components/SmartImage';
import { UserAvatar } from '@/components/UserAvatar';
import { NotificationBell } from '@/components/NotificationBell';
import { toast } from '@/components/ui/Toast';
import { PostRatingPicker } from '@/features/community/components/PostRatingPicker';
import {
  PostMediaUploader,
  type LocalMediaItem,
} from '@/features/community/components/PostMediaUploader';
import { PostMediaViewer } from '@/features/community/components/PostMediaViewer';
import { CommunityListSkeleton } from '@/components/ui/SkeletonPlaceholder';
import { ConfirmModal, type ConfirmVariant } from '@/components/ui/ConfirmModal';

function formatTimeAgo(dateString?: string): string {
  if (!dateString) return '';
  const date = new Date(dateString);
  const now = new Date();
  const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (diffInSeconds < 60) return 'Vừa xong';
  const diffInMinutes = Math.floor(diffInSeconds / 60);
  if (diffInMinutes < 60) return `${diffInMinutes} phút trước`;
  const diffInHours = Math.floor(diffInMinutes / 60);
  if (diffInHours < 24) return `${diffInHours} giờ trước`;
  const diffInDays = Math.floor(diffInHours / 24);
  if (diffInDays < 7) return `${diffInDays} ngày trước`;
  const diffInWeeks = Math.floor(diffInDays / 7);
  if (diffInWeeks < 4) return `${diffInWeeks} tuần trước`;
  return date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
}

export default function CommunityScreen() {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  const { user } = useAuth();
  const [activeFilter, setActiveFilter] = useState('all');
  const [posts, setPosts] = useState<CommunityPostSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  // Custom Confirm Modal
  const [confirmModal, setConfirmModal] = useState<{
    visible: boolean;
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    variant?: ConfirmVariant;
    icon?: keyof typeof Ionicons.glyphMap;
    loading?: boolean;
    onConfirm: () => void | Promise<void>;
  } | null>(null);
  const [confirmModalLoading, setConfirmModalLoading] = useState(false);

  const filteredPosts = useMemo(() => {
    if (activeFilter === 'all') return posts;
    if (activeFilter === 'nature') {
      const keywords = [
        'biển',
        'núi',
        'rừng',
        'hồ',
        'thiên nhiên',
        'đảo',
        'thác',
        'đèo',
        'bãi',
        'đồi',
        'nature',
        'trekking',
        'vườn',
        'phong cảnh',
        'vịnh',
        'suối',
        'cắm trại',
        'camp',
        'đà lạt',
        'sapa',
        'hà giang',
        'phú quốc',
      ];
      return posts.filter((p) => {
        const text = `${p.title || ''} ${p.content || ''} ${p.trip?.title || ''}`.toLowerCase();
        return keywords.some((k) => text.includes(k));
      });
    }
    if (activeFilter === 'food') {
      const keywords = [
        'ăn',
        'ẩm thực',
        'quán',
        'món',
        'uống',
        'cafe',
        'cà phê',
        'food',
        'nhà hàng',
        'bún',
        'phở',
        'lẩu',
        'nướng',
        'bánh',
        'đặc sản',
        'chợ đêm',
        'nem',
        'bánh mì',
        'chè',
        'hải sản',
      ];
      return posts.filter((p) => {
        const text = `${p.title || ''} ${p.content || ''} ${p.trip?.title || ''}`.toLowerCase();
        return keywords.some((k) => text.includes(k));
      });
    }
    if (activeFilter === 'culture') {
      const keywords = [
        'chùa',
        'đền',
        'di tích',
        'lăng',
        'phố cổ',
        'bảo tàng',
        'lịch sử',
        'cổ kính',
        'huế',
        'hội an',
        'hà nội',
        'văn hoá',
        'kiến trúc',
      ];
      return posts.filter((p) => {
        const text = `${p.title || ''} ${p.content || ''} ${p.trip?.title || ''}`.toLowerCase();
        return keywords.some((k) => text.includes(k));
      });
    }
    if (activeFilter === 'chill') {
      const keywords = [
        'resort',
        'chill',
        'nghỉ dưỡng',
        'homestay',
        'khách sạn',
        'view',
        'hoàng hôn',
        'bình minh',
        'spa',
        'thư giãn',
        'biển vắng',
      ];
      return posts.filter((p) => {
        const text = `${p.title || ''} ${p.content || ''} ${p.trip?.title || ''}`.toLowerCase();
        return keywords.some((k) => text.includes(k));
      });
    }
    return posts;
  }, [posts, activeFilter]);

  // Trip sharing state
  const [loadingTrips, setLoadingTrips] = useState(false);
  const [completedTrips, setCompletedTrips] = useState<TripSummaryItem[]>([]);
  const [selectTripModalVisible, setSelectTripModalVisible] = useState(false);
  const [selectedTripToShare, setSelectedTripToShare] = useState<TripSummaryItem | null>(null);

  const [shareModalVisible, setShareModalVisible] = useState(false);
  const [postTitle, setPostTitle] = useState('');
  const [postContent, setPostContent] = useState('');
  const [postRating, setPostRating] = useState<number | null>(null);
  const [postMediaList, setPostMediaList] = useState<LocalMediaItem[]>([]);
  const [isPublishing, setIsPublishing] = useState(false);

  const insets = useSafeAreaInsets();
  const navigation = useNavigation();

  // Hide Bottom Tab Bar while modals are open to avoid awkward overlapping
  useEffect(() => {
    const parent = navigation.getParent();
    if (!parent) return;

    const isAnyModalOpen = selectTripModalVisible || shareModalVisible;
    if (isAnyModalOpen) {
      parent.setOptions({ tabBarStyle: { display: 'none' } });
    } else {
      parent.setOptions({ tabBarStyle: undefined });
    }

    return () => {
      parent.setOptions({ tabBarStyle: undefined });
    };
  }, [selectTripModalVisible, shareModalVisible, navigation]);

  const fetchPosts = useCallback(
    async (pageNum = 1, append = false) => {
      try {
        const PAGE_SIZE = 15;
        const res = await communityApi.listPosts({ page: pageNum, limit: PAGE_SIZE });
        const newItems = res.data || [];
        if (append) {
          setPosts((prev) => [...prev, ...newItems]);
        } else {
          setPosts(newItems);
        }
        setPage(pageNum);
        const total = res.total ?? 0;
        setHasMore(
          newItems.length >= PAGE_SIZE &&
            (append ? posts.length + newItems.length : newItems.length) < total,
        );
      } catch {
        // Keep existing
      }
    },
    [posts.length],
  );

  useEffect(() => {
    fetchPosts(1, false).finally(() => setLoading(false));
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchPosts(1, false);
    setRefreshing(false);
  }, [fetchPosts]);

  const handleLoadMore = async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    await fetchPosts(page + 1, true);
    setLoadingMore(false);
  };

  const handleToggleLike = async (post: CommunityPostSummary) => {
    if (!user) {
      setConfirmModal({
        visible: true,
        title: 'Yêu cầu đăng nhập',
        message: 'Vui lòng đăng nhập tài khoản WEGO để bày tỏ cảm xúc với bài viết này.',
        confirmText: 'Đăng nhập ngay',
        cancelText: 'Để sau',
        variant: 'primary',
        icon: 'heart-outline',
        onConfirm: () => {
          setConfirmModal(null);
          router.push('/(auth)/login' as never);
        },
      });
      return;
    }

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

  const handleCloneTrip = (post: CommunityPostSummary) => {
    if (!user) {
      setConfirmModal({
        visible: true,
        title: 'Yêu cầu đăng nhập',
        message:
          'Vui lòng đăng nhập tài khoản WEGO để sao chép lịch trình này về tài khoản của bạn.',
        confirmText: 'Đăng nhập ngay',
        cancelText: 'Để sau',
        variant: 'primary',
        icon: 'copy-outline',
        onConfirm: () => {
          setConfirmModal(null);
          router.push('/(auth)/login' as never);
        },
      });
      return;
    }

    setConfirmModal({
      visible: true,
      title: 'Sao chép kế hoạch',
      message: `Bạn có muốn sao chép lịch trình "${post.title || 'Chuyến đi'}" thành một kế hoạch mới của bạn?`,
      confirmText: 'Sao chép ngay',
      cancelText: 'Hủy',
      variant: 'primary',
      icon: 'copy-outline',
      onConfirm: async () => {
        try {
          setConfirmModalLoading(true);
          const res = await communityApi.cloneTrip(post.id);
          toast.success('Đã sao chép lịch trình vào danh sách chuyến đi của bạn.');
          setConfirmModal(null);
          router.push({
            pathname: '/trip-plan-detail' as any,
            params: { id: String(res.clonedTripId) },
          });
        } catch (err: any) {
          toast.error(err?.message || 'Không thể sao chép lịch trình.');
        } finally {
          setConfirmModalLoading(false);
        }
      },
    });
  };

  const handlePressFab = async () => {
    if (!user) {
      setConfirmModal({
        visible: true,
        title: 'Yêu cầu đăng nhập',
        message: 'Vui lòng đăng nhập để chia sẻ chuyến đi tuyệt vời của bạn lên cộng đồng WEGO.',
        confirmText: 'Đăng nhập ngay',
        cancelText: 'Để sau',
        variant: 'primary',
        icon: 'share-social-outline',
        onConfirm: () => {
          setConfirmModal(null);
          router.push('/(auth)/login' as never);
        },
      });
      return;
    }

    try {
      setLoadingTrips(true);
      const res = await tripsApi.getMyTrips({ status: 'COMPLETED', role: 'OWNER' });
      const completed = res.data || [];
      setCompletedTrips(completed);

      if (completed.length === 0) {
        setConfirmModal({
          visible: true,
          title: 'Chưa có chuyến đi hoàn thành',
          message:
            'Chỉ những chuyến đi đã HOÀN THÀNH mới có thể chia sẻ lên Cộng đồng. Hãy vào mục "Chuyến đi" để hoàn thành lịch trình của bạn nhé!',
          confirmText: 'Đến Chuyến đi',
          cancelText: 'Đóng',
          variant: 'info',
          icon: 'information-circle-outline',
          onConfirm: () => {
            setConfirmModal(null);
            router.push('/(main)/trip' as never);
          },
        });
      } else if (completed.length === 1) {
        setSelectedTripToShare(completed[0]);
        setPostTitle(completed[0].title);
        setPostContent('');
        setShareModalVisible(true);
      } else {
        setSelectTripModalVisible(true);
      }
    } catch {
      toast.error('Không thể tải danh sách chuyến đi của bạn.');
    } finally {
      setLoadingTrips(false);
    }
  };

  const handleSelectTrip = (trip: TripSummaryItem) => {
    setSelectedTripToShare(trip);
    setPostTitle(trip.title);
    setPostContent('');
    setPostRating(null);
    setPostMediaList([]);
    setSelectTripModalVisible(false);
    setShareModalVisible(true);
  };

  const handleSubmitPost = async () => {
    if (!selectedTripToShare) return;
    if (!postContent.trim()) {
      toast.warning('Vui lòng nhập cảm nhận hoặc chia sẻ kinh nghiệm cho chuyến đi.', 'Lưu ý');
      return;
    }

    if (postMediaList.some((m) => m.isUploading)) {
      toast.info('Vui lòng đợi các hình ảnh/video tải lên hoàn tất trước khi đăng bài.');
      return;
    }

    const successfulMedia = postMediaList
      .filter((m) => Boolean(m.remoteUrl))
      .map((m, idx) => ({
        url: m.remoteUrl!,
        mediaType: m.type,
        publicId: m.publicId,
        orderIndex: idx,
        thumbnailUrl: m.thumbnailUrl,
      }));

    try {
      setIsPublishing(true);
      await communityApi.createPost({
        tripId: selectedTripToShare.id,
        title: postTitle.trim() || selectedTripToShare.title,
        content: postContent.trim(),
        experienceRating: postRating,
        media: successfulMedia.length > 0 ? successfulMedia : undefined,
        visibility: 'PUBLIC',
      });
      setShareModalVisible(false);
      setSelectedTripToShare(null);
      setPostMediaList([]);
      setPostRating(null);
      toast.success('Lịch trình của bạn đã được đăng lên Cộng đồng WEGO thành công.');
      await fetchPosts();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Không thể đăng bài lên cộng đồng.');
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      {/* Header */}
      <View style={styles.header}>
        <WegoLogo variant="blue" size="md" />
        <View style={styles.headerRight}>
          <Pressable
            accessibilityLabel="Trò chuyện AI"
            accessibilityRole="button"
            onPress={() => router.push('/chat')}
            style={styles.iconBtn}
          >
            <Ionicons name="chatbox-outline" size={18} color={themeColor('#1E293B')} />
          </Pressable>
          <NotificationBell size={18} color={themeColor('#1E293B')} style={styles.iconBtn} />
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
                color={themeColor(activeFilter === 'all' ? '#FFFFFF' : '#475569')}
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
                color={themeColor(activeFilter === 'nature' ? '#FFFFFF' : '#475569')}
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
                color={themeColor(activeFilter === 'food' ? '#FFFFFF' : '#475569')}
              />
              <Text style={[styles.filterText, activeFilter === 'food' && styles.filterTextActive]}>
                Ẩm thực
              </Text>
            </View>
          </Pressable>
          <Pressable
            onPress={() => setActiveFilter('culture')}
            style={[styles.filterChip, activeFilter === 'culture' && styles.filterChipActive]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Ionicons
                name="business-outline"
                size={14}
                color={themeColor(activeFilter === 'culture' ? '#FFFFFF' : '#475569')}
              />
              <Text
                style={[styles.filterText, activeFilter === 'culture' && styles.filterTextActive]}
              >
                Văn hoá
              </Text>
            </View>
          </Pressable>
          <Pressable
            onPress={() => setActiveFilter('chill')}
            style={[styles.filterChip, activeFilter === 'chill' && styles.filterChipActive]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Ionicons
                name="cafe-outline"
                size={14}
                color={themeColor(activeFilter === 'chill' ? '#FFFFFF' : '#475569')}
              />
              <Text
                style={[styles.filterText, activeFilter === 'chill' && styles.filterTextActive]}
              >
                Nghỉ dưỡng
              </Text>
            </View>
          </Pressable>
        </ScrollView>

        {loading && posts.length === 0 ? (
          <CommunityListSkeleton count={3} />
        ) : filteredPosts.length > 0 ? (
          /* Real posts from API */
          <View style={styles.tourList}>
            {filteredPosts.map((post) => {
              const coverUri = post.coverImage || null;

              const daysCount = post.trip?._count?.days || 0;
              const durationText =
                daysCount > 0 ? `⏱ ${daysCount} Ngày ${Math.max(1, daysCount - 1)} Đêm` : null;
              const costText = post.trip?.estimatedCost
                ? `${(Number(post.trip.estimatedCost) / 1000000).toFixed(1).replace('.0', '')}tr đ`
                : null;
              const tripLocation =
                post.title?.replace(/^Chuyến đi\s*/i, '').trim() ||
                post.trip?.title?.replace(/^Chuyến đi\s*/i, '').trim() ||
                'Việt Nam';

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
                        image: coverUri || undefined,
                      },
                    })
                  }
                >
                  <View style={styles.coverContainer}>
                    <SmartImage
                      source={coverUri ? { uri: coverUri } : null}
                      isTripCover={true}
                      destination={tripLocation}
                      style={styles.coverImage}
                      resizeMode="cover"
                      badgeSize="small"
                      badgePosition="bottom-left"
                    />
                    <View style={styles.cardHeaderOverlay}>
                      <View style={styles.visibilityBadge}>
                        <Ionicons
                          name={durationText ? 'time-outline' : 'earth'}
                          size={13}
                          color={themeColor('#0058A8')}
                        />
                        <Text style={styles.visibilityText}>{durationText || 'Công khai'}</Text>
                      </View>
                      <Pressable style={styles.heartBtn} onPress={() => handleToggleLike(post)}>
                        <Ionicons
                          name={post.isLiked ? 'heart' : 'heart-outline'}
                          size={16}
                          color={themeColor(post.isLiked ? '#EF4444' : '#1E293B')}
                        />
                      </Pressable>
                    </View>
                  </View>

                  <View style={styles.cardBody}>
                    <View style={styles.cardBodyTop}>
                      <View style={styles.titleCol}>
                        <View
                          style={{
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <Text style={[styles.tourTitle, { flex: 1 }]}>
                            {post.title || post.trip?.title || 'Hành trình trải nghiệm'}
                          </Text>
                          {costText ? (
                            <View style={{ alignItems: 'flex-end', marginLeft: 8 }}>
                              <Text
                                style={{
                                  fontSize: 14,
                                  fontWeight: '800',
                                  color: themeColor('#0058A8'),
                                }}
                              >
                                {costText}
                              </Text>
                              <Text
                                style={{
                                  fontSize: 9,
                                  fontWeight: '600',
                                  color: themeColor('#64748B'),
                                }}
                              >
                                TRỌN GÓI
                              </Text>
                            </View>
                          ) : null}
                        </View>
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                            marginTop: 4,
                          }}
                        >
                          <Ionicons
                            name="location-outline"
                            size={13}
                            color={themeColor('#64748B')}
                          />
                          <Text
                            style={{ fontSize: 12, color: themeColor('#64748B') }}
                            numberOfLines={1}
                          >
                            {tripLocation}
                          </Text>
                        </View>

                        {/* Điểm trải nghiệm và Album ảnh / Video */}
                        <PostMediaViewer
                          media={post.media}
                          coverImage={null}
                          experienceRating={post.experienceRating}
                        />

                        {post.content ? (
                          <Text style={styles.tourDesc} numberOfLines={2}>
                            {post.content}
                          </Text>
                        ) : null}
                      </View>
                    </View>

                    <View style={styles.authorRow}>
                      <View style={styles.authorLeft}>
                        <UserAvatar
                          userId={post.user.id ?? null}
                          url={post.user.avatarUrl ?? null}
                          name={post.user.fullName}
                          size={28}
                          style={styles.authorAvatar}
                        />
                        <View style={{ flexShrink: 1 }}>
                          <Text style={styles.authorName} numberOfLines={1}>
                            {post.user.fullName}
                          </Text>
                          {post.createdAt ? (
                            <Text style={styles.timeAgoText}>{formatTimeAgo(post.createdAt)}</Text>
                          ) : null}
                        </View>
                      </View>
                      <View style={styles.authorStats}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                          <Ionicons
                            name={post.isLiked ? 'heart' : 'heart-outline'}
                            size={14}
                            color={themeColor(post.isLiked ? '#EF4444' : Colors.textMuted)}
                          />
                          <Text style={styles.statText}>{post.likeCount}</Text>
                        </View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                          <Ionicons
                            name="chatbubble-outline"
                            size={14}
                            color={themeColor(Colors.textMuted)}
                          />
                          <Text style={styles.statText}>{post.commentCount}</Text>
                        </View>
                      </View>
                    </View>

                    {/* Nút Sao chép kế hoạch chuẩn WEGO */}
                    <Pressable style={styles.cloneTripBtn} onPress={() => handleCloneTrip(post)}>
                      <Ionicons name="copy-outline" size={15} color={themeColor('#FFFFFF')} />
                      <Text style={styles.cloneTripBtnText}>Sao chép kế hoạch</Text>
                    </Pressable>
                  </View>
                </Pressable>
              );
            })}
            {hasMore && (
              <Pressable
                style={styles.loadMorePostsBtn}
                onPress={handleLoadMore}
                disabled={loadingMore}
              >
                {loadingMore ? (
                  <ActivityIndicator size="small" color={themeColor('#0058A8')} />
                ) : (
                  <Text style={styles.loadMorePostsText}>Tải thêm bài viết</Text>
                )}
              </Pressable>
            )}
          </View>
        ) : posts.length > 0 ? (
          /* Filtered empty state */
          <View style={styles.emptyStateContainer}>
            <View style={styles.emptyIconWrap}>
              <Ionicons
                name={activeFilter === 'nature' ? 'leaf-outline' : 'restaurant-outline'}
                size={42}
                color={themeColor(Colors.blue500)}
              />
            </View>
            <Text style={styles.emptyTitle}>Chưa có bài viết phù hợp</Text>
            <Text style={styles.emptySubtitle}>
              Hiện chưa có bài chia sẻ nào thuộc chủ đề &quot;
              {activeFilter === 'nature' ? 'Thiên nhiên' : 'Ẩm thực'}&quot;. Bạn hãy thử chọn chủ đề
              khác hoặc là người đầu tiên chia sẻ nhé!
            </Text>
            <Pressable style={styles.refreshBtn} onPress={() => setActiveFilter('all')}>
              <Ionicons name="compass-outline" size={15} color={themeColor('#FFFFFF')} />
              <Text style={styles.refreshBtnText}>Xem tất cả bài viết</Text>
            </Pressable>
          </View>
        ) : (
          /* Empty state when database has no posts */
          <View style={styles.emptyStateContainer}>
            <View style={styles.emptyIconWrap}>
              <Ionicons name="chatbubbles-outline" size={48} color={themeColor(Colors.blue400)} />
            </View>
            <Text style={styles.emptyTitle}>Chưa có bài viết nào</Text>
            <Text style={styles.emptySubtitle}>
              Hiện chưa có bài đăng nào từ cộng đồng. Hãy là người đầu tiên chia sẻ chuyến đi của
              bạn lên WEGO!
            </Text>
            <Pressable style={styles.refreshBtn} onPress={onRefresh}>
              <Ionicons name="reload" size={15} color={themeColor('#FFFFFF')} />
              <Text style={styles.refreshBtnText}>Làm mới danh sách</Text>
            </Pressable>
          </View>
        )}

        <View style={{ height: Spacing.xxl }} />
      </ScrollView>

      {/* FAB */}
      <Pressable style={styles.fab} onPress={handlePressFab} disabled={loadingTrips}>
        {loadingTrips ? (
          <ActivityIndicator size="small" color={themeColor('#FFFFFF')} />
        ) : (
          <Ionicons name="add" size={26} color={themeColor('#FFFFFF')} />
        )}
      </Pressable>

      {/* --- SELECT COMPLETED TRIP MODAL --- */}
      <Modal
        visible={selectTripModalVisible}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setSelectTripModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <View style={styles.modalHeaderRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={styles.modalHeaderIconCircle}>
                  <Ionicons name="map" size={18} color={themeColor('#0060A9')} />
                </View>
                <Text style={styles.modalTitle}>Chọn chuyến đi để chia sẻ</Text>
              </View>
              <Pressable
                style={styles.modalCloseBtn}
                onPress={() => setSelectTripModalVisible(false)}
                hitSlop={10}
              >
                <Ionicons name="close" size={20} color={themeColor('#64748B')} />
              </Pressable>
            </View>

            <Text style={styles.modalSubtitle}>
              Chỉ các chuyến đi đã hoàn thành mới được hiển thị dưới đây.
            </Text>

            <ScrollView
              showsVerticalScrollIndicator={false}
              style={{ maxHeight: 380, marginTop: Spacing.xs }}
            >
              <View style={{ gap: Spacing.sm }}>
                {completedTrips.map((t) => (
                  <Pressable
                    key={t.id}
                    style={styles.tripPickerCard}
                    onPress={() => handleSelectTrip(t)}
                  >
                    <SmartImage
                      source={t.coverPhoto ? { uri: t.coverPhoto } : null}
                      destination={t.title}
                      isTripCover={true}
                      style={styles.tripPickerThumb}
                    />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.tripPickerTitle} numberOfLines={1}>
                        {t.title}
                      </Text>
                      <Text style={styles.tripPickerMeta}>
                        {t.totalDays || 1} ngày • {t.totalPlaces || 0} địa điểm
                      </Text>
                      <View style={styles.tripPickerBadgeRow}>
                        <View style={styles.completedBadgePill}>
                          <Ionicons
                            name="checkmark-circle"
                            size={11}
                            color={themeColor('#16A34A')}
                          />
                          <Text style={styles.completedBadgeText}>Đã hoàn thành</Text>
                        </View>
                      </View>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={themeColor('#94A3B8')} />
                  </Pressable>
                ))}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* --- SHARE POST MODAL --- */}
      <Modal
        visible={shareModalVisible}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setShareModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalBackdrop}
        >
          <View style={[styles.modalSheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <View style={styles.modalHeaderRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={styles.modalHeaderIconCircle}>
                  <Ionicons name="earth" size={18} color={themeColor('#0060A9')} />
                </View>
                <Text style={styles.modalTitle}>Chia sẻ lên Cộng đồng</Text>
              </View>
              <Pressable
                style={styles.modalCloseBtn}
                onPress={() => setShareModalVisible(false)}
                hitSlop={10}
              >
                <Ionicons name="close" size={20} color={themeColor('#64748B')} />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 420 }}>
              {selectedTripToShare && (
                <View style={styles.tripPreviewCard}>
                  <SmartImage
                    source={
                      selectedTripToShare.coverPhoto
                        ? { uri: selectedTripToShare.coverPhoto }
                        : null
                    }
                    destination={selectedTripToShare.title}
                    isTripCover={true}
                    style={styles.tripPreviewThumb}
                  />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.tripPreviewTitle} numberOfLines={1}>
                      {selectedTripToShare.title}
                    </Text>
                    <Text style={styles.tripPreviewMeta}>
                      {selectedTripToShare.totalDays || 1} ngày •{' '}
                      {selectedTripToShare.totalPlaces || 0} địa điểm
                    </Text>
                  </View>
                </View>
              )}

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Tiêu đề bài viết</Text>
                <TextInput
                  style={styles.textInput}
                  value={postTitle}
                  onChangeText={setPostTitle}
                  placeholder="Tiêu đề bài viết chia sẻ..."
                  placeholderTextColor={themeColor(Colors.textMuted)}
                  maxLength={150}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>
                  Cảm nhận & Kinh nghiệm chuyến đi{' '}
                  <Text style={{ color: themeColor('#EF4444') }}>*</Text>
                </Text>
                <TextInput
                  style={[styles.textInput, styles.textArea]}
                  value={postContent}
                  onChangeText={setPostContent}
                  placeholder="Chia sẻ cảm nhận, lịch trình nổi bật, mẹo du lịch, lưu ý chi phí cho cộng đồng..."
                  placeholderTextColor={themeColor(Colors.textMuted)}
                  multiline
                  numberOfLines={4}
                  textAlignVertical="top"
                />
              </View>

              {/* Chấm điểm trải nghiệm */}
              <PostRatingPicker value={postRating} onChange={setPostRating} />

              {/* Đính kèm hình ảnh và video */}
              <PostMediaUploader mediaItems={postMediaList} onChangeMedia={setPostMediaList} />

              <View style={styles.visibilityNote}>
                <Ionicons name="globe-outline" size={14} color={themeColor('#0284C7')} />
                <Text style={styles.visibilityNoteText}>
                  Bài viết sẽ được đăng công khai trên tab Cộng đồng WEGO để mọi người cùng học hỏi
                  lịch trình.
                </Text>
              </View>
            </ScrollView>

            <View style={styles.modalActionsRow}>
              <Pressable
                style={styles.cancelBtn}
                onPress={() => setShareModalVisible(false)}
                disabled={isPublishing}
              >
                <Text style={styles.cancelBtnText}>Hủy</Text>
              </Pressable>

              <Pressable
                style={[styles.submitBtn, isPublishing && styles.submitBtnDisabled]}
                onPress={handleSubmitPost}
                disabled={isPublishing}
              >
                {isPublishing ? (
                  <ActivityIndicator size="small" color={themeColor('#FFFFFF')} />
                ) : (
                  <>
                    <Ionicons name="paper-plane" size={16} color={themeColor('#FFFFFF')} />
                    <Text style={styles.submitBtnText}>Đăng ngay</Text>
                  </>
                )}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Global Confirm Modal */}
      {confirmModal && (
        <ConfirmModal
          visible={confirmModal.visible}
          title={confirmModal.title}
          message={confirmModal.message}
          confirmText={confirmModal.confirmText}
          cancelText={confirmModal.cancelText}
          variant={confirmModal.variant}
          icon={confirmModal.icon}
          loading={confirmModalLoading}
          onConfirm={confirmModal.onConfirm}
          onCancel={() => {
            if (!confirmModalLoading) setConfirmModal(null);
          }}
        />
      )}
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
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
  cardBodyTop: {
    gap: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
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
  authorLeft: {
    minWidth: 0,
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  authorAvatar: { width: 24, height: 24, borderRadius: 12 },
  authorName: {
    flexShrink: 1,
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  timeAgoText: {
    fontSize: 10,
    color: '#94A3B8',
    marginTop: 1,
  },
  authorStats: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statText: { fontSize: FontSize.xs, color: Colors.textMuted },
  loadMorePostsBtn: {
    backgroundColor: '#EFF6FF',
    paddingVertical: 12,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.sm,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  loadMorePostsText: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: '#0058A8',
  },
  cloneTripBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#0058A8',
    paddingVertical: 10,
    borderRadius: BorderRadius.md,
    marginTop: 4,
    shadowColor: '#0058A8',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 2,
  },
  cloneTripBtnText: {
    color: '#FFFFFF',
    fontSize: FontSize.xs + 1,
    fontWeight: '700',
  },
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

  // Modal Backdrop & Sheet
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalSheet: {
    width: '92%',
    maxHeight: '85%',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: Spacing.lg,
    gap: Spacing.sm,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 8,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: Spacing.xs,
  },
  modalHeaderIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#E0F2FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    fontSize: FontSize.md,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSubtitle: {
    fontSize: FontSize.xs,
    color: '#64748B',
    marginBottom: Spacing.xs,
  },

  // Trip Picker Card
  tripPickerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  tripPickerThumb: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
  },
  tripPickerTitle: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: '#0F172A',
  },
  tripPickerMeta: {
    fontSize: 11,
    color: '#64748B',
  },
  tripPickerBadgeRow: {
    flexDirection: 'row',
    marginTop: 2,
  },
  completedBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
  },
  completedBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#15803D',
  },

  // Share Form Preview Card
  tripPreviewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: Spacing.sm,
  },
  tripPreviewThumb: {
    width: 50,
    height: 50,
    borderRadius: 10,
    backgroundColor: '#E2E8F0',
  },
  tripPreviewTitle: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: '#0F172A',
  },
  tripPreviewMeta: {
    fontSize: 11,
    color: '#0284C7',
    fontWeight: '600',
  },

  // Inputs
  inputGroup: {
    gap: 6,
    marginBottom: Spacing.sm,
  },
  inputLabel: {
    fontSize: FontSize.xs + 0.5,
    fontWeight: '700',
    color: '#334155',
  },
  textInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: FontSize.sm,
    color: '#0F172A',
  },
  textArea: {
    minHeight: 88,
  },
  visibilityNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F0F9FF',
    borderRadius: 10,
    padding: 10,
    marginVertical: 4,
  },
  visibilityNoteText: {
    fontSize: 11,
    color: '#0369A1',
    flex: 1,
    lineHeight: 16,
  },

  // Modal Actions
  modalActionsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: Spacing.sm,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F1F5F9',
  },
  cancelBtnText: {
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: '#64748B',
  },
  submitBtn: {
    flex: 2,
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0060A9',
  },
  submitBtnDisabled: {
    opacity: 0.6,
  },
  submitBtnText: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
