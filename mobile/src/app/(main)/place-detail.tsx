import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PrimaryButton } from '@/components/PrimaryButton';
import { BorderRadius, Colors, FontSize, Shadow, Spacing } from '@/lib/theme';

const REVIEWS = [
  { id: '1', user: 'Minh T.', avatar: '👨', rating: 5, text: 'Địa điểm tuyệt vời! Phong cảnh đẹp như tranh vẽ.', date: '2 ngày trước' },
  { id: '2', user: 'Linh N.', avatar: '👩', rating: 4, text: 'Rất xứng đáng để ghé thăm. Sẽ quay lại!', date: '1 tuần trước' },
];

const HIGHLIGHTS = ['🌊 Bãi biển đẹp', '🍜 Ẩm thực phong phú', '🏛️ Văn hóa đặc sắc', '🌅 Hoàng hôn tuyệt đẹp'];

export default function PlaceDetailScreen() {
  const handleAddToTrip = () => {
    // Add to trip logic
  };

  const handleAIChat = () => {
    router.push('/(main)/chat');
  };

  return (
    <View style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Hero image area */}
        <LinearGradient
          colors={[Colors.blue500, Colors.blue300]}
          style={styles.hero}
        >
          {/* Back & bookmark buttons */}
          <SafeAreaView>
            <View style={styles.heroActions}>
              <Pressable style={styles.actionBtn} onPress={() => router.back()}>
                <Text style={styles.actionBtnIcon}>←</Text>
              </Pressable>
              <Pressable style={styles.actionBtn}>
                <Text style={styles.actionBtnIcon}>♡</Text>
              </Pressable>
            </View>
          </SafeAreaView>

          {/* Place emoji */}
          <View style={styles.placeEmoji}>
            <Text style={{ fontSize: 80 }}>🏮</Text>
          </View>

          {/* Rating badge */}
          <View style={styles.ratingBadge}>
            <Text style={styles.ratingText}>⭐ 4.9</Text>
            <Text style={styles.ratingCount}>• 2.4K đánh giá</Text>
          </View>
        </LinearGradient>

        {/* Content */}
        <View style={styles.content}>
          {/* Title section */}
          <View style={styles.titleSection}>
            <Text style={styles.placeName}>Hội An</Text>
            <View style={styles.locationRow}>
              <Text style={styles.locationIcon}>📍</Text>
              <Text style={styles.locationText}>Quảng Nam, Việt Nam</Text>
            </View>

            {/* Tags */}
            <View style={styles.tagsRow}>
              {['Di sản UNESCO', 'Phố cổ', 'Ẩm thực'].map((tag) => (
                <View key={tag} style={styles.tag}>
                  <Text style={styles.tagText}>{tag}</Text>
                </View>
              ))}
            </View>
          </View>

          {/* Stats row */}
          <View style={styles.statsRow}>
            {[
              { icon: '🌡️', value: '28°C', label: 'Thời tiết' },
              { icon: '💰', value: '~3tr', label: 'Chi phí/ngày' },
              { icon: '🕐', value: '2-3 ngày', label: 'Thời gian' },
            ].map((stat) => (
              <View key={stat.label} style={styles.statCard}>
                <Text style={styles.statIcon}>{stat.icon}</Text>
                <Text style={styles.statValue}>{stat.value}</Text>
                <Text style={styles.statLabel}>{stat.label}</Text>
              </View>
            ))}
          </View>

          {/* Description */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Giới thiệu</Text>
            <Text style={styles.description}>
              Hội An là một thành phố cổ nằm ở tỉnh Quảng Nam, Việt Nam. Nổi tiếng với những con phố đèn lồng rực rỡ, kiến trúc cổ kính và nền ẩm thực phong phú.
            </Text>
          </View>

          {/* Highlights */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Điểm nổi bật</Text>
            <View style={styles.highlightGrid}>
              {HIGHLIGHTS.map((h) => (
                <View key={h} style={styles.highlightChip}>
                  <Text style={styles.highlightText}>{h}</Text>
                </View>
              ))}
            </View>
          </View>

          {/* AI Suggestion */}
          <Pressable style={styles.aiSuggestion} onPress={handleAIChat}>
            <LinearGradient
              colors={[Colors.blue700, Colors.blue500]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.aiSuggestionGradient}
            >
              <Text style={styles.aiSuggestionIcon}>✦</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.aiSuggestionTitle}>Lên lịch trình AI cho Hội An</Text>
                <Text style={styles.aiSuggestionSub}>Nhấn để chat với AI ngay</Text>
              </View>
              <Text style={styles.aiArrow}>→</Text>
            </LinearGradient>
          </Pressable>

          {/* Reviews */}
          <View style={styles.section}>
            <View style={styles.reviewHeader}>
              <Text style={styles.sectionTitle}>Đánh giá</Text>
              <Pressable>
                <Text style={styles.seeAll}>Xem tất cả →</Text>
              </Pressable>
            </View>
            {REVIEWS.map((review) => (
              <View key={review.id} style={styles.reviewCard}>
                <View style={styles.reviewTop}>
                  <View style={styles.reviewAvatar}>
                    <Text style={{ fontSize: 20 }}>{review.avatar}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.reviewUser}>{review.user}</Text>
                    <Text style={styles.reviewDate}>{review.date}</Text>
                  </View>
                  <Text style={styles.reviewStars}>{'⭐'.repeat(review.rating)}</Text>
                </View>
                <Text style={styles.reviewText}>{review.text}</Text>
              </View>
            ))}
          </View>

          <View style={{ height: 80 }} />
        </View>
      </ScrollView>

      {/* Bottom CTA */}
      <View style={styles.bottomBar}>
        <PrimaryButton label="Thêm vào chuyến đi" onPress={handleAddToTrip} fullWidth />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  hero: {
    height: 300,
    justifyContent: 'space-between',
    paddingBottom: Spacing.lg,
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
    backgroundColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadow.card,
  },
  actionBtnIcon: { fontSize: 18, color: Colors.textPrimary },
  placeEmoji: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  ratingBadge: {
    flexDirection: 'row',
    alignSelf: 'flex-end',
    marginRight: Spacing.lg,
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderRadius: BorderRadius.full,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    gap: 4,
  },
  ratingText: { fontSize: FontSize.sm, fontWeight: '700', color: Colors.textPrimary },
  ratingCount: { fontSize: FontSize.sm, color: Colors.textMuted },
  // Content
  content: { paddingHorizontal: Spacing.lg, marginTop: -20, gap: Spacing.lg },
  titleSection: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    gap: Spacing.sm,
    ...Shadow.card,
  },
  placeName: { fontSize: FontSize.xxl, fontWeight: '800', color: Colors.textPrimary },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  locationIcon: { fontSize: 14 },
  locationText: { fontSize: FontSize.sm, color: Colors.textMuted },
  tagsRow: { flexDirection: 'row', gap: Spacing.sm, flexWrap: 'wrap', marginTop: 4 },
  tag: {
    backgroundColor: Colors.blue50,
    paddingHorizontal: Spacing.md,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: Colors.blue100,
  },
  tagText: { fontSize: FontSize.xs, fontWeight: '600', color: Colors.blue500 },
  // Stats
  statsRow: { flexDirection: 'row', gap: Spacing.md },
  statCard: {
    flex: 1,
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    alignItems: 'center',
    gap: 4,
    ...Shadow.card,
  },
  statIcon: { fontSize: 20 },
  statValue: { fontSize: FontSize.base, fontWeight: '700', color: Colors.textPrimary },
  statLabel: { fontSize: FontSize.xs, color: Colors.textMuted },
  // Sections
  section: { gap: Spacing.md },
  sectionTitle: { fontSize: FontSize.md, fontWeight: '700', color: Colors.textPrimary },
  description: { fontSize: FontSize.base, color: Colors.textMuted, lineHeight: 24 },
  highlightGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  highlightChip: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.separator,
    ...Shadow.card,
  },
  highlightText: { fontSize: FontSize.sm, color: Colors.textPrimary },
  // AI
  aiSuggestion: { borderRadius: BorderRadius.lg, overflow: 'hidden', ...Shadow.button },
  aiSuggestionGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    gap: Spacing.md,
  },
  aiSuggestionIcon: { color: Colors.white, fontSize: 20 },
  aiSuggestionTitle: { color: Colors.white, fontWeight: '700', fontSize: FontSize.base },
  aiSuggestionSub: { color: 'rgba(255,255,255,0.75)', fontSize: FontSize.xs },
  aiArrow: { color: Colors.white, fontSize: 20 },
  // Reviews
  reviewHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  seeAll: { fontSize: FontSize.sm, color: Colors.blue500, fontWeight: '600' },
  reviewCard: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    gap: Spacing.sm,
    ...Shadow.card,
  },
  reviewTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  reviewAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.blue50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reviewUser: { fontSize: FontSize.base, fontWeight: '600', color: Colors.textPrimary },
  reviewDate: { fontSize: FontSize.xs, color: Colors.textMuted },
  reviewStars: { fontSize: FontSize.xs },
  reviewText: { fontSize: FontSize.sm, color: Colors.textMuted, lineHeight: 20 },
  // Bottom bar
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: Spacing.lg,
    paddingBottom: 24,
    paddingTop: Spacing.md,
    backgroundColor: Colors.white,
    borderTopWidth: 1,
    borderTopColor: Colors.separator,
    ...Shadow.card,
  },
});
