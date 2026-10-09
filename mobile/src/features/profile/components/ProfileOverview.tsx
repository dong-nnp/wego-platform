import { useResponsiveStyles, useThemeColor } from '@/lib/theme-provider';
import { Ionicons } from '@expo/vector-icons';
import { router } from '@/lib/navigation';
import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import {
  ActivityIndicator,
  Image,
  ImageBackground,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { WegoLogo } from '@/components/WegoLogo';
import { UserAvatar } from '@/components/UserAvatar';
import { BorderRadius, Colors, FontSize, Shadow, Spacing } from '@/lib/theme';
import { useAuth } from '@/lib/auth-store';
import { usersApi } from '../api/users.api';
import { ProfileOverviewSkeleton } from '@/components/ui/SkeletonPlaceholder';
import type {
  RecentActivityItem,
  TopDestinationResponse,
  UserProfile,
} from '@/lib/types/api.types';
import { favoriteDestination, primaryPlan, profile, profileActions } from '../data';

const DEFAULT_ACTIVITY_IMG = require('@/assets/profile/cloud-cafe.jpg');

function formatRelativeTime(dateString: string): string {
  const now = Date.now();
  const past = new Date(dateString).getTime();
  const diffSec = Math.floor((now - past) / 1000);

  if (diffSec < 60) return 'Vừa xong';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} giờ trước`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays} ngày trước`;
  const diffWeeks = Math.floor(diffDays / 7);
  if (diffWeeks < 4) return `${diffWeeks} tuần trước`;

  return new Date(dateString).toLocaleDateString('vi-VN');
}

