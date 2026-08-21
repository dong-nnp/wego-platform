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

const FILTER_CATEGORIES = [
  { label: 'Tất cả', active: true },
  { label: 'Biển đảo', icon: '🏝️', active: false },
  { label: 'Thành phố', icon: '🏢', active: false },
  { label: 'Thiên nhiên', icon: '🌲', active: false },
];

const AI_SUGGESTIONS = [
  {
    id: '1',
    badge: 'AI Hợp nhất',
    title: 'Đà Lạt mộng mơ',
    desc: "Dựa trên sở thích 'Chữa lành' và 'Cà phê' của bạn...",
    price: '3.200.000đ/khách',
    rating: '4.9',
    image: 'https://images.unsplash.com/photo-1583258292688-d0213df4a3a8?w=500&auto=format&fit=crop',
  },
  {
    id: '2',
    badge: 'Xu hướng',
    title: 'Phú Quốc nắng gió',
    desc: 'Khám phá thiên đường đảo ngọc đầy nắng...',
    price: '5.500.000đ/khách',
    rating: '4.8',
    image: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=500&auto=format&fit=crop',
  },
];

const POPULAR_PLACES = [
  {
    id: '1',
    name: 'Vịnh Hạ Long',
    tag: 'DI SẢN THẾ GIỚI',
    image: 'https://images.unsplash.com/photo-1524413840807-0c3cb6fa808d?w=800&auto=format&fit=crop',
    isLarge: true,
  },
  {
    id: '2',
    name: 'Hội An',
    image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=500&auto=format&fit=crop',
    isLarge: false,
  },
  {
    id: '3',
    name: 'Sài Gòn',
    image: 'https://images.unsplash.com/photo-1509060464153-4466739f78ad?w=500&auto=format&fit=crop',
    isLarge: false,
  },
];

const COMMUNITY_PLANS = [
  {
    id: '1',
    title: 'Đà Nẵng Tour',
    tag: 'Ẩm thực',
    info: '3 ngày • 12 địa điểm',
    joinedText: '+120 người tham gia',
    image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=500&auto=format&fit=crop',
    tagColor: '#D1FAE5',
    tagTextColor: '#065F46',
  },
  {
    id: '2',
    title: 'Đà Lạt Tour',
    tag: 'Khám phá',
    info: '5 ngày • 5 địa điểm',
    joinedText: '+85 người tham gia',
    image: 'https://images.unsplash.com/photo-1501555088652-021faa106b9b?w=500&auto=format&fit=crop',
    tagColor: '#DBEAFE',
    tagTextColor: '#1E40AF',
  },
];

export default function HomeScreen() {
  const goToPlace = (id: string) => router.push('/(main)/place-detail');
  const goToSearch = () => router.push('/(main)/search');
  const goToChat = () => router.push('/(main)/chat');

  return (
    <SafeAreaView style={styles.safe}>
      {/* Top Header */}
      <View style={styles.header}>
        <WegoLogo variant="blue" size="md" />
        <View style={styles.headerRight}>
          <Pressable style={styles.iconBtn} onPress={goToChat}>
            <Text style={styles.headerIcon}>💬</Text>
          </Pressable>
          <Pressable style={styles.iconBtn}>
            <Text style={styles.headerIcon}>🔔</Text>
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
            <Text style={styles.searchIcon}>🔍</Text>
            <Text style={styles.searchPlaceholder}>Bạn muốn đi đâu hôm nay?</Text>
            <Pressable style={styles.aiSparklesBtn} onPress={goToChat}>
              <Text style={styles.aiSparklesIcon}>✨</Text>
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
              <Text style={[styles.filterText, cat.active && styles.filterTextActive]}>
                {cat.icon ? `${cat.icon} ` : ''}{cat.label}
              </Text>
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
                  <Text style={styles.aiBadgeText}>⚡ {tour.badge}</Text>
                </View>
                <View style={styles.aiInfo}>
                  <Text style={styles.aiTitle}>{tour.title}</Text>
                  <Text style={styles.aiDesc} numberOfLines={2}>{tour.desc}</Text>
                  <View style={styles.aiFooter}>
                    <Text style={styles.aiPrice}>{tour.price}</Text>
                    <Text style={styles.aiRating}>⭐ {tour.rating}</Text>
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
              <Pressable key={plan.id} style={styles.communityItem}>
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
                <Text style={styles.arrowIcon}>›</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={{ height: Spacing.xxl }} />
      </ScrollView>

      {/* FAB */}
      <Pressable style={styles.fab} onPress={() => router.push('/(main)/trip')}>
        <Text style={styles.fabIcon}>+</Text>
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
    borderColor: Colors.blue100,
    justifyContent: 'center',
  },
  filterChipActive: {
    backgroundColor: Colors.blue500,
    borderColor: Colors.blue500,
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
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.blue500,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadow.button,
  },
  fabIcon: {
    color: Colors.white,
    fontSize: 28,
    fontWeight: '300',
    marginTop: -2,
  },
});
