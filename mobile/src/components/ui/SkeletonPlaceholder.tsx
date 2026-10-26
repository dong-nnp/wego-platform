import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import React, { useEffect, useRef } from 'react';
import { Animated, DimensionValue, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { BorderRadius, Colors, Shadow, Spacing } from '@/lib/theme';

interface SkeletonBoxProps {
  width?: DimensionValue;
  height?: DimensionValue;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
}

export function SkeletonBox({
  width = '100%',
  height = 16,
  borderRadius = 4,
  style,
}: SkeletonBoxProps) {
  const styles = useAppStyles(baseStyles);

  const opacity = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.9,
          duration: 750,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.35,
          duration: 750,
          useNativeDriver: true,
        }),
      ]),
    );
    animation.start();

    return () => animation.stop();
  }, [opacity]);

  return (
    <Animated.View
      style={[
        styles.box,
        {
          width,
          height,
          borderRadius,
          opacity,
        },
        style,
      ]}
    />
  );
}

/**
 * Skeleton mô phỏng bài viết Cộng đồng (Community Card)
 */
export function CommunityCardSkeleton() {
  const styles = useAppStyles(baseStyles);

  return (
    <View style={styles.communityCard}>
      {/* Cover image placeholder */}
      <View style={styles.communityCover}>
        <SkeletonBox width="100%" height={180} borderRadius={0} />
      </View>

      <View style={styles.communityBody}>
        {/* Title & Price */}
        <View style={styles.rowBetween}>
          <SkeletonBox width="65%" height={20} borderRadius={6} />
          <SkeletonBox width="20%" height={18} borderRadius={6} />
        </View>

        {/* Location line */}
        <SkeletonBox width="40%" height={14} borderRadius={4} />

        {/* Short description */}
        <View style={{ gap: 6, marginVertical: 4 }}>
          <SkeletonBox width="95%" height={12} borderRadius={4} />
          <SkeletonBox width="70%" height={12} borderRadius={4} />
        </View>

        {/* Author row */}
        <View style={styles.authorRow}>
          <View style={styles.authorLeft}>
            <SkeletonBox width={28} height={28} borderRadius={14} />
            <SkeletonBox width={100} height={14} borderRadius={4} />
          </View>
          <View style={styles.authorRight}>
            <SkeletonBox width={36} height={14} borderRadius={4} />
            <SkeletonBox width={36} height={14} borderRadius={4} />
          </View>
        </View>

        {/* Clone button */}
        <SkeletonBox width="100%" height={40} borderRadius={BorderRadius.md} />
      </View>
    </View>
  );
}

/**
 * Skeleton mô phỏng danh sách bài viết cộng đồng (2-3 items)
 */
export function CommunityListSkeleton({ count = 2 }: { count?: number }) {
  const styles = useAppStyles(baseStyles);

  return (
    <View style={styles.listContainer}>
      {Array.from({ length: count }).map((_, index) => (
        <CommunityCardSkeleton key={index} />
      ))}
    </View>
  );
}

/**
 * Skeleton mô phỏng thẻ địa điểm khám phá (Discovery Card)
 */
export function DiscoveryCardSkeleton() {
  const styles = useAppStyles(baseStyles);

  return (
    <View style={styles.discoveryCard}>
      <SkeletonBox width="100%" height={150} borderRadius={BorderRadius.lg} />
      <View style={{ marginTop: 8, gap: 5 }}>
        <SkeletonBox width="80%" height={16} borderRadius={4} />
        <SkeletonBox width="50%" height={12} borderRadius={4} />
      </View>
    </View>
  );
}

/**
 * Skeleton mô phỏng trải nghiệm ẩm thực / hoạt động chơi (Experience Row Card)
 */
export function ExperienceCardSkeleton() {
  const styles = useAppStyles(baseStyles);

  return (
    <View style={styles.experienceCard}>
      <SkeletonBox width={100} height={100} borderRadius={BorderRadius.md} />
      <View style={styles.experienceContent}>
        <SkeletonBox width="85%" height={16} borderRadius={4} />
        <SkeletonBox width="50%" height={12} borderRadius={4} />
        <View style={{ flex: 1 }} />
        <View style={styles.rowBetween}>
          <SkeletonBox width={70} height={18} borderRadius={10} />
          <SkeletonBox width={50} height={14} borderRadius={4} />
        </View>
      </View>
    </View>
  );
}

