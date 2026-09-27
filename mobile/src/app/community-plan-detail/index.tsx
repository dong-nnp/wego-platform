import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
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
import BottomNavBar from '@/components/BottomNavBar';
import { Colors, FontSize, Spacing } from '@/lib/theme';
import { communityApi } from '@/features/community/api/community.api';
import type { CommentItem, CommunityPostDetail } from '@/lib/types/api.types';
import { getFriendlyErrorMessage } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-store';

export default function CommunityPlanDetailScreen() {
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
  const [newComment, setNewComment] = useState('');
  const [loading, setLoading] = useState(Boolean(postId));
  const [submittingComment, setSubmittingComment] = useState(false);
  const [isLiked, setIsLiked] = useState(false);
  const [likesCountNum, setLikesCountNum] = useState(0);
  const [isSaved, setIsSaved] = useState(false);

  const fetchPostData = useCallback(async () => {
    if (!postId) return;
    try {
      const [detail, commentsRes] = await Promise.all([
        communityApi.getPost(postId),
        communityApi.listComments(postId),
      ]);
      setPostDetail(detail);
      setIsLiked(detail.isLiked);
      setLikesCountNum(detail.likeCount);
      setComments(commentsRes.data || []);
    } catch (err) {
      Alert.alert('Lỗi', getFriendlyErrorMessage(err));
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
    params.image ||
    'https://images.unsplash.com/photo-1511497584788-87676104235f?w=900&auto=format&fit=crop';
  const authorAvatar =
    postDetail?.user?.avatarUrl ||
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop';

  const handleToggleLike = async () => {
    if (!postId) return;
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
      Alert.alert('Yêu cầu đăng nhập', 'Vui lòng đăng nhập tài khoản để có thể để lại bình luận.', [
        { text: 'Hủy', style: 'cancel' },
        { text: 'Đăng nhập', onPress: () => router.push('/(auth)/login' as never) },
      ]);
      return;
    }

    const trimmed = newComment.trim();
    if (!trimmed) return;

    setSubmittingComment(true);
    try {
      const created = await communityApi.createComment(postId, { content: trimmed });
      setComments((prev) => [created, ...prev]);
      setNewComment('');
    } catch (err) {
      Alert.alert('Lỗi gửi bình luận', getFriendlyErrorMessage(err));
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleSavePlan = () => {
    setIsSaved((prev) => {
      const next = !prev;
      Alert.alert(
        next ? 'Đã lưu bài viết' : 'Đã bỏ lưu',
        next
          ? `Bài viết "${tourTitle}" đã được lưu vào bộ sưu tập của bạn!`
          : `Đã bỏ lưu bài viết "${tourTitle}".`
      );
      return next;
    });
  };

  const handleShare = async () => {
    try {
      await Share.share({
        message: `Khám phá bài viết "${tourTitle}" của ${authorName} trên WEGO!`,
        title: tourTitle,
      });
    } catch {
      Alert.alert('Chia sẻ', 'Không thể chia sẻ bài viết này lúc này.');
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
          <Ionicons name="arrow-back" size={24} color="#0058A8" />
        </Pressable>

        <Text style={styles.headerBrandTitle}>WEGO</Text>

        <Pressable
          style={styles.headerBtn}
          onPress={() => {
            Alert.alert('Tùy chọn bài viết', tourTitle, [
              { text: isSaved ? 'Bỏ lưu bài viết' : 'Lưu bài viết', onPress: handleSavePlan },
              { text: 'Chia sẻ bài viết', onPress: handleShare },
              { text: 'Đóng', style: 'cancel' },
            ]);
          }}
          hitSlop={10}
        >
          <Ionicons name="ellipsis-vertical" size={22} color="#0058A8" />
        </Pressable>
      </View>

      {/* Main Scroll Content */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
          {loading ? (
            <View style={{ paddingVertical: Spacing.xxl * 2, alignItems: 'center' }}>
              <ActivityIndicator size="large" color={Colors.blue600} />
              <Text style={{ marginTop: Spacing.md, color: Colors.textMuted }}>Đang tải bài viết...</Text>
            </View>
          ) : (
            <>
              {/* 2. Hero Banner */}
              <View style={styles.heroBanner}>
                <Image source={{ uri: heroImage }} style={styles.heroImage} resizeMode="cover" />
                <LinearGradient
                  colors={['transparent', 'rgba(15, 23, 42, 0.85)']}
                  style={styles.heroGradient}
                />

                <View style={styles.heroInfoOverlay}>
                  <Text style={styles.heroTitle}>{tourTitle}</Text>
                  <View style={styles.creatorRow}>
                    <Image source={{ uri: authorAvatar }} style={styles.creatorAvatar} />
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
                      color={isLiked ? '#EF4444' : '#1E293B'}
                    />
                    <Text style={styles.statText}>{likesCountNum} Yêu thích</Text>
                  </Pressable>

                  <View style={styles.statDivider} />

                  {/* Comments Col */}
                  <View style={styles.statCol}>
                    <Ionicons name="chatbubble-outline" size={20} color="#0066CC" />
                    <Text style={styles.statText}>{comments.length} Bình luận</Text>
                  </View>

                  <View style={styles.statDivider} />

                  {/* Share Col */}
                  <Pressable style={styles.statCol} onPress={handleShare}>
                    <Ionicons name="share-social-outline" size={20} color="#0066CC" />
                    <Text style={styles.statText}>Chia sẻ</Text>
                  </Pressable>
                </View>
              </View>

              {/* 4. Post Content / Description */}
              <View style={styles.contentSection}>
                <Text style={styles.contentHeading}>Nội dung chia sẻ</Text>
                <Text style={styles.contentText}>
                  {postDetail?.content || 'Chưa có nội dung chi tiết cho bài viết này.'}
                </Text>
              </View>

              {/* 5. Linked Trip Days (if post is linked to a trip) */}
              {postDetail?.trip && (
                <View style={styles.tripSection}>
                  <View style={styles.tripHeaderRow}>
                    <Ionicons name="map-outline" size={20} color="#0066CC" />
                    <Text style={styles.tripHeading}>
                      Lịch trình chuyến đi: {postDetail.trip.title}
                    </Text>
                  </View>

                  {Array.isArray(postDetail.trip.days) && postDetail.trip.days.length > 0 ? (
                    postDetail.trip.days.map((dayItem: any, idx: number) => (
                      <View key={idx} style={styles.dayCard}>
                        <View style={styles.dayHeader}>
                          <Text style={styles.dayNumber}>Ngày {dayItem.dayNumber || idx + 1}</Text>
                          {dayItem.title && <Text style={styles.daySubTitle}>{dayItem.title}</Text>}
                        </View>
                        {Array.isArray(dayItem.places) &&
                          dayItem.places.map((place: any, pIdx: number) => (
                            <View key={pIdx} style={styles.placeRow}>
                              <Ionicons name="location-sharp" size={16} color={Colors.blue500} />
                              <Text style={styles.placeText}>{place.name || place.title || 'Điểm đến'}</Text>
                            </View>
                          ))}
                      </View>
                    ))
                  ) : (
                    <Text style={styles.emptyTripText}>Chuyến đi này chưa có lịch trình chi tiết.</Text>
                  )}
                </View>
              )}

              {/* 6. Comments Section */}
              <View style={styles.commentsSection}>
                <View style={styles.commentsHeaderRow}>
                  <Ionicons name="chatbubbles-outline" size={20} color="#0066CC" />
                  <Text style={styles.commentsHeading}>Bình luận ({comments.length})</Text>
                </View>

                {/* Comment Input */}
                <View style={styles.commentInputRow}>
                  <TextInput
                    style={styles.commentTextInput}
                    placeholder="Viết bình luận của bạn..."
                    placeholderTextColor="#94A3B8"
                    value={newComment}
                    onChangeText={setNewComment}
                  />
                  <Pressable
                    style={[styles.sendCommentBtn, !newComment.trim() && { opacity: 0.5 }]}
                    disabled={!newComment.trim() || submittingComment}
                    onPress={handleAddComment}
                  >
                    {submittingComment ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Ionicons name="send" size={16} color="#FFFFFF" />
                    )}
                  </Pressable>
                </View>

                {/* Comments List */}
                {comments.length === 0 ? (
                  <Text style={styles.emptyCommentText}>
                    Chưa có bình luận nào. Hãy là người đầu tiên chia sẻ cảm nghĩ!
                  </Text>
                ) : (
                  comments.map((comment) => (
                    <View key={comment.id} style={styles.commentItem}>
                      <Image
                        source={{
                          uri:
                            comment.user?.avatarUrl ||
                            'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop',
                        }}
                        style={styles.commentAvatar}
                      />
                      <View style={styles.commentBody}>
                        <Text style={styles.commentAuthor}>
                          {comment.user?.fullName || 'Người dùng'}
                        </Text>
                        <Text style={styles.commentText}>{comment.content}</Text>
                      </View>
                    </View>
                  ))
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
          style={[styles.saveBtn, isSaved && styles.savedActiveBtn]}
          onPress={handleSavePlan}
        >
          <Ionicons
            name={isSaved ? 'bookmark' : 'bookmark-outline'}
            size={18}
            color="#FFFFFF"
          />
          <Text style={styles.saveBtnText}>
            {isSaved ? 'Đã lưu bài viết' : 'Lưu bài viết này'}
          </Text>
        </Pressable>

        <Pressable style={styles.shareBtn} onPress={handleShare}>
          <Ionicons name="share-social-outline" size={20} color="#0066CC" />
        </Pressable>
      </View>

      {/* 8. Bottom Navigation Bar */}
      <BottomNavBar activeTab="community" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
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
  heroInfoOverlay: { position: 'absolute', bottom: 40, left: Spacing.lg, right: Spacing.lg, gap: 8 },
  heroTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
    textShadowColor: 'rgba(0, 0, 0, 0.4)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  creatorRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  creatorAvatar: { width: 38, height: 38, borderRadius: 19, borderWidth: 1.5, borderColor: '#FFFFFF' },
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
  tripSection: {
    marginHorizontal: Spacing.lg,
    marginTop: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  tripHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tripHeading: { fontSize: 15, fontWeight: '800', color: '#1E293B' },
  dayCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 6,
  },
  dayHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dayNumber: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
    backgroundColor: '#0058A8',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  daySubTitle: { fontSize: 13, fontWeight: '700', color: '#1E293B' },
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 4 },
  placeText: { fontSize: 13, color: '#475569' },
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
  emptyCommentText: { fontSize: 13, color: Colors.textMuted, fontStyle: 'italic', paddingVertical: 4 },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 12,
  },
  saveBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#0058A8',
  },
  savedActiveBtn: { backgroundColor: '#10B981' },
  saveBtnText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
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
