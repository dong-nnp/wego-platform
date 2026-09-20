import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from '@/lib/navigation';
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
import {
  FILTER_CATEGORIES,
  AI_SUGGESTIONS,
  POPULAR_PLACES,
  COMMUNITY_PLANS,
} from './data';

export default function HomeScreen() {
  const goToPlace = (id: string) => router.push('/place-detail');
  const goToSearch = () => router.push('/search');
  const goToChat = () => router.push('/chat');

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
          <Image
            source={{ uri: 'https://images.unsplash.com/photo-1543466835-00a7907e9de1?w=100&auto=format&fit=crop' }}
            style={styles.avatar}
          />
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {/* Search Bar */}
        <View style={styles.searchSection}>
          <Pressable style={styles.searchBar} onPress={goToSearch}>
            <Ionicons name="search-outline" size={18} color="#94A3B8" style={{ marginRight: Spacing.xs }} />
            <Text style={styles.searchPlaceholder}>Bạn muốn đi đâu hôm nay?</Text>
            <Pressable style={styles.aiSparklesBtn} onPress={goToChat}>
              <Ionicons name="sparkles" size={16} color="#FFFFFF" />
            </Pressable>
          </Pressable>
        </View>

        {/* Filter Categories */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll} contentContainerStyle={styles.filterContainer}>
          {FILTER_CATEGORIES.map((cat) => (
            <Pressable
              key={cat.label}
              style={[styles.filterChip, cat.active && styles.filterChipActive]}
            >
              <View style={styles.filterChipContent}>
                {cat.icon && (
                  <Ionicons
                    name={cat.icon as any}
                    size={14}
                    color={cat.active ? '#FFFFFF' : '#475569'}
                    style={{ marginRight: 5 }}
                  />
                )}
                <Text style={[styles.filterText, cat.active && styles.filterTextActive]}>
                  {cat.label}
                </Text>
              </View>
            </Pressable>
          ))}
        </ScrollView>

        {/* AI Recommendations Section */}
        <View style={styles.section}>
          <View style={styles.aiHeader}>
            <View>
              <Text style={styles.aiSubTitle}>DÀNH RIÊNG CHO BẠN</Text>
              <Text style={styles.sectionTitle}>Gợi ý từ AI</Text>
            </View>
            <Pressable>
              <Text style={styles.seeAll}>Xem tất cả</Text>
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

        {/* Popular Destinations */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Điểm đến phổ biến</Text>
          <View style={styles.popularContainer}>
            {/* Halong bay */}
            {POPULAR_PLACES.filter(p => p.isLarge).map((place) => (
              <Pressable key={place.id} style={styles.largeDestCard} onPress={() => goToPlace(place.id)}>
                <Image source={{ uri: place.image }} style={styles.largeDestImage} />
                <View style={styles.overlay} />
                <View style={styles.largeDestInfo}>
                  <View style={styles.destTag}>
                    <Text style={styles.destTagText}>{place.tag}</Text>
                  </View>
                  <Text style={styles.destNameLarge}>{place.name}</Text>
                </View>
              </Pressable>
            ))}

            {/* Row of 2 smaller cards */}
            <View style={styles.smallDestRow}>
              {POPULAR_PLACES.filter(p => !p.isLarge).map((place) => (
                <Pressable key={place.id} style={styles.smallDestCard} onPress={() => goToPlace(place.id)}>
                  <Image source={{ uri: place.image }} style={styles.smallDestImage} />
                  <View style={styles.overlay} />
                  <View style={styles.smallDestInfo}>
                    <Text style={styles.destNameSmall}>{place.name}</Text>
                  </View>
                </Pressable>
              ))}
            </View>
          </View>
        </View>

        {/* Community Plans */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Kế hoạch cộng đồng</Text>
          <View style={styles.communityList}>
            {COMMUNITY_PLANS.map((plan) => (
              <Pressable
                key={plan.id}
                style={styles.communityItem}
                onPress={() =>
                  router.push({
                    pathname: '/community-plan-detail' as any,
                    params: {
                      title: plan.title,
                      author: 'Minh Anh',
                      duration: plan.info.split('•')[0]?.trim() || '4 Ngày 3 Đêm',
                      budget: plan.info.split('•')[1]?.trim() || '4.5M VND',
                      likes: '1.2k Likes',
                      image: plan.image,
                    },
                  })
                }
              >
                <Image source={{ uri: plan.image }} style={styles.communityThumb} />
                <View style={styles.communityInfo}>
                  <View style={styles.communityHeader}>
                    <View style={[styles.communityTag, { backgroundColor: plan.tagColor }]}>
                      <Text style={[styles.communityTagText, { color: plan.tagTextColor }]}>{plan.tag}</Text>
                    </View>
                    <Text style={styles.communityMeta}>{plan.info}</Text>
                  </View>
                  <Text style={styles.communityTitle}>{plan.title}</Text>
                  <Text style={styles.communityJoined}>{plan.joinedText}</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
              </Pressable>
            ))}
          </View>
        </View>

        <View style={{ height: Spacing.xxl }} />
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
