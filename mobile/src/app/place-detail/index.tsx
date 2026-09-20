import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from '@/lib/navigation';
import { useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BorderRadius, Colors, FontSize, Shadow, Spacing } from '@/lib/theme';
import { HIGHLIGHTS, EXPERIENCES, GALLERY } from './data';

export default function PlaceDetailScreen() {
  const [isBookmarked, setIsBookmarked] = useState(false);
  const [showMoreDesc, setShowMoreDesc] = useState(false);

  const handleCreatePlan = () => {
    router.push('/trip');
  };

  const toggleBookmark = () => {
    setIsBookmarked(!isBookmarked);
  };

  return (
    <View style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Hero image area */}
        <View style={styles.heroContainer}>
          <Image
            source={{ uri: 'https://images.unsplash.com/photo-1524413840807-0c3cb6fa808d?w=800&auto=format&fit=crop' }}
            style={styles.heroImage}
          />
          <LinearGradient
            colors={['rgba(0,0,0,0.4)', 'transparent', 'rgba(0,0,0,0.85)']}
            style={styles.heroGradient}
          />
          
          <SafeAreaView style={styles.heroSafe}>
            <View style={styles.heroActions}>
              <Pressable style={styles.actionBtn} onPress={() => router.back()}>
                <Ionicons name="arrow-back" size={20} color="#1E293B" />
              </Pressable>
              <Pressable style={styles.actionBtn}>
                <Ionicons name="share-outline" size={20} color="#1E293B" />
              </Pressable>
            </View>

            <View style={styles.heroBottomContent}>
              <View style={styles.badgeRow}>
                <View style={styles.unescoBadge}>
                  <Text style={styles.unescoText}>Di sản UNESCO</Text>
                </View>
                <View style={styles.heroRatingBadge}>
                  <Ionicons name="star" size={11} color="#F59E0B" style={{ marginRight: 3 }} />
                  <Text style={styles.heroRatingText}>4.9</Text>
                </View>
              </View>
              <Text style={styles.placeTitle}>Vịnh Hạ Long – Kỳ quan thiên nhiên thế giới</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}>
                <Ionicons name="location-outline" size={14} color="rgba(255,255,255,0.9)" />
                <Text style={styles.placeLocation}>Quảng Ninh, Việt Nam</Text>
              </View>
            </View>
          </SafeAreaView>
        </View>

        {/* Floating Stats Card */}
        <View style={styles.floatingStatsContainer}>
          <View style={styles.floatingStatsCard}>
            <View style={styles.statCol}>
              <Text style={styles.statLabel}>ĐÁNH GIÁ</Text>
              <Text style={styles.statVal}>2k+</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statCol}>
              <Text style={styles.statLabel}>HOẠT ĐỘNG</Text>
              <Text style={styles.statVal}>15+</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statCol}>
              <Text style={styles.statLabel}>THỜI TIẾT</Text>
              <Text style={styles.statVal}>28°C</Text>
            </View>
          </View>
        </View>

        {/* Content */}
        <View style={styles.content}>
          {/* Tags */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tagsRow}
            style={styles.tagsScroll}
          >
            {HIGHLIGHTS.map((tag) => (
              <View key={tag} style={styles.tag}>
                <Text style={styles.tagText}>{tag}</Text>
              </View>
            ))}
          </ScrollView>

          {/* Description */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Giới thiệu</Text>
            <Text style={styles.description} numberOfLines={showMoreDesc ? undefined : 4}>
              Vịnh Hạ Long, nằm tại tỉnh Quảng Ninh, là một kiệt tác thiên nhiên vô giá của nhân loại. Nơi đây nổi tiếng với hàng nghìn đảo đá vôi kỳ vĩ vươn mình trên làn nước xanh ngọc lục bảo tĩnh lặng, tạo nên một bức tranh sơn thủy hữu tình mê hoặc mọi bước chân lữ hành.
            </Text>
            <Pressable onPress={() => setShowMoreDesc(!showMoreDesc)}>
              <Text style={styles.showMoreText}>
                {showMoreDesc ? 'Thu gọn ▲' : 'Xem thêm ▼'}
              </Text>
            </Pressable>
          </View>

          {/* Experiences */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Trải nghiệm nổi bật</Text>
            <View style={styles.expContainer}>
              {/* Large item */}
              {EXPERIENCES.filter((e) => e.isLarge).map((exp) => (
                <View key={exp.id} style={styles.largeExpCard}>
                  <Image source={{ uri: exp.image }} style={styles.largeExpImage} />
                  <LinearGradient colors={['transparent', 'rgba(0,0,0,0.7)']} style={styles.expOverlay} />
                  <View style={styles.largeExpTextContainer}>
                    <Text style={styles.expTitle}>{exp.title}</Text>
                    <Text style={styles.expSub}>{exp.sub}</Text>
                  </View>
                </View>
              ))}

              {/* Row of 2 smaller items */}
              <View style={styles.smallExpRow}>
                {EXPERIENCES.filter((e) => !e.isLarge).map((exp) => (
                  <View key={exp.id} style={styles.smallExpCard}>
                    <Image source={{ uri: exp.image }} style={styles.smallExpImage} />
                    <LinearGradient colors={['transparent', 'rgba(0,0,0,0.7)']} style={styles.expOverlay} />
                    <View style={styles.smallExpTextContainer}>
                      <Text style={styles.smallExpTitle}>{exp.title}</Text>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          </View>

          {/* Photo Gallery */}
          <View style={styles.section}>
            <View style={styles.galleryHeader}>
              <Text style={styles.sectionTitle}>Thư viện ảnh</Text>
              <Pressable>
                <Text style={styles.seeAll}>Xem tất cả</Text>
              </Pressable>
            </View>
            <View style={styles.galleryRow}>
              {GALLERY.map((img, idx) => (
                <Image key={idx} source={{ uri: img }} style={styles.galleryImage} />
              ))}
            </View>
          </View>

          <View style={{ height: 100 }} />
        </View>
      </ScrollView>

      {/* Bottom Action Bar */}
      <View style={styles.bottomBar}>
        <Pressable style={styles.submitBtn} onPress={handleCreatePlan}>
          <Text style={styles.submitBtnText}>Tạo kế hoạch ngay</Text>
        </Pressable>
        <Pressable
          style={[styles.bookmarkBtn, isBookmarked && styles.bookmarkBtnActive]}
          onPress={toggleBookmark}
        >
          <Ionicons
            name={isBookmarked ? 'bookmark' : 'bookmark-outline'}
            size={22}
            color={isBookmarked ? Colors.white : Colors.blue500}
          />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  heroContainer: {
    height: 380,
    position: 'relative',
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  heroGradient: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
  },
  heroSafe: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'space-between',
    paddingBottom: Spacing.xl,
  },
  heroActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
  },
  actionBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadow.card,
  },
  actionBtnIcon: { fontSize: 18, color: Colors.textPrimary, fontWeight: 'bold' },
  heroBottomContent: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.xs,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    alignItems: 'center',
  },
  unescoBadge: {
    backgroundColor: Colors.blue500,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  unescoText: {
    color: Colors.white,
    fontSize: FontSize.xs - 1,
    fontWeight: '700',
  },
  heroRatingBadge: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  heroRatingText: {
    color: Colors.white,
    fontSize: FontSize.xs - 1,
    fontWeight: '700',
  },
  placeTitle: {
    color: Colors.white,
    fontSize: FontSize.xl,
    fontWeight: '800',
    marginTop: 4,
  },
  placeLocation: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: FontSize.sm,
  },
  floatingStatsContainer: {
    alignItems: 'center',
    marginTop: -28,
    zIndex: 10,
  },
  floatingStatsCard: {
    width: '90%',
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    flexDirection: 'row',
    paddingVertical: Spacing.md,
    ...Shadow.card,
    borderWidth: 1,
    borderColor: Colors.separator,
  },
  statCol: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  statLabel: {
    fontSize: FontSize.xs - 2,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  statVal: {
    fontSize: FontSize.md,
    fontWeight: '800',
    color: Colors.blue600,
  },
  statDivider: {
    width: 1,
    height: '60%',
    backgroundColor: Colors.separator,
    alignSelf: 'center',
  },
  content: {
    paddingHorizontal: Spacing.lg,
    marginTop: Spacing.md,
    gap: Spacing.lg,
  },
  tagsScroll: {
    marginVertical: Spacing.xs,
  },
  tagsRow: {
    gap: Spacing.sm,
  },
  tag: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  tagText: { fontSize: FontSize.xs, fontWeight: '700', color: Colors.blue600 },
  section: { gap: Spacing.sm },
  sectionTitle: { fontSize: FontSize.md, fontWeight: '700', color: Colors.textPrimary },
  description: { fontSize: FontSize.base - 1, color: Colors.textMuted, lineHeight: 22 },
  showMoreText: {
    color: Colors.blue500,
    fontSize: FontSize.sm,
    fontWeight: '700',
    marginTop: 2,
  },
  expContainer: {
    gap: Spacing.sm,
  },
  largeExpCard: {
    height: 160,
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    position: 'relative',
    ...Shadow.card,
  },
  largeExpImage: {
    width: '100%',
    height: '100%',
  },
  expOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '60%',
  },
  largeExpTextContainer: {
    position: 'absolute',
    bottom: Spacing.md,
    left: Spacing.md,
  },
  expTitle: {
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Colors.white,
  },
  expSub: {
    fontSize: FontSize.xs,
    color: 'rgba(255,255,255,0.8)',
    marginTop: 2,
  },
  smallExpRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  smallExpCard: {
    flex: 1,
    height: 120,
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    position: 'relative',
    ...Shadow.card,
  },
  smallExpImage: {
    width: '100%',
    height: '100%',
  },
  smallExpTextContainer: {
    position: 'absolute',
    bottom: Spacing.sm,
    left: Spacing.sm,
  },
  smallExpTitle: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Colors.white,
  },
  galleryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  seeAll: {
    fontSize: FontSize.sm,
    color: Colors.blue500,
    fontWeight: '700',
  },
  galleryRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  galleryImage: {
    flex: 1,
    height: 100,
    borderRadius: BorderRadius.md,
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    paddingHorizontal: Spacing.lg,
    paddingBottom: 24,
    paddingTop: Spacing.md,
    backgroundColor: Colors.white,
    borderTopWidth: 1,
    borderTopColor: Colors.separator,
    ...Shadow.card,
    gap: Spacing.md,
  },
  submitBtn: {
    flex: 4,
    height: 48,
    backgroundColor: Colors.blue500,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadow.button,
  },
  submitBtnText: {
    color: Colors.white,
    fontSize: FontSize.base,
    fontWeight: '700',
  },
  bookmarkBtn: {
    flex: 1,
    height: 48,
    borderWidth: 1.5,
    borderColor: Colors.blue500,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bookmarkBtnActive: {
    backgroundColor: Colors.blue50,
  },
  bookmarkIcon: {
    fontSize: 22,
    color: Colors.blue500,
    marginTop: -2,
  },
  bookmarkIconActive: {
    color: Colors.blue600,
  },
});