/**
 * Skeleton mô phỏng trang ProfileOverview
 */
export function ProfileOverviewSkeleton() {
  const styles = useAppStyles(baseStyles);

  return (
    <View style={styles.profileContainer}>
      {/* Profile Header (Avatar + Name + Bio) */}
      <View style={styles.profileHeaderSkeleton}>
        <SkeletonBox width={96} height={96} borderRadius={48} />
        <View style={{ height: 12 }} />
        <SkeletonBox width={160} height={22} borderRadius={6} />
        <View style={{ height: 6 }} />
        <SkeletonBox width={200} height={14} borderRadius={4} />
      </View>

      {/* Stats Card */}
      <View style={styles.statsCardSkeleton}>
        <View style={styles.statColSkeleton}>
          <SkeletonBox width={36} height={20} borderRadius={4} />
          <View style={{ height: 4 }} />
          <SkeletonBox width={50} height={12} borderRadius={4} />
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statColSkeleton}>
          <SkeletonBox width={36} height={20} borderRadius={4} />
          <View style={{ height: 4 }} />
          <SkeletonBox width={50} height={12} borderRadius={4} />
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statColSkeleton}>
          <SkeletonBox width={36} height={20} borderRadius={4} />
          <View style={{ height: 4 }} />
          <SkeletonBox width={50} height={12} borderRadius={4} />
        </View>
      </View>

      {/* Plan Card */}
      <View style={styles.planCardSkeleton}>
        <View style={{ flex: 1, gap: 6 }}>
          <SkeletonBox width={140} height={18} borderRadius={4} />
          <SkeletonBox width={180} height={12} borderRadius={4} />
        </View>
        <SkeletonBox width={85} height={32} borderRadius={8} />
      </View>

      {/* Actions Row (2 Cards) */}
      <View style={styles.actionRowSkeleton}>
        <View style={styles.actionCardSkeleton}>
          <SkeletonBox width={34} height={34} borderRadius={10} />
          <View style={{ height: 10 }} />
          <SkeletonBox width="70%" height={16} borderRadius={4} />
          <View style={{ height: 4 }} />
          <SkeletonBox width="50%" height={12} borderRadius={4} />
        </View>
        <View style={styles.actionCardSkeleton}>
          <SkeletonBox width={34} height={34} borderRadius={10} />
          <View style={{ height: 10 }} />
          <SkeletonBox width="70%" height={16} borderRadius={4} />
          <View style={{ height: 4 }} />
          <SkeletonBox width="50%" height={12} borderRadius={4} />
        </View>
      </View>

      {/* Recent Activities Section */}
      <View style={{ marginTop: 24, gap: 12 }}>
        <SkeletonBox width={150} height={18} borderRadius={4} />
        <View style={styles.activityCardSkeleton}>
          <SkeletonBox width={44} height={44} borderRadius={12} />
          <View style={{ flex: 1, gap: 6, marginLeft: 12 }}>
            <SkeletonBox width="80%" height={14} borderRadius={4} />
            <SkeletonBox width="50%" height={12} borderRadius={4} />
          </View>
        </View>
        <View style={styles.activityCardSkeleton}>
          <SkeletonBox width={44} height={44} borderRadius={12} />
          <View style={{ flex: 1, gap: 6, marginLeft: 12 }}>
            <SkeletonBox width="80%" height={14} borderRadius={4} />
            <SkeletonBox width="50%" height={12} borderRadius={4} />
          </View>
        </View>
      </View>
    </View>
  );
}

/**
 * Skeleton mô phỏng 1 thẻ chuyến đi trong danh sách Chuyến đi của tôi
 */
export function TripCardSkeleton() {
  const styles = useAppStyles(baseStyles);

  return (
    <View style={styles.tripCardSkeleton}>
      {/* Cover image placeholder */}
      <SkeletonBox width="100%" height={140} borderRadius={0} />

      <View style={styles.tripCardBodySkeleton}>
        {/* 2 Badges */}
        <View style={styles.rowBetween}>
          <SkeletonBox width={85} height={20} borderRadius={10} />
          <SkeletonBox width={80} height={20} borderRadius={10} />
        </View>

        {/* Trip Title */}
        <SkeletonBox width="75%" height={18} borderRadius={4} />

        {/* Meta row: Days, places, members */}
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <SkeletonBox width={60} height={14} borderRadius={4} />
          <SkeletonBox width={70} height={14} borderRadius={4} />
          <SkeletonBox width={75} height={14} borderRadius={4} />
        </View>
      </View>
    </View>
  );
}

