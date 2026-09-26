import { Ionicons } from '@expo/vector-icons';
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

import { WegoLogo } from '@/components/WegoLogo';
import { BorderRadius, Colors, FontSize, Shadow, Spacing } from '@/lib/theme';
import { useAuth } from '@/lib/auth-store';
import { usersApi } from '../api/users.api';
import type { UserProfile } from '@/lib/types/api.types';
import { primaryPlan, profile, profileActions, recentActivities } from '../data';

export function ProfileOverview() {
  const { user } = useAuth();
  const [profileData, setProfileData] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchProfile = useCallback(async () => {
    try {
      const data = await usersApi.getMyProfile();
      setProfileData(data);
    } catch {
      // Keep cached or fallback
    }
  }, []);

  useEffect(() => {
    fetchProfile().finally(() => setLoading(false));
  }, [fetchProfile]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchProfile();
    setRefreshing(false);
  }, [fetchProfile]);

  const openRecentActivity = (id: string) => {
    if (id === 'cloud-cafe') {
      router.push('/reviews-list' as never);
      return;
    }

    router.push({
      pathname: '/trip-plan-detail' as never,
      params: {
        destination: 'Sapa',
        tripName: 'Sapa Eco Retreat',
        timeRange: 'Tuần trước',
      },
    });
  };

  const displayName = profileData?.fullName || user?.fullName || 'Người dùng';
  const displayEmail = profileData?.email || user?.email || '';
  const avatarSource = profileData?.avatarUrl
    ? { uri: profileData.avatarUrl }
    : user?.avatarUrl
      ? { uri: user.avatarUrl }
      : profile.avatar;

  const currentStats = [
    { value: `${profileData?.stats?.tripsCount ?? 0}`, label: 'Chuyến đi' },
    { value: `${profileData?.stats?.reviewsCount ?? 0}`, label: 'Đánh giá' },
    { value: `${profileData?.stats?.favoritesCount ?? 0}`, label: 'Đã lưu' },
  ];

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <WegoLogo variant="blue" size="md" />
        <View style={styles.headerActions}>
          <Pressable
            accessibilityLabel="Cài đặt"
            accessibilityRole="button"
            onPress={() => router.push('/(main)/profile/settings' as never)}
            style={styles.headerButton}
          >
            <Ionicons name="settings-outline" size={19} color={Colors.textPrimary} />
          </Pressable>
          <Pressable
            accessibilityLabel="Thông báo"
            accessibilityRole="button"
            onPress={() => router.push('/(main)/notifications' as never)}
            style={styles.headerButton}
          >
            <Ionicons name="notifications-outline" size={19} color={Colors.textPrimary} />
          </Pressable>
        </View>
      </View>

      <ScrollView
        style={styles.scrollView}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/(main)/profile/edit' as never)}
          style={styles.profileHeader}
        >
          <View style={styles.avatarWrap}>
            <Image source={avatarSource} style={styles.avatar} />
            <Image source={profile.verifiedBadge} style={styles.badge} resizeMode="contain" />
          </View>
          <Text style={styles.name}>{displayName}</Text>
          <Text style={styles.bio}>{displayEmail}</Text>
        </Pressable>

        {loading && !profileData ? (
          <View style={{ paddingVertical: Spacing.xl }}>
            <ActivityIndicator size="small" color={Colors.blue600} />
          </View>
        ) : (
          <View style={styles.statsCard}>
            {currentStats.map((item, index) => (
              <View key={item.label} style={[styles.stat, index > 0 && styles.statBorder]}>
                <Text style={styles.statValue}>{item.value}</Text>
                <Text style={styles.statLabel}>{item.label}</Text>
              </View>
            ))}
          </View>
        )}

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/(main)/trip' as never)}
          style={styles.planCard}
        >
          <View style={styles.planCopy}>
            <Image source={primaryPlan.icon} style={styles.planIcon} resizeMode="contain" />
            <Text style={styles.planTitle}>{primaryPlan.title}</Text>
            <Text style={styles.planSubtitle}>
              {profileData?.remainingTrips !== undefined
                ? `${profileData.remainingTrips} chuyến đi khả dụng`
                : primaryPlan.subtitle}
            </Text>
          </View>
          <View style={styles.planCta}>
            <Text style={styles.planCtaText}>{primaryPlan.cta}</Text>
          </View>
        </Pressable>

        <View style={styles.actionRow}>
          {profileActions.map((item) => (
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
              <View style={[styles.actionIconWrap, { backgroundColor: item.iconBackground }]}>
                <Image source={item.icon} style={styles.actionIcon} resizeMode="contain" />
              </View>
              <Text style={styles.actionTitle}>{item.title}</Text>
              <Text style={styles.actionSubtitle}>{item.subtitle}</Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Hoạt động gần đây</Text>
          {recentActivities.map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              onPress={() => openRecentActivity(item.id)}
              style={styles.activityCard}
            >
              <Image source={item.image} style={styles.activityImage} />
              <View style={styles.activityCopy}>
                <Text style={styles.activityTitle}>{item.title}</Text>
                <Text style={styles.activitySubtitle}>{item.subtitle}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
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
  badge: { position: 'absolute', width: 28, height: 28, right: 2, bottom: 7 },
  name: { marginTop: Spacing.sm, fontSize: FontSize.lg, fontWeight: '700', color: Colors.textPrimary },
  bio: { marginTop: 4, fontSize: FontSize.sm, lineHeight: 19, textAlign: 'center', color: Colors.textMuted },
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
  actionIconWrap: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  actionIcon: { width: 18, height: 18 },
  actionTitle: { marginTop: Spacing.sm, fontSize: FontSize.base, fontWeight: '700', color: Colors.textPrimary },
  actionSubtitle: { marginTop: 2, fontSize: FontSize.xs, color: Colors.textMuted },
  section: { marginTop: Spacing.xl },
  sectionTitle: { fontSize: FontSize.base, fontWeight: '700', color: Colors.textPrimary, marginBottom: Spacing.md },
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
});