export function ProfileOverview() {
  const styles = useResponsiveStyles(baseStyles, compactStyles);
  const themeColor = useThemeColor();

  const { user, updateUser } = useAuth();
  const [profileData, setProfileData] = useState<UserProfile | null>(null);
  const [activities, setActivities] = useState<RecentActivityItem[]>([]);
  const [topDestination, setTopDestination] = useState<TopDestinationResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchProfile = useCallback(async () => {
    try {
      const [data, actsRes, topDest] = await Promise.all([
        usersApi.getMyProfile().catch(() => null),
        usersApi.getMyActivities(5).catch(() => ({ data: [] })),
        usersApi.getTopDestination().catch(() => null),
      ]);
      if (data) {
        setProfileData(data);
        if (data.avatarUrl !== undefined || data.fullName) {
          updateUser({ fullName: data.fullName, avatarUrl: data.avatarUrl });
        }
      }
      if (actsRes?.data) setActivities(actsRes.data);
      if (topDest) setTopDestination(topDest);
    } catch {
      // Keep cached or fallback
    }
  }, [updateUser]);

  useFocusEffect(
    useCallback(() => {
      void fetchProfile().finally(() => setLoading(false));
    }, [fetchProfile]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchProfile();
    setRefreshing(false);
  }, [fetchProfile]);

  const openRecentActivity = (item: RecentActivityItem) => {
    if (item.type === 'REVIEW') {
      router.push({
        pathname: '/place-detail',
        params: { id: item.referenceId },
      } as never);
    } else {
      router.push({
        pathname: '/trip-plan-detail',
        params: {
          id: item.referenceId,
          tripName: item.title,
        },
      } as never);
    }
  };

  const displayName = profileData?.fullName || user?.fullName || 'Người dùng';
  const displayEmail = profileData?.email || user?.email || '';
  const avatarUri = user?.avatarUrl ?? null;

  const currentStats = [
    { value: `${profileData?.stats?.tripsCount ?? 0}`, label: 'Chuyến đi' },
    { value: `${profileData?.stats?.reviewsCount ?? 0}`, label: 'Đánh giá' },
    { value: `${profileData?.stats?.favoritesCount ?? 0}`, label: 'Đã lưu' },
  ];

  const userInterests = profileData?.interests || [];

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <WegoLogo variant="blue" size="md" />
        <View style={styles.headerActions}>
          <Pressable
            accessibilityLabel="Tin nhắn"
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => router.push('/chat' as never)}
            style={styles.headerButton}
          >
            <Ionicons name="chatbox-outline" size={19} color={themeColor(Colors.textPrimary)} />
          </Pressable>
          <Pressable
            accessibilityLabel="Cài đặt"
            accessibilityRole="button"
            onPress={() => router.push('/(main)/profile/settings' as never)}
            style={styles.headerButton}
          >
            <Ionicons name="settings-outline" size={19} color={themeColor(Colors.textPrimary)} />
          </Pressable>
          <Pressable
            accessibilityLabel="Thông báo"
            accessibilityRole="button"
            onPress={() => router.push('/(main)/notifications' as never)}
            style={styles.headerButton}
          >
            <Ionicons
              name="notifications-outline"
              size={19}
              color={themeColor(Colors.textPrimary)}
            />
          </Pressable>
        </View>
      </View>

      <ScrollView
        style={styles.scrollView}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {loading && !profileData ? (
          <ProfileOverviewSkeleton />
        ) : (
          <>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/(main)/profile/edit' as never)}
              style={styles.profileHeader}
            >
              <View style={styles.avatarWrap}>
                <UserAvatar url={avatarUri} name={displayName} size={96} style={styles.avatar} />
                <Image source={profile.verifiedBadge} style={styles.badge} resizeMode="contain" />
              </View>
              <Text style={styles.name}>{displayName}</Text>
              <Text style={styles.bio}>{displayEmail}</Text>
            </Pressable>

            <View style={styles.statsCard}>
              {currentStats.map((item, index) => (
                <View key={item.label} style={[styles.stat, index > 0 && styles.statBorder]}>
                  <Text style={styles.statValue}>{item.value}</Text>
                  <Text style={styles.statLabel}>{item.label}</Text>
                </View>
              ))}
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/pricing' as never)}
              style={styles.planCard}
            >
              <View style={styles.planCopy}>
                <Image source={primaryPlan.icon} style={styles.planIcon} resizeMode="contain" />
                <Text style={styles.planTitle}>{primaryPlan.title}</Text>
                <Text style={styles.planSubtitle}>
                  {profileData?.remainingTrips !== undefined
                    ? `Còn ${profileData.remainingTrips} lượt tạo lịch trình AI`
                    : primaryPlan.subtitle}
                </Text>
              </View>
              <View style={styles.planCta}>
                <Text style={styles.planCtaText}>Mua thêm gói</Text>
              </View>
            </Pressable>

            <View style={styles.actionRow}>
              {profileActions.map((item) => {
                const countSubtitle =
                  item.id === 'reviews'
                    ? `${profileData?.stats?.reviewsCount ?? 0} bài viết`
                    : `${profileData?.stats?.favoritesCount ?? 0} địa điểm`;

                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    onPress={() =>
                      router.push(
                        item.id === 'saved'
                          ? ('/(main)/profile/saved' as never)
                          : ('/reviews-list' as never),
                      )
                    }
                    style={styles.actionCard}
                  >
                    <View
                      style={[
                        styles.actionIconWrap,
                        { backgroundColor: themeColor(item.iconBackground, 'background') },
                      ]}
                    >
                      <Image source={item.icon} style={styles.actionIcon} resizeMode="contain" />
                    </View>
                    <Text style={styles.actionTitle}>{item.title}</Text>
                    <Text style={styles.actionSubtitle}>{countSubtitle}</Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Sở thích du lịch */}
            <View style={styles.section}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitle}>Sở thích du lịch</Text>
                <Pressable
                  onPress={() => router.push('/(main)/profile/edit' as never)}
                  style={styles.sectionEditBtn}
                >
                  <Ionicons name="pencil-outline" size={14} color={themeColor(Colors.blue600)} />
                  <Text style={styles.sectionEditText}>Chỉnh sửa</Text>
                </Pressable>
              </View>
              {userInterests.length > 0 ? (
                <View style={styles.interestsWrap}>
                  {userInterests.map((interest) => (
                    <View key={interest} style={styles.interestChip}>
                      <Text style={styles.interestChipText}>{interest}</Text>
                    </View>
                  ))}
                </View>
              ) : (
                <Pressable
                  onPress={() => router.push('/(main)/profile/edit' as never)}
                  style={styles.emptyInterestsBox}
                >
                  <Ionicons
                    name="add-circle-outline"
                    size={20}
                    color={themeColor(Colors.blue600)}
                  />
                  <Text style={styles.emptyInterestsText}>
                    Chọn sở thích để nhận gợi ý hành trình phù hợp
                  </Text>
                </Pressable>
              )}
            </View>

            {/* Điểm đến yêu thích (Chuyến đã hoàn thành) */}
            {topDestination?.destination && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Điểm đến yêu thích</Text>
                <Text style={styles.sectionSubtitle}>
                  {topDestination.label ||
                    'Điểm đến xuất hiện nhiều nhất trong các chuyến đã hoàn thành'}
                </Text>
                <ImageBackground
                  source={
                    topDestination.coverPhoto
                      ? { uri: topDestination.coverPhoto }
                      : favoriteDestination.image
                  }
                  style={styles.destBanner}
                  imageStyle={styles.destBannerImage}
                >
                  <View style={styles.destOverlay} />
                  <View style={styles.destContent}>
                    <View style={styles.destBadge}>
                      <Ionicons name="location-sharp" size={14} color={themeColor(Colors.white)} />
                      <Text style={styles.destBadgeText}>
                        {topDestination.completedTripsCount} chuyến hoàn thành
                      </Text>
                    </View>
                    <Text style={styles.destTitle}>{topDestination.destination}</Text>
                  </View>
                </ImageBackground>
              </View>
            )}

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Hoạt động gần đây</Text>
              {activities.length === 0 ? (
                <View style={styles.emptyActivityWrap}>
                  <Ionicons name="time-outline" size={24} color={themeColor(Colors.textMuted)} />
                  <Text style={styles.emptyActivityTitle}>Chưa có hoạt động gần đây</Text>
                  <Text style={styles.emptyActivitySubtitle}>
                    Các bài đánh giá và chuyến đi bạn tạo sẽ xuất hiện tại đây.
                  </Text>
                </View>
              ) : (
                activities.map((item) => (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    onPress={() => openRecentActivity(item)}
                    style={styles.activityCard}
                  >
                    <Image
                      source={item.imageUrl ? { uri: item.imageUrl } : DEFAULT_ACTIVITY_IMG}
                      style={styles.activityImage}
                    />
                    <View style={styles.activityCopy}>
                      <Text style={styles.activityTitle}>{item.title}</Text>
                      <Text style={styles.activitySubtitle}>
                        {item.subtitle} • {formatRelativeTime(item.createdAt)}
                      </Text>
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      size={18}
                      color={themeColor(Colors.textMuted)}
                    />
                  </Pressable>
                ))
              )}
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const baseStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
    width: '100%',
    height: '100%',
  },
  scrollView: {
    flex: 1,
    width: '100%',
  },
  header: {
    minHeight: 64,
    paddingHorizontal: Spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.white,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.separator,
  },
  headerActions: { flexDirection: 'row', gap: Spacing.sm },
  headerButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.inputBg,
    borderWidth: 1,
    borderColor: Colors.separator,
  },
  content: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.xxl + 40 },
  profileHeader: { alignItems: 'center', paddingTop: Spacing.lg },
  avatarWrap: { width: 104, height: 104 },
  avatar: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 4,
    borderColor: Colors.white,
    ...Shadow.card,
  },
  fallbackAvatar: {
    backgroundColor: Colors.blue500,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallbackInitial: {
    color: '#FFFFFF',
    fontSize: 36,
    fontWeight: '700',
  },
  badge: { position: 'absolute', width: 28, height: 28, right: 2, bottom: 7 },
  name: {
    marginTop: Spacing.sm,
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  bio: {
    marginTop: 4,
    fontSize: FontSize.sm,
    lineHeight: 19,
    textAlign: 'center',
    color: Colors.textMuted,
  },
  statsCard: {
    marginTop: Spacing.lg,
    paddingVertical: Spacing.md,
    flexDirection: 'row',
    borderRadius: BorderRadius.lg,
    backgroundColor: '#EAF2FF',
  },
  stat: { flex: 1, alignItems: 'center' },
  statBorder: { borderLeftWidth: 1, borderLeftColor: '#C8D8EE' },
  statValue: { fontSize: FontSize.md, fontWeight: '800', color: Colors.blue600 },
  statLabel: { marginTop: 2, fontSize: FontSize.xs, color: Colors.textMuted },
  planCard: {
    marginTop: Spacing.lg,
    minHeight: 88,
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.white,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    ...Shadow.card,
  },
  planCopy: { flex: 1, paddingRight: Spacing.md },
  planIcon: { width: 24, height: 24, marginBottom: 6 },
  planTitle: { fontSize: FontSize.base, fontWeight: '700', color: Colors.textPrimary },
  planSubtitle: { marginTop: 2, fontSize: FontSize.xs, color: Colors.textMuted },
  planCta: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.blue50,
  },
  planCtaText: { fontSize: FontSize.xs, fontWeight: '700', color: Colors.blue600 },
  actionRow: { marginTop: Spacing.lg, flexDirection: 'row', gap: Spacing.md },
  actionCard: {
    flex: 1,
    minHeight: 110,
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.white,
    ...Shadow.card,
  },
  actionIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionIcon: { width: 18, height: 18 },
  actionTitle: {
    marginTop: Spacing.sm,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  actionSubtitle: { marginTop: 2, fontSize: FontSize.xs, color: Colors.textMuted },
  section: { marginTop: Spacing.xl },
  sectionTitle: {
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: Spacing.md,
  },
  activityCard: {
    minHeight: 74,
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.white,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.sm,
    ...Shadow.card,
  },
  activityImage: { width: 44, height: 44, borderRadius: 12 },
  activityCopy: { flex: 1, marginHorizontal: Spacing.md },
  activityTitle: { fontSize: FontSize.sm, fontWeight: '700', color: Colors.textPrimary },
  activitySubtitle: { marginTop: 2, fontSize: FontSize.xs, color: Colors.textMuted },
  emptyActivityWrap: {
    padding: Spacing.xl,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.white,
    alignItems: 'center',
    gap: Spacing.xs,
    ...Shadow.card,
  },
  emptyActivityTitle: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: Spacing.xs,
  },
  emptyActivitySubtitle: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 16,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
  },
  sectionEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
    paddingHorizontal: 6,
  },
  sectionEditText: {
    fontSize: FontSize.xs,
    color: Colors.blue600,
    fontWeight: '600',
  },
  sectionSubtitle: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    marginTop: -Spacing.xs,
    marginBottom: Spacing.sm,
  },
  interestsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  interestChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.blue50,
    borderWidth: 1,
    borderColor: '#D4E5FF',
  },
  interestChipText: {
    fontSize: FontSize.xs,
    color: Colors.blue700,
    fontWeight: '600',
  },
  emptyInterestsBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#C8D8EE',
  },
  emptyInterestsText: {
    flex: 1,
    fontSize: FontSize.xs,
    color: Colors.textMuted,
  },
  destBanner: {
    minHeight: 120,
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    ...Shadow.card,
  },
  destBannerImage: {
    borderRadius: BorderRadius.lg,
  },
  destOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  destContent: {
    padding: Spacing.md,
    gap: 4,
  },
  destBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(0, 114, 206, 0.85)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: BorderRadius.full,
  },
  destBadgeText: {
    fontSize: 10,
    color: Colors.white,
    fontWeight: '700',
  },
  destTitle: {
    fontSize: FontSize.base,
    fontWeight: '800',
    color: Colors.white,
  },
});

const compactStyles = StyleSheet.create({
  content: { paddingHorizontal: 16 },
  actionRow: { flexDirection: 'column', gap: 8 },
  actionCard: { minHeight: 80 },
  header: { paddingHorizontal: 16 },
});