/**
 * Skeleton danh sách Chuyến đi của tôi (2-3 items)
 */
export function TripListSkeleton({ count = 3 }: { count?: number }) {
  return (
    <View style={{ paddingHorizontal: Spacing.lg, gap: Spacing.md, marginTop: Spacing.sm }}>
      {Array.from({ length: count }).map((_, index) => (
        <TripCardSkeleton key={index} />
      ))}
    </View>
  );
}

/**
 * Skeleton toàn bộ trang chủ khi tải dữ liệu khám phá ban đầu
 */
export function HomeOverviewSkeleton() {
  return (
    <View style={{ marginTop: Spacing.md, gap: Spacing.xl }}>
      {/* 1. Discovery Places Section Skeleton */}
      <View style={{ paddingHorizontal: Spacing.lg, gap: Spacing.sm }}>
        <SkeletonBox width={120} height={12} borderRadius={4} />
        <SkeletonBox width={220} height={20} borderRadius={6} />
      </View>

      {/* Horizontal Discovery Cards */}
      <View style={{ flexDirection: 'row', paddingHorizontal: Spacing.lg, gap: Spacing.md }}>
        <DiscoveryCardSkeleton />
        <DiscoveryCardSkeleton />
      </View>

      {/* 2. Experiences Section Skeleton */}
      <View style={{ paddingHorizontal: Spacing.lg, gap: Spacing.sm }}>
        <SkeletonBox width={140} height={12} borderRadius={4} />
        <SkeletonBox width={200} height={20} borderRadius={6} />
      </View>

      {/* Vertical Experience Cards */}
      <View style={{ paddingHorizontal: Spacing.lg, gap: Spacing.sm }}>
        {[1, 2, 3].map((k) => (
          <ExperienceCardSkeleton key={k} />
        ))}
      </View>
    </View>
  );
}

/**
 * Skeleton mô phỏng 1 item trong danh sách lịch sử chat AI
 */
export function ChatHistoryCardSkeleton() {
  const styles = useAppStyles(baseStyles);

  return (
    <View style={styles.chatHistoryCardSkeleton}>
      <SkeletonBox width={44} height={44} borderRadius={14} />
      <View style={{ flex: 1, gap: 6 }}>
        <View
          style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
        >
          <SkeletonBox width="60%" height={15} borderRadius={4} />
          <SkeletonBox width={45} height={12} borderRadius={4} />
        </View>
        <SkeletonBox width="90%" height={12} borderRadius={4} />
        <SkeletonBox width="55%" height={12} borderRadius={4} />
      </View>
    </View>
  );
}

/**
 * Skeleton danh sách lịch sử chat AI
 */
export function ChatHistoryListSkeleton({ count = 4 }: { count?: number }) {
  return (
    <View style={{ gap: Spacing.sm }}>
      {Array.from({ length: count }).map((_, index) => (
        <ChatHistoryCardSkeleton key={index} />
      ))}
    </View>
  );
}

/**
 * Skeleton trang Chi tiết địa điểm (Place Detail)
 */
export function PlaceDetailSkeleton() {
  const themeColor = useThemeColor();

  return (
    <View style={{ flex: 1, backgroundColor: themeColor('#FFFFFF', 'background') }}>
      {/* Cover Image */}
      <SkeletonBox width="100%" height={260} borderRadius={0} />

      <View style={{ padding: Spacing.lg, gap: Spacing.md }}>
        {/* Title and Rating */}
        <SkeletonBox width="75%" height={24} borderRadius={6} />
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <SkeletonBox width={80} height={16} borderRadius={4} />
          <SkeletonBox width={100} height={16} borderRadius={4} />
        </View>

        {/* Address */}
        <SkeletonBox width="90%" height={14} borderRadius={4} />

        {/* Quick Action Buttons Row */}
        <View style={{ flexDirection: 'row', gap: 12, marginTop: Spacing.sm }}>
          <SkeletonBox width="48%" height={44} borderRadius={12} />
          <SkeletonBox width="48%" height={44} borderRadius={12} />
        </View>

        {/* Description lines */}
        <View style={{ marginTop: Spacing.md, gap: 8 }}>
          <SkeletonBox width={120} height={18} borderRadius={4} />
          <SkeletonBox width="100%" height={14} borderRadius={4} />
          <SkeletonBox width="95%" height={14} borderRadius={4} />
          <SkeletonBox width="70%" height={14} borderRadius={4} />
        </View>
      </View>
    </View>
  );
}

