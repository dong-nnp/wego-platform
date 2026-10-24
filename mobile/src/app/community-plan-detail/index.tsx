import { getTripPlaceDetailHref } from '@/lib/place-navigation';
import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from '@/lib/navigation';
import { CommunityCardSkeleton } from '@/components/ui/SkeletonPlaceholder';
import { UserAvatar } from '@/components/UserAvatar';
import { Colors, FontSize, Spacing } from '@/lib/theme';
import { communityApi } from '@/features/community/api/community.api';
import type { CommentItem, CommunityPostDetail } from '@/lib/types/api.types';
import { getFriendlyErrorMessage } from '@/lib/api-client';
import { toast } from '@/components/ui/Toast';
import { ConfirmModal, type ConfirmVariant } from '@/components/ui/ConfirmModal';
import { useAuth } from '@/lib/auth-store';
import { SmartImage } from '@/components/SmartImage';
import { PostMediaViewer } from '@/features/community/components/PostMediaViewer';
import { PostRatingPicker } from '@/features/community/components/PostRatingPicker';

const SAVED_POSTS_STORAGE_KEY = '@saved_community_posts';

export default function CommunityPlanDetailScreen() {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  const params = useLocalSearchParams<{
    id?: string;
    title?: string;
    author?: string;
    image?: string;
  }>();

  const postId = params.id ? Number(params.id) : null;
  const { user } = useAuth();

  const [postDetail, setPostDetail] = useState<CommunityPostDetail | null>(null);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [commentCount, setCommentCount] = useState(0);
  const [commentPage, setCommentPage] = useState(1);
  const [hasMoreComments, setHasMoreComments] = useState(false);
  const [loadingMoreComments, setLoadingMoreComments] = useState(false);
  const [newComment, setNewComment] = useState('');
  const [loading, setLoading] = useState(Boolean(postId));
  const [submittingComment, setSubmittingComment] = useState(false);
  const [isLiked, setIsLiked] = useState(false);
  const [likesCountNum, setLikesCountNum] = useState(0);
  const [isSaved, setIsSaved] = useState(false);
  const [cloning, setCloning] = useState(false);

  // Custom modals
  const [confirmModal, setConfirmModal] = useState<{
    visible: boolean;
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    variant?: ConfirmVariant;
    icon?: keyof typeof Ionicons.glyphMap;
    onConfirm: () => void;
  } | null>(null);
  const [optionsModalVisible, setOptionsModalVisible] = useState(false);
  const [deleteConfirmVisible, setDeleteConfirmVisible] = useState(false);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editRating, setEditRating] = useState<number | null>(null);
  const [savingPost, setSavingPost] = useState(false);
  const savingPostRef = useRef(false);
  const [deletingPost, setDeletingPost] = useState(false);
  const deletingPostRef = useRef(false);
  const isPostOwner = Boolean(user && postDetail?.userId === user.id);

  const handleOpenEditPost = () => {
    if (!isPostOwner || !postDetail || deletingPostRef.current || savingPostRef.current) return;
    setEditTitle(postDetail.title ?? '');
    setEditContent(postDetail.content);
    setEditRating(postDetail.experienceRating ?? null);
    setOptionsModalVisible(false);
    setEditModalVisible(true);
  };

  const handleSavePost = async () => {
    if (!postId || !isPostOwner || savingPostRef.current || deletingPostRef.current) return;
    if (!editContent.trim()) {
      toast.warning('Vui lòng nhập nội dung bài viết.');
      return;
    }
    savingPostRef.current = true;
    setSavingPost(true);
    try {
      const updated = await communityApi.updatePost(postId, {
        title: editTitle.trim(),
        content: editContent.trim(),
        experienceRating: editRating,
      });
      setPostDetail((current) =>
        current
          ? {
              ...current,
              title: updated.title,
              content: updated.content,
              experienceRating: updated.experienceRating,
              updatedAt: updated.updatedAt,
            }
          : current,
      );
      setEditModalVisible(false);
      toast.success('Đã cập nhật bài viết.');
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err), 'Không thể sửa bài viết');
    } finally {
      savingPostRef.current = false;
      setSavingPost(false);
    }
  };

  const handleDeletePost = async () => {
    if (!postId || !isPostOwner || deletingPostRef.current || savingPostRef.current) return;
    deletingPostRef.current = true;
    setDeletingPost(true);
    try {
      await communityApi.deletePost(postId);
      setDeleteConfirmVisible(false);
      setOptionsModalVisible(false);
      toast.success('Đã xóa bài viết.');
      router.back('/(main)/community');
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err), 'Không thể xóa bài viết');
    } finally {
      deletingPostRef.current = false;
      setDeletingPost(false);
    }
  };

  // Check saved state from AsyncStorage
  useEffect(() => {
    if (!postId) return;
    AsyncStorage.getItem(SAVED_POSTS_STORAGE_KEY)
      .then((raw) => {
        if (raw) {
          try {
            const list = JSON.parse(raw);
            if (Array.isArray(list) && list.some((id: any) => String(id) === String(postId))) {
              setIsSaved(true);
            }
          } catch {}
        }
      })
      .catch(() => {});
  }, [postId]);

  const fetchPostData = useCallback(async () => {
    if (!postId) return;
    try {
      const [detail, commentsRes] = await Promise.all([
        communityApi.getPost(postId),
        communityApi.listComments(postId, 1, 20),
      ]);
      setPostDetail(detail);
      setIsLiked(detail.isLiked);
      setLikesCountNum(detail.likeCount);
      const totalComments =
        detail.commentCount ?? commentsRes.total ?? commentsRes.data?.length ?? 0;
      setCommentCount(totalComments);
      setComments(commentsRes.data || []);
      setCommentPage(1);
      setHasMoreComments((commentsRes.data?.length || 0) < totalComments);
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [postId]);

  useEffect(() => {
    if (postId) {
      fetchPostData();
    }
  }, [postId, fetchPostData]);

  const tourTitle = postDetail?.title || params.title || 'Hành trình khám phá';
  const authorName = postDetail?.user?.fullName || params.author || 'Thành viên WEGO';
  const heroImage =
    postDetail?.coverImage ||
    postDetail?.media?.find((m) => m.mediaType === 'IMAGE')?.url ||
    params.image ||
    null;
  const authorAvatar = postDetail?.user?.avatarUrl || null;

  const realPlacePhotos = useMemo(() => {
    const list: string[] = [];
    if (postDetail?.trip?.days) {
      for (const day of postDetail.trip.days) {
        if (Array.isArray(day.places)) {
          for (const pl of day.places) {
            const u =
              pl.placeCache?.photos?.[0]?.photoUrl || (pl.placeCache?.photos?.[0] as any)?.url;
            if (u && !list.includes(u)) {
              list.push(u);
            }
          }
        }
      }
    }
    return list;
  }, [postDetail]);

  const handleToggleLike = async () => {
    if (!postId) return;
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

    const nextLiked = !isLiked;
    setIsLiked(nextLiked);
    setLikesCountNum((prev) => (nextLiked ? prev + 1 : Math.max(0, prev - 1)));

    try {
      if (nextLiked) {
        await communityApi.likePost(postId);
      } else {
        await communityApi.unlikePost(postId);
      }
    } catch {
      fetchPostData();
    }
  };

  const handleAddComment = async () => {
    if (!postId) return;
    if (!user) {
      setConfirmModal({
        visible: true,
        title: 'Yêu cầu đăng nhập',
        message:
          'Vui lòng đăng nhập tài khoản WEGO để có thể bình luận và giao lưu cùng cộng đồng.',
        confirmText: 'Đăng nhập ngay',
        cancelText: 'Để sau',
        variant: 'primary',
        icon: 'chatbubble-ellipses-outline',
        onConfirm: () => {
          setConfirmModal(null);
          router.push('/(auth)/login' as never);
        },
      });
      return;
    }

    const trimmed = newComment.trim();
    if (!trimmed) return;

    setSubmittingComment(true);
    try {
      const created = await communityApi.createComment(postId, { content: trimmed });
      setComments((prev) => [created, ...prev]);
      setCommentCount((prev) => prev + 1);
      setNewComment('');
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err), 'Lỗi gửi bình luận');
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleLoadMoreComments = async () => {
    if (!postId || loadingMoreComments || !hasMoreComments) return;
    setLoadingMoreComments(true);
    try {
      const nextPage = commentPage + 1;
      const res = await communityApi.listComments(postId, nextPage, 20);
      const newItems = res.data || [];
      if (newItems.length > 0) {
        setComments((prev) => [...prev, ...newItems]);
        setCommentPage(nextPage);
        const currentTotal = comments.length + newItems.length;
        setHasMoreComments(currentTotal < (res.total ?? commentCount));
      } else {
        setHasMoreComments(false);
      }
    } catch {
      // Ignored
    } finally {
      setLoadingMoreComments(false);
    }
  };

  const handleSavePlan = async () => {
    if (!postId) return;
    const nextSaved = !isSaved;
    setIsSaved(nextSaved);
    try {
      const raw = await AsyncStorage.getItem(SAVED_POSTS_STORAGE_KEY);
      let list: (number | string)[] = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(list)) list = [];
      if (nextSaved) {
        if (!list.some((id) => String(id) === String(postId))) list.push(postId);
        toast.success(
          `Bài viết "${tourTitle}" đã được lưu vào bộ sưu tập của bạn!`,
          'Đã lưu bài viết',
        );
      } else {
        list = list.filter((id) => String(id) !== String(postId));
        toast.info(`Đã bỏ lưu bài viết "${tourTitle}".`, 'Đã bỏ lưu');
      }
      await AsyncStorage.setItem(SAVED_POSTS_STORAGE_KEY, JSON.stringify(list));
    } catch {}
  };

  const handleCloneTrip = async () => {
    if (!postId) return;
    if (!user) {
      setConfirmModal({
        visible: true,
        title: 'Yêu cầu đăng nhập',
        message: 'Vui lòng đăng nhập để sao chép lịch trình này về tài khoản của bạn.',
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

    try {
      setCloning(true);
      const res = await communityApi.cloneTrip(postId);
      toast.success('Lịch trình đã được sao chép vào danh sách chuyến đi của bạn.');
      router.push({
        pathname: '/trip-plan-detail' as any,
        params: { id: String(res.clonedTripId) },
      });
    } catch (err: any) {
      toast.error(err?.message || 'Không thể sao chép lịch trình này.');
    } finally {
      setCloning(false);
    }
  };

  const handleShare = async () => {
    try {
      await Share.share({
        message: `Khám phá bài viết "${tourTitle}" của ${authorName} trên WEGO!`,
        title: tourTitle,
      });
    } catch {
      toast.warning('Không thể chia sẻ bài viết này lúc này.', 'Chia sẻ');
    }
  };

  const formattedDate = postDetail?.createdAt
    ? new Date(postDetail.createdAt).toLocaleDateString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    : 'Hôm nay';

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      {/* 1. Header */}
      <View style={styles.header}>
        <Pressable style={styles.headerBtn} onPress={() => router.back()} hitSlop={10}>
          <Ionicons name="arrow-back" size={24} color={themeColor('#0058A8')} />
        </Pressable>

        <Text style={styles.headerBrandTitle}>WEGO</Text>

        {isPostOwner ? (
          <Pressable
            accessibilityLabel="Tùy chọn bài viết"
            style={styles.headerBtn}
            onPress={() => setOptionsModalVisible(true)}
            hitSlop={10}
          >
            <Ionicons name="ellipsis-vertical" size={22} color={themeColor('#0058A8')} />
          </Pressable>
        ) : (
          <View style={styles.headerBtn} />
        )}
      </View>

      {/* Main Scroll Content */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {loading ? (
            <View style={{ gap: Spacing.md, paddingVertical: Spacing.sm }}>
              <CommunityCardSkeleton />
              <CommunityCardSkeleton />
            </View>
          ) : !postDetail ? (
            <View
              style={{
                paddingVertical: Spacing.xxl * 2,
                alignItems: 'center',
                paddingHorizontal: Spacing.lg,
              }}
            >
              <Ionicons
                name="document-text-outline"
                size={48}
                color={themeColor(Colors.textMuted)}
              />
              <Text
                style={{
                  marginTop: Spacing.md,
                  fontSize: 16,
                  fontWeight: '700',
                  color: themeColor(Colors.textPrimary),
                }}
              >
                Không tìm thấy bài viết
              </Text>
              <Text
                style={{
                  marginTop: 6,
                  fontSize: 13,
                  color: themeColor(Colors.textMuted),
                  textAlign: 'center',
                }}
              >
                Bài viết này không tồn tại hoặc đã bị gỡ bỏ.
              </Text>
              <Pressable
                style={{
                  marginTop: Spacing.lg,
                  paddingHorizontal: 20,
                  paddingVertical: 10,
                  backgroundColor: themeColor(Colors.blue600, 'background'),
                  borderRadius: 10,
                }}
                onPress={() => router.back()}
              >
                <Text style={{ color: themeColor('#FFFFFF'), fontWeight: '700', fontSize: 14 }}>
                  Quay lại
                </Text>
              </Pressable>
            </View>
          ) : (
            <>
              {/* 2. Hero Banner */}
              <View style={styles.heroBanner}>
                <SmartImage
                  source={heroImage ? { uri: heroImage } : null}
                  candidateUris={realPlacePhotos}
                  isTripCover={true}
                  destination={postDetail?.trip?.title || postDetail?.title || tourTitle}
                  style={styles.heroImage}
                  resizeMode="cover"
                  showIllustrationBadge={true}
                  badgePosition="top-left"
                />
                <LinearGradient
                  colors={['transparent', 'rgba(15, 23, 42, 0.85)']}
                  style={styles.heroGradient}
                />

                <View style={styles.heroInfoOverlay}>
                  <Text style={styles.heroTitle}>{tourTitle}</Text>
                  <View style={styles.creatorRow}>
                    <UserAvatar
                      userId={postDetail?.user?.id ?? null}
                      url={authorAvatar}
                      name={authorName}
                      size={36}
                      style={styles.creatorAvatar}
                    />
                    <View style={styles.creatorInfo}>
                      <Text style={styles.creatorName}>{authorName}</Text>
                      <Text style={styles.creatorDate}>{formattedDate}</Text>
                    </View>
                  </View>
                </View>
              </View>

              {/* 3. Floating Stats Card */}
              <View style={styles.statsCardWrapper}>
                <View style={styles.statsCard}>
                  {/* Likes Col (Clickable) */}
                  <Pressable style={styles.statCol} onPress={handleToggleLike}>
                    <Ionicons
                      name={isLiked ? 'heart' : 'heart-outline'}
                      size={22}
                      color={themeColor(isLiked ? '#EF4444' : '#1E293B')}
                    />
                    <Text style={styles.statText}>{likesCountNum} Yêu thích</Text>
                  </Pressable>

                  <View style={styles.statDivider} />

                  {/* Comments Col */}
                  <View style={styles.statCol}>
                    <Ionicons name="chatbubble-outline" size={20} color={themeColor('#0066CC')} />
                    <Text style={styles.statText}>{commentCount} Bình luận</Text>
                  </View>

                  <View style={styles.statDivider} />

                  {/* Share Col */}
                  <Pressable style={styles.statCol} onPress={handleShare}>
                    <Ionicons name="share-social-outline" size={20} color={themeColor('#0066CC')} />
                    <Text style={styles.statText}>Chia sẻ</Text>
                  </Pressable>
                </View>
              </View>

              {/* 4. Post Content / Description & Media */}
              <View style={styles.contentSection}>
                <Text style={styles.contentHeading}>Nội dung chia sẻ</Text>
                <Text style={styles.contentText}>
                  {postDetail?.content || 'Chưa có nội dung chi tiết cho bài viết này.'}
                </Text>

                {/* Album ảnh & Video hoặc Đánh giá trải nghiệm */}
                {((postDetail?.media && postDetail.media.length > 0) ||
                  (postDetail?.experienceRating != null && postDetail.experienceRating > 0)) && (
                  <View style={styles.mediaSection}>
                    {postDetail?.media && postDetail.media.length > 0 && (
                      <Text style={styles.mediaHeading}>Hình ảnh & Video trải nghiệm</Text>
                    )}
                    <PostMediaViewer
                      media={postDetail?.media}
                      experienceRating={postDetail?.experienceRating}
                    />
                  </View>
                )}
              </View>

              {/* 5. Linked Trip Days (Lịch trình chi tiết của chuyến đi) */}
              {postDetail?.trip && (
                <View style={styles.tripSection}>
                  <View style={styles.tripHeaderRow}>
                    <View style={styles.tripHeaderIcon}>
                      <Ionicons name="map" size={16} color={themeColor('#0058A8')} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.tripHeading}>Lịch trình: {postDetail.trip.title}</Text>
                      <Text style={styles.tripSubHeading}>
                        {postDetail.trip.days?.length || 0} ngày khám phá • Lịch trình thực tế
                      </Text>
                    </View>
                  </View>

                  {Array.isArray(postDetail.trip.days) && postDetail.trip.days.length > 0 ? (
                    postDetail.trip.days.map((dayItem: any, idx: number) => (
                      <View key={idx} style={styles.dayCard}>
                        <View style={styles.dayHeader}>
                          <View style={styles.dayNumber}>
                            <Text style={styles.dayNumberText}>
                              Ngày {dayItem.dayNumber || idx + 1}
                            </Text>
                          </View>
                          <Text style={styles.daySubTitle} numberOfLines={1}>
                            {dayItem.title || `Khám phá ngày ${dayItem.dayNumber || idx + 1}`}
                          </Text>
                        </View>

                        <View style={styles.placesList}>
                          {Array.isArray(dayItem.places) && dayItem.places.length > 0 ? (
                            dayItem.places.map((place: any, pIdx: number) => {
                              const pName =
                                place.placeCache?.name ||
                                place.aiPlaceName ||
                                place.name ||
                                place.title ||
                                'Điểm đến tham quan';
                              const pAddress =
                                place.placeCache?.formattedAddress ||
                                place.aiDescription ||
                                place.note ||
                                '';
                              const pPhoto =
                                place.placeCache?.photos?.[0]?.photoUrl ||
                                (place.placeCache?.photos?.[0] as any)?.url ||
                                null;
                              const timeStr = place.arrivalTime
                                ? new Date(place.arrivalTime).toLocaleTimeString('vi-VN', {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })
                                : null;

                              return (
                                <Pressable
                                  key={pIdx}
                                  style={({ pressed }) => [
                                    styles.placeItemRow,
                                    pressed && {
                                      opacity: 0.88,
                                      backgroundColor: themeColor('#F8FAFC', 'background'),
                                    },
                                  ]}
                                  onPress={() => {
                                    const href = getTripPlaceDetailHref(place);
                                    if (href) router.push(href);
                                  }}
                                >
                                  <SmartImage
                                    source={pPhoto ? { uri: pPhoto } : null}
                                    categoryInfo={{
                                      name: pName,
                                      primaryType: place.placeCache?.primaryType,
                                    }}
                                    style={styles.placeThumb}
                                    resizeMode="cover"
                                    badgeSize="small"
                                  />
                                  <View style={styles.placeInfoCol}>
                                    <View style={styles.placeTitleRow}>
                                      <Text style={styles.placeNameText} numberOfLines={1}>
                                        {pName}
                                      </Text>
                                      {timeStr ? (
                                        <Text style={styles.placeTimeText}>{timeStr}</Text>
                                      ) : null}
                                    </View>
                                    {pAddress ? (
                                      <Text style={styles.placeAddressText} numberOfLines={1}>
                                        📍 {pAddress}
                                      </Text>
                                    ) : null}
                                    {place.duration ? (
                                      <Text style={styles.placeDurationText}>
                                        ⏱ {place.duration} phút
                                      </Text>
                                    ) : null}
                                  </View>
                                </Pressable>
                              );
                            })
                          ) : (
                            <Text style={styles.emptyDayPlacesText}>
                              Chưa có địa điểm cho ngày này.
                            </Text>
                          )}
                        </View>
                      </View>
                    ))
                  ) : (
                    <Text style={styles.emptyTripText}>
                      Chuyến đi này chưa có lịch trình chi tiết.
                    </Text>
                  )}
                </View>
              )}

              {/* 6. Comments Section */}
              <View style={styles.commentsSection}>
                <View style={styles.commentsHeaderRow}>
                  <Ionicons name="chatbubbles-outline" size={20} color={themeColor('#0066CC')} />
                  <Text style={styles.commentsHeading}>Bình luận ({commentCount})</Text>
                </View>

                {/* Comment Input */}
                <View style={styles.commentInputRow}>
                  <TextInput
                    style={styles.commentTextInput}
                    placeholder="Viết bình luận của bạn..."
                    placeholderTextColor={themeColor(Colors.textMuted)}
                    value={newComment}
                    onChangeText={setNewComment}
                  />
                  <Pressable
                    style={[styles.sendCommentBtn, !newComment.trim() && { opacity: 0.5 }]}
                    disabled={!newComment.trim() || submittingComment}
                    onPress={handleAddComment}
                  >
                    {submittingComment ? (
                      <ActivityIndicator size="small" color={themeColor('#FFFFFF')} />
                    ) : (
                      <Ionicons name="send" size={16} color={themeColor('#FFFFFF')} />
                    )}
                  </Pressable>
                </View>

                {/* Comments List */}
                {comments.length === 0 ? (
                  <Text style={styles.emptyCommentText}>
                    Chưa có bình luận nào. Hãy là người đầu tiên chia sẻ cảm nghĩ!
                  </Text>
                ) : (
                  <>
                    {comments.map((comment) => (
                      <View key={comment.id} style={styles.commentItem}>
                        <UserAvatar
                          userId={comment.user?.id ?? null}
                          url={comment.user?.avatarUrl ?? null}
                          name={comment.user?.fullName}
                          size={32}
                          style={styles.commentAvatar}
                        />
                        <View style={styles.commentBody}>
                          <Text style={styles.commentAuthor}>
                            {comment.user?.fullName || 'Người dùng'}
                          </Text>
                          <Text style={styles.commentText}>{comment.content}</Text>
                        </View>
                      </View>
                    ))}
                    {hasMoreComments && (
                      <Pressable
                        style={styles.loadMoreCommentsBtn}
                        onPress={handleLoadMoreComments}
                        disabled={loadingMoreComments}
                      >
                        {loadingMoreComments ? (
                          <ActivityIndicator size="small" color={themeColor('#0058A8')} />
                        ) : (
                          <Text style={styles.loadMoreCommentsText}>Xem thêm bình luận</Text>
                        )}
                      </Pressable>
                    )}
                  </>
                )}
              </View>

              <View style={{ height: Spacing.md }} />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* 7. Bottom Action Floating Buttons Bar */}
      <View style={styles.bottomBar}>
        <Pressable
          style={[styles.cloneBtn, cloning && { opacity: 0.7 }]}
          onPress={handleCloneTrip}
          disabled={cloning}
        >
          {cloning ? (
            <ActivityIndicator size="small" color={themeColor('#FFFFFF')} />
          ) : (
            <>
              <Ionicons name="copy-outline" size={17} color={themeColor('#FFFFFF')} />
              <Text style={styles.cloneBtnText}>Sao chép lịch trình này</Text>
            </>
          )}
        </Pressable>

        <Pressable
          style={[styles.saveIconBtn, isSaved && styles.savedActiveIconBtn]}
          onPress={handleSavePlan}
        >
          <Ionicons
            name={isSaved ? 'bookmark' : 'bookmark-outline'}
            size={20}
            color={themeColor(isSaved ? '#10B981' : '#64748B')}
          />
        </Pressable>

        <Pressable style={styles.shareBtn} onPress={handleShare}>
          <Ionicons name="share-social-outline" size={20} color={themeColor('#0058A8')} />
        </Pressable>
      </View>

      {/* Options Modal */}
      <Modal
        visible={optionsModalVisible && isPostOwner}
        transparent
        animationType="fade"
        onRequestClose={() => setOptionsModalVisible(false)}
      >
        <View style={styles.editorOverlay}>
          <View style={styles.editorSheet}>
            <Text style={styles.editorTitle}>Tùy chọn bài viết</Text>
            <Pressable style={styles.optionRow} onPress={handleOpenEditPost}>
              <Ionicons name="create-outline" size={20} color={themeColor('#0058A8')} />
              <Text style={styles.optionLabel}>Chỉnh sửa bài viết</Text>
            </Pressable>
            <Pressable
              style={styles.optionRow}
              onPress={() => {
                setOptionsModalVisible(false);
                setDeleteConfirmVisible(true);
              }}
            >
              <Ionicons name="trash-outline" size={20} color={themeColor('#DC2626')} />
              <Text style={[styles.optionLabel, { color: themeColor('#DC2626') }]}>
                Xóa bài viết
              </Text>
            </Pressable>
            <Pressable style={styles.editorCancelBtn} onPress={() => setOptionsModalVisible(false)}>
              <Text style={styles.optionLabel}>Đóng</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal
        visible={editModalVisible && isPostOwner}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!savingPostRef.current) setEditModalVisible(false);
        }}
      >
        <KeyboardAvoidingView
          style={styles.editorOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.editorSheet}>
            <Text style={styles.editorTitle}>Chỉnh sửa bài viết</Text>
            <ScrollView keyboardShouldPersistTaps="handled" style={{ flexShrink: 1 }}>
              <Text style={styles.editorLabel}>Tiêu đề</Text>
              <TextInput
                accessibilityLabel="Tiêu đề bài viết"
                style={styles.editorInput}
                value={editTitle}
                onChangeText={setEditTitle}
                maxLength={255}
                editable={!savingPost}
                placeholder="Tiêu đề bài viết"
              />
              <Text style={styles.editorLabel}>Nội dung</Text>
              <TextInput
                accessibilityLabel="Nội dung bài viết"
                style={[styles.editorInput, styles.editorContent]}
                value={editContent}
                onChangeText={setEditContent}
                editable={!savingPost}
                multiline
                placeholder="Chia sẻ trải nghiệm của bạn..."
                textAlignVertical="top"
              />
              <View pointerEvents={savingPost ? 'none' : 'auto'}>
                <PostRatingPicker value={editRating} onChange={setEditRating} />
              </View>
            </ScrollView>
            <View style={styles.editorActions}>
              <Pressable
                style={styles.editorCancelBtn}
                disabled={savingPost}
                onPress={() => setEditModalVisible(false)}
              >
                <Text style={styles.optionLabel}>Hủy</Text>
              </Pressable>
              <Pressable
                style={styles.editorSaveBtn}
                disabled={savingPost}
                onPress={() => void handleSavePost()}
              >
                {savingPost ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.editorSaveText}>Lưu thay đổi</Text>
                )}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <ConfirmModal
        visible={deleteConfirmVisible && isPostOwner}
        title="Xóa bài viết?"
        message={`Bạn có chắc muốn xóa bài viết "${tourTitle}" khỏi cộng đồng?`}
        confirmText="Xóa bài viết"
        cancelText="Hủy"
        variant="danger"
        icon="trash-outline"
        loading={deletingPost}
        onConfirm={() => void handleDeletePost()}
        onCancel={() => {
          if (!deletingPostRef.current) setDeleteConfirmVisible(false);
        }}
      />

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
          onConfirm={confirmModal.onConfirm}
          onCancel={() => setConfirmModal(null)}
        />
      )}
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  editorOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  editorSheet: {
    backgroundColor: '#FFFFFF',
    padding: Spacing.lg,
    paddingBottom: Spacing.xl,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '90%',
    gap: Spacing.md,
  },
  editorTitle: { fontSize: FontSize.lg, fontWeight: '700', color: '#0F172A' },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  optionLabel: { fontSize: FontSize.sm, fontWeight: '600', color: '#0F172A' },
  editorLabel: { fontSize: FontSize.sm, color: '#475569', marginBottom: 6 },
  editorInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    padding: 12,
    marginBottom: Spacing.md,
    color: '#0F172A',
    fontSize: FontSize.sm,
  },
  editorContent: { minHeight: 140 },
  editorActions: { flexDirection: 'row', gap: Spacing.md },
  editorCancelBtn: { flexGrow: 1, padding: 12, alignItems: 'center', borderRadius: 12 },
  editorSaveBtn: {
    flex: 1,
    padding: 12,
    alignItems: 'center',
    borderRadius: 12,
    backgroundColor: '#0058A8',
  },
  editorSaveText: { color: '#FFFFFF', fontSize: FontSize.sm, fontWeight: '700' },
  safe: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md - 2,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  headerBrandTitle: { fontSize: 21, fontWeight: '900', color: '#0058A8', letterSpacing: 0.8 },
  scrollContent: { paddingBottom: Spacing.md },
  heroBanner: { height: 260, position: 'relative', backgroundColor: '#0F172A' },
  heroImage: { width: '100%', height: '100%' },
  heroGradient: { ...StyleSheet.absoluteFill },
  heroInfoOverlay: {
    position: 'absolute',
    bottom: 40,
    left: Spacing.lg,
    right: Spacing.lg,
    gap: 8,
  },
  heroTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
    textShadowColor: 'rgba(0, 0, 0, 0.4)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  creatorRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  creatorAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  creatorInfo: { gap: 1 },
  creatorName: {
    fontSize: FontSize.sm + 1,
    fontWeight: '700',
    color: '#FFFFFF',
    textShadowColor: 'rgba(0, 0, 0, 0.4)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  creatorDate: { fontSize: 11, color: 'rgba(255,255,255,0.85)' },
  statsCardWrapper: { paddingHorizontal: Spacing.lg, marginTop: -26 },
  statsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 4,
  },
  statCol: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 },
  statDivider: { width: 1, height: 28, backgroundColor: '#E2E8F0' },
  statText: { fontSize: 12.5, fontWeight: '700', color: '#1E293B' },
  contentSection: {
    marginHorizontal: Spacing.lg,
    marginTop: 20,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  contentHeading: { fontSize: 16, fontWeight: '800', color: '#1E293B' },
  contentText: { fontSize: 14, color: '#334155', lineHeight: 24 },
  mediaSection: {
    marginTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 12,
  },
  mediaHeading: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E293B',
    marginBottom: 8,
  },
  tripSection: {
    marginHorizontal: Spacing.lg,
    marginTop: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: Spacing.md + 2,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  tripHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tripHeaderIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tripHeading: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  tripSubHeading: { fontSize: 12, color: '#64748B', marginTop: 1 },
  dayCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  dayHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dayNumber: {
    backgroundColor: '#0058A8',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  dayNumberText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  daySubTitle: { flex: 1, fontSize: 13, fontWeight: '700', color: '#0F172A' },
  placesList: { gap: 8 },
  placeItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    padding: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  placeThumb: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: '#E2E8F0',
  },
  placeInfoCol: { flex: 1, gap: 2 },
  placeTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  placeNameText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  placeTimeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0058A8',
    marginLeft: 6,
  },
  placeAddressText: { fontSize: 11, color: '#64748B' },
  placeDurationText: { fontSize: 10, color: '#059669', fontWeight: '600' },
  emptyDayPlacesText: { fontSize: 12, color: '#94A3B8', fontStyle: 'italic', paddingLeft: 4 },
  emptyTripText: { fontSize: 13, color: Colors.textMuted, fontStyle: 'italic' },
  commentsSection: {
    marginHorizontal: Spacing.lg,
    marginTop: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  commentsHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  commentsHeading: { fontSize: 15, fontWeight: '800', color: '#1E293B' },
  commentInputRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  commentTextInput: {
    flex: 1,
    minHeight: 42,
    backgroundColor: '#F1F5F9',
    borderRadius: 21,
    paddingHorizontal: Spacing.md,
    fontSize: FontSize.sm,
    color: '#1E293B',
  },
  sendCommentBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.blue500,
    alignItems: 'center',
    justifyContent: 'center',
  },
  commentItem: { flexDirection: 'row', gap: 10, paddingTop: 8 },
  commentAvatar: { width: 32, height: 32, borderRadius: 16 },
  commentBody: { flex: 1, backgroundColor: '#F8FAFC', padding: 10, borderRadius: 12 },
  commentAuthor: { fontSize: 12, fontWeight: '700', color: '#1E293B', marginBottom: 2 },
  commentText: { fontSize: 13, color: '#334155' },
  emptyCommentText: {
    fontSize: 13,
    color: Colors.textMuted,
    fontStyle: 'italic',
    paddingVertical: 4,
  },
  loadMoreCommentsBtn: {
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
  },
  loadMoreCommentsText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0058A8',
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 10,
  },
  cloneBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#0058A8',
    shadowColor: '#0058A8',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  cloneBtnText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  saveIconBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  savedActiveIconBtn: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  shareBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
});
