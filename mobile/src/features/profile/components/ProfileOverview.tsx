import { Ionicons } from '@expo/vector-icons';
import { router } from '@/lib/navigation';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { WegoLogo } from '@/components/WegoLogo';
import { BorderRadius, Colors, FontSize, Shadow, Spacing } from '@/lib/theme';
import { primaryPlan, profile, profileActions, recentActivities, stats } from '../data';

export function ProfileOverview() {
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

  return (
    <>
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

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/(main)/profile/edit' as never)}
          style={styles.profileHeader}
        >
          <View style={styles.avatarWrap}>
            <Image source={profile.avatar} style={styles.avatar} />
            <Image source={profile.verifiedBadge} style={styles.badge} resizeMode="contain" />
          </View>
          <Text style={styles.name}>{profile.name}</Text>
          <Text style={styles.bio}>{profile.bio}</Text>
        </Pressable>

        <View style={styles.statsCard}>
          {stats.map((item, index) => (
            <View key={item.label} style={[styles.stat, index > 0 && styles.statBorder]}>
              <Text style={styles.statValue}>{item.value}</Text>
              <Text style={styles.statLabel}>{item.label}</Text>
            </View>
          ))}
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/(main)/trip' as never)}
          style={styles.planCard}
        >
          <View style={styles.planCopy}>
            <Image source={primaryPlan.icon} style={styles.planIcon} resizeMode="contain" />
            <Text style={styles.planTitle}>{primaryPlan.title}</Text>
            <Text style={styles.planSubtitle}>{primaryPlan.subtitle}</Text>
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
    </>
  );
}

const styles = StyleSheet.create({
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
  content: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.xxl },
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
    minHeight: 174,
    marginTop: Spacing.lg,
    padding: Spacing.md,
    justifyContent: 'space-between',
    borderRadius: BorderRadius.lg,
    backgroundColor: '#D3E4FE',
    ...Shadow.card,
  },
  planCopy: { gap: 4 },
  planIcon: { width: 36, height: 36, marginBottom: Spacing.sm },
  planTitle: { fontSize: FontSize.md, fontWeight: '700', color: Colors.textPrimary },
  planSubtitle: { fontSize: FontSize.sm, color: Colors.textMuted },
  planCta: { alignSelf: 'flex-start', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, backgroundColor: Colors.blue600 },
  planCtaText: { fontSize: FontSize.xs, fontWeight: '700', color: Colors.white },
  actionRow: { marginTop: Spacing.md, flexDirection: 'row', gap: Spacing.md },
  actionCard: {
    flex: 1,
    minHeight: 132,
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.separator,
    ...Shadow.card,
  },
  actionIconWrap: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginBottom: Spacing.md },
  actionIcon: { width: 20, height: 20 },
  actionTitle: { fontSize: FontSize.base, fontWeight: '700', color: Colors.textPrimary },
  actionSubtitle: { marginTop: 3, fontSize: FontSize.xs, color: Colors.textMuted },
  section: { marginTop: Spacing.lg, gap: Spacing.sm },
  sectionTitle: { marginBottom: 4, fontSize: FontSize.md, fontWeight: '700', color: Colors.textPrimary },
  activityCard: {
    minHeight: 74,
    padding: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.separator,
  },
  activityImage: { width: 56, height: 56, borderRadius: BorderRadius.sm },
  activityCopy: { flex: 1, marginHorizontal: Spacing.md },
  activityTitle: { fontSize: FontSize.base, fontWeight: '700', color: Colors.textPrimary },
  activitySubtitle: { marginTop: 4, fontSize: FontSize.xs, lineHeight: 16, color: Colors.textMuted },
});
