import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WegoLogo } from '@/components/WegoLogo';
import { BorderRadius, Colors, FontSize, Shadow, Spacing } from '@/lib/theme';
import { clearAuth } from '@/lib/storage';
import { RECENT_ACTIVITIES } from './data';

export default function ProfileScreen() {
  const handleLogout = async () => {
    await clearAuth();
    router.replace('/(auth)/login');
  };

  return (
    <SafeAreaView style={styles.safe}>
      {/* Header */}
      <View style={styles.header}>
        <WegoLogo variant="blue" size="md" />
        <View style={styles.headerRight}>
          <Pressable style={styles.iconBtn}>
            <Ionicons name="settings-outline" size={18} color="#1E293B" />
          </Pressable>
          <Pressable style={styles.iconBtn}>
            <Ionicons name="notifications-outline" size={18} color="#1E293B" />
          </Pressable>
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {/* Profile Card */}
        <View style={styles.profileSection}>
          <View style={styles.avatarContainer}>
            <Image
              source={{ uri: 'https://images.unsplash.com/photo-1543466835-00a7907e9de1?w=200&auto=format&fit=crop' }}
              style={styles.avatar}
            />
            <View style={styles.verifiedBadge}>
              <Ionicons name="checkmark" size={13} color="#FFFFFF" />
            </View>
          </View>
          <Text style={styles.userName}>Tú Anh</Text>
          <Text style={styles.userBio}>
            Khám phá thế giới.{"\n"}Chuyên gia lên kế hoạch các chuyến đi AI.
          </Text>
        </View>

        {/* Stats Row */}
        <View style={styles.statsCard}>
          <View style={styles.statItem}>
            <Text style={styles.statValue}>12</Text>
            <Text style={styles.statLabel}>Chuyến đi</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={styles.statValue}>45</Text>
            <Text style={styles.statLabel}>Đánh giá</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={styles.statValue}>1.2k</Text>
            <Text style={styles.statLabel}>Người theo dõi</Text>
          </View>
        </View>

        {/* My Plan Primary Card */}
        <Pressable style={styles.myPlanCard}>
          <View style={styles.myPlanLeft}>
            <View style={[styles.smallCardIconWrapper, { backgroundColor: '#F1F5F9', marginRight: Spacing.sm }]}>
              <Ionicons name="map-outline" size={20} color="#1E293B" />
            </View>
            <View>
              <Text style={styles.myPlanTitle}>Kế hoạch của tôi</Text>
              <Text style={styles.myPlanSub}>3 chuyến đi sắp tới</Text>
            </View>
          </View>
          <Pressable style={styles.viewAllBtn}>
            <Text style={styles.viewAllText}>Xem tất cả</Text>
          </Pressable>
        </Pressable>

        {/* Two Small Cards */}
        <View style={styles.row}>
          <Pressable style={styles.smallCard}>
            <View style={[styles.smallCardIconWrapper, { backgroundColor: '#F1F5F9' }]}>
              <Ionicons name="chatbubble-ellipses-outline" size={18} color="#1E293B" />
            </View>
            <Text style={styles.smallCardTitle}>Đánh giá</Text>
            <Text style={styles.smallCardSub}>45 bài viết</Text>
          </Pressable>

          <Pressable style={styles.smallCard}>
            <View style={[styles.smallCardIconWrapper, { backgroundColor: '#F1F5F9' }]}>
              <Ionicons name="bookmark-outline" size={18} color="#1E293B" />
            </View>
            <Text style={styles.smallCardTitle}>Đã lưu</Text>
            <Text style={styles.smallCardSub}>128 địa điểm</Text>
          </Pressable>
        </View>

        {/* Recent Activities */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Hoạt động gần đây</Text>
          <View style={styles.activityList}>
            {RECENT_ACTIVITIES.map((act) => (
              <Pressable key={act.id} style={styles.activityItem}>
                <Image source={{ uri: act.image }} style={styles.activityImage} />
                <View style={styles.activityInfo}>
                  <Text style={styles.activityName}>{act.title}</Text>
                  <Text style={styles.activityDesc}>{act.description}</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
              </Pressable>
            ))}
          </View>
        </View>

        {/* Logout */}
        <Pressable style={styles.logoutBtn} onPress={handleLogout}>
          <Ionicons name="log-out-outline" size={18} color="#EF4444" style={{ marginRight: 6 }} />
          <Text style={styles.logoutText}>Đăng xuất</Text>
        </Pressable>

        <View style={styles.versionRow}>
          <WegoLogo variant="blue" size="sm" />
          <Text style={styles.versionText}>v1.0.0</Text>
        </View>

        <View style={{ height: Spacing.xl }} />
      </ScrollView>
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
    borderBottomWidth: 1,
    borderBottomColor: Colors.separator,
  },
  headerRight: {
    flexDirection: 'row',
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
  profileSection: {
    alignItems: 'center',
    marginTop: Spacing.lg,
    gap: Spacing.sm,
  },
  avatarContainer: {
    position: 'relative',
  },
  avatar: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 3,
    borderColor: Colors.white,
    ...Shadow.card,
  },
  verifiedBadge: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.blue500,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.white,
  },
  verifiedText: {
    color: Colors.white,
    fontSize: FontSize.xs,
    fontWeight: 'bold',
  },
  userName: {
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  userBio: {
    fontSize: FontSize.sm,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 18,
  },
  statsCard: {
    flexDirection: 'row',
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    paddingVertical: Spacing.md,
    marginHorizontal: Spacing.lg,
    marginTop: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.separator,
    ...Shadow.card,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  statValue: {
    fontSize: FontSize.md,
    fontWeight: '800',
    color: Colors.blue700,
  },
  statLabel: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  statDivider: {
    width: 1,
    height: '60%',
    backgroundColor: Colors.separator,
    alignSelf: 'center',
  },
  myPlanCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Colors.blue600,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginHorizontal: Spacing.lg,
    marginTop: Spacing.lg,
    ...Shadow.card,
  },
  myPlanLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  myPlanIcon: {
    fontSize: 24,
  },
  myPlanTitle: {
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Colors.white,
  },
  myPlanSub: {
    fontSize: FontSize.xs,
    color: 'rgba(255, 255, 255, 0.8)',
  },
  viewAllBtn: {
    backgroundColor: Colors.white,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
  },
  viewAllText: {
    color: Colors.blue600,
    fontSize: FontSize.xs,
    fontWeight: '700',
  },
  row: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.lg,
    gap: Spacing.md,
    marginTop: Spacing.md,
  },
  smallCard: {
    flex: 1,
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    gap: Spacing.xs,
    borderWidth: 1,
    borderColor: Colors.separator,
    ...Shadow.card,
  },
  smallCardIconWrapper: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallCardIcon: {
    fontSize: 16,
  },
  smallCardTitle: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  smallCardSub: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
  },
  section: {
    paddingHorizontal: Spacing.lg,
    marginTop: Spacing.lg,
    gap: Spacing.md,
  },
  sectionTitle: {
    fontSize: FontSize.md,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  activityList: {
    gap: Spacing.sm,
  },
  activityItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.md,
    padding: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.separator,
    ...Shadow.card,
  },
  activityImage: {
    width: 48,
    height: 48,
    borderRadius: BorderRadius.sm,
  },
  activityInfo: {
    flex: 1,
    marginLeft: Spacing.md,
    gap: 2,
  },
  activityName: {
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  activityDesc: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
  },
  arrowIcon: {
    fontSize: FontSize.lg,
    color: Colors.blue200,
  },
  logoutBtn: {
    marginHorizontal: Spacing.lg,
    marginTop: Spacing.xl,
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    paddingVertical: Spacing.md,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#FECACA',
    ...Shadow.card,
  },
  logoutText: { fontSize: FontSize.base, fontWeight: '700', color: '#DC2626' },
  versionRow: {
    alignItems: 'center',
    marginTop: Spacing.xl,
    gap: 4,
    opacity: 0.4,
  },
  versionText: { fontSize: FontSize.xs, color: Colors.textMuted },
});