/**
 * Skeleton trang Chi tiết kế hoạch chuyến đi (Trip Plan Detail)
 */
export function TripPlanDetailSkeleton() {
  const themeColor = useThemeColor();

  return (
    <View style={{ flex: 1, backgroundColor: themeColor('#F8FAFC', 'background') }}>
      {/* Cover */}
      <SkeletonBox width="100%" height={180} borderRadius={0} />

      <View style={{ padding: Spacing.lg, gap: Spacing.md }}>
        {/* Title & Stats */}
        <SkeletonBox width="80%" height={22} borderRadius={6} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <SkeletonBox width={80} height={16} borderRadius={8} />
          <SkeletonBox width={90} height={16} borderRadius={8} />
          <SkeletonBox width={70} height={16} borderRadius={8} />
        </View>

        {/* Days Tab Bar */}
        <View style={{ flexDirection: 'row', gap: 10, marginTop: Spacing.sm }}>
          <SkeletonBox width={75} height={36} borderRadius={18} />
          <SkeletonBox width={75} height={36} borderRadius={18} />
          <SkeletonBox width={75} height={36} borderRadius={18} />
        </View>

        {/* Timeline items */}
        <View style={{ marginTop: Spacing.sm, gap: Spacing.md }}>
          {[1, 2, 3].map((k) => (
            <View key={k} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <SkeletonBox width={50} height={50} borderRadius={12} />
              <View style={{ flex: 1, gap: 6 }}>
                <SkeletonBox width="70%" height={15} borderRadius={4} />
                <SkeletonBox width="45%" height={12} borderRadius={4} />
              </View>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

/**
 * Skeleton danh sách thông báo
 */
export function NotificationListSkeleton({ count = 5 }: { count?: number }) {
  const themeColor = useThemeColor();

  return (
    <View style={{ paddingHorizontal: Spacing.lg, paddingTop: Spacing.md, gap: Spacing.md }}>
      {Array.from({ length: count }).map((_, idx) => (
        <View
          key={idx}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: themeColor('#FFFFFF', 'background'),
            borderRadius: BorderRadius.lg,
            padding: Spacing.md,
            gap: Spacing.md,
          }}
        >
          <SkeletonBox width={42} height={42} borderRadius={21} />
          <View style={{ flex: 1, gap: 6 }}>
            <SkeletonBox width="85%" height={14} borderRadius={4} />
            <SkeletonBox width="60%" height={12} borderRadius={4} />
          </View>
        </View>
      ))}
    </View>
  );
}

/**
 * Skeleton kết quả tìm kiếm địa điểm
 */
export function SearchPlacesSkeleton({ count = 4 }: { count?: number }) {
  const themeColor = useThemeColor();

  return (
    <View style={{ gap: Spacing.md, paddingHorizontal: Spacing.lg, marginTop: Spacing.sm }}>
      {Array.from({ length: count }).map((_, idx) => (
        <View
          key={idx}
          style={{
            flexDirection: 'row',
            backgroundColor: themeColor('#FFFFFF', 'background'),
            borderRadius: BorderRadius.xl,
            padding: Spacing.sm,
            gap: Spacing.md,
          }}
        >
          <SkeletonBox width={90} height={90} borderRadius={14} />
          <View style={{ flex: 1, justifyContent: 'space-between', paddingVertical: 4 }}>
            <SkeletonBox width="80%" height={16} borderRadius={4} />
            <SkeletonBox width="60%" height={12} borderRadius={4} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <SkeletonBox width={50} height={14} borderRadius={4} />
              <SkeletonBox width={65} height={14} borderRadius={4} />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

/**
 * Skeleton mô phỏng 1 thẻ gói chuyến đi AI (Pricing Package Card)
 */
export function PricingPackageCardSkeleton({ isPopular = false }: { isPopular?: boolean }) {
  const styles = useAppStyles(baseStyles);

  return (
    <View style={[styles.pricingCardSkeleton, isPopular && styles.pricingCardPopularSkeleton]}>
      {isPopular && (
        <View style={styles.pricingTagSkeleton}>
          <SkeletonBox width={180} height={13} borderRadius={4} />
        </View>
      )}
      <View style={styles.pricingCardBodySkeleton}>
        {/* Header: Name + Badge (Left), Price (Right) */}
        <View style={styles.rowBetween}>
          <View style={{ gap: 6 }}>
            <SkeletonBox width={150} height={20} borderRadius={6} />
            <SkeletonBox width={110} height={20} borderRadius={10} />
          </View>
          <View style={{ alignItems: 'flex-end', gap: 4 }}>
            <SkeletonBox width={85} height={22} borderRadius={6} />
            <SkeletonBox width={65} height={14} borderRadius={4} />
          </View>
        </View>

        {/* Short Description */}
        <SkeletonBox width="90%" height={14} borderRadius={4} style={{ marginVertical: 4 }} />

        {/* Feature List (3 items) */}
        <View style={{ gap: 8, marginVertical: 6 }}>
          {[1, 2, 3].map((item) => (
            <View key={item} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <SkeletonBox width={16} height={16} borderRadius={8} />
              <SkeletonBox
                width={item === 1 ? 210 : item === 2 ? 180 : 160}
                height={14}
                borderRadius={4}
              />
            </View>
          ))}
        </View>

        {/* Buy Button */}
        <SkeletonBox
          width="100%"
          height={44}
          borderRadius={BorderRadius.md}
          style={{ marginTop: 4 }}
        />
      </View>
    </View>
  );
}

/**
 * Skeleton danh sách các gói cước AI (3 thẻ)
 */
export function PricingPackageListSkeleton({ count = 3 }: { count?: number }) {
  return (
    <View style={{ gap: Spacing.md }}>
      {Array.from({ length: count }).map((_, index) => (
        <PricingPackageCardSkeleton key={index} isPopular={index === 1} />
      ))}
    </View>
  );
}

const baseStyles = StyleSheet.create({
  box: {
    backgroundColor: '#CBD5E1',
  },
  pricingCardSkeleton: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: '#DCE7F4',
    overflow: 'hidden',
    ...Shadow.card,
  },
  pricingCardPopularSkeleton: {
    borderColor: '#93C5FD',
    borderWidth: 1.5,
  },
  pricingTagSkeleton: {
    backgroundColor: '#EFF6FF',
    paddingVertical: 6,
    paddingHorizontal: Spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pricingCardBodySkeleton: {
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  tripCardSkeleton: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    overflow: 'hidden',
    ...Shadow.card,
  },
  tripCardBodySkeleton: {
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  profileContainer: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.xxl,
  },
  profileHeaderSkeleton: {
    alignItems: 'center',
    paddingVertical: Spacing.md,
  },
  statsCardSkeleton: {
    marginTop: Spacing.lg,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
    flexDirection: 'row',
    borderRadius: BorderRadius.lg,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
  },
  statColSkeleton: {
    flex: 1,
    alignItems: 'center',
  },
  statDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#E2E8F0',
  },
  planCardSkeleton: {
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
  actionRowSkeleton: {
    marginTop: Spacing.lg,
    flexDirection: 'row',
    gap: Spacing.md,
  },
  actionCardSkeleton: {
    flex: 1,
    minHeight: 110,
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.white,
    ...Shadow.card,
  },
  activityCardSkeleton: {
    minHeight: 74,
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.white,
    flexDirection: 'row',
    alignItems: 'center',
    ...Shadow.card,
  },
  listContainer: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
    gap: Spacing.lg,
  },
  communityCard: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    overflow: 'hidden',
    ...Shadow.card,
  },
  communityCover: {
    height: 180,
    backgroundColor: '#E2E8F0',
  },
  communityBody: {
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  authorRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: Spacing.xs,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  authorLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  authorRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  discoveryCard: {
    width: 200,
    marginRight: Spacing.md,
  },
  experienceCard: {
    flexDirection: 'row',
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    padding: Spacing.sm,
    gap: Spacing.md,
    ...Shadow.card,
    marginBottom: Spacing.sm,
  },
  experienceContent: {
    flex: 1,
    justifyContent: 'space-between',
    paddingVertical: 2,
    gap: 4,
  },
  chatHistoryCardSkeleton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    padding: Spacing.md,
    gap: Spacing.md,
    ...Shadow.card,
    marginBottom: Spacing.xs,
  },
});
