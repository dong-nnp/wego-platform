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
import { BorderRadius, Colors, FontSize, Shadow, Spacing } from '@/lib/theme';
import { RESTAURANT_REVIEWS, GALLERY_IMAGES, RATING_CATEGORIES } from './data';

export default function RestaurantDetailScreen() {
  const handleWriteReview = () => {
    router.push({
      pathname: '/write-review',
      params: { name: 'Tiệm nướng trong rừng', location: 'Đà Lạt, Lâm Đồng' },
    });
  };

  const handleSeeAllReviews = () => {
    router.push('/reviews-list');
  };

  return (
    <View style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Hero image area */}
        <View style={styles.heroContainer}>
          <Image
            source={{ uri: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=800&auto=format&fit=crop' }}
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
              <Text style={styles.restaurantTitle}>Tiệm Nướng Trong Rừng</Text>
              <View style={styles.ratingRow}>
                <Ionicons name="star" size={12} color="#F59E0B" />
                <Text style={styles.ratingText}>4.8</Text>
                <Text style={styles.reviewCount}>(124 đánh giá)</Text>
              </View>
            </View>
          </SafeAreaView>
        </View>

        {/* Content body */}
        <View style={styles.content}>
          {/* Images Gallery */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Hình ảnh</Text>
              <Pressable>
                <Text style={styles.seeAll}>Xem tất cả</Text>
              </Pressable>
            </View>
            
            <View style={styles.imagesRow}>
              {GALLERY_IMAGES.map((img, idx) => (
                <Image key={idx} source={{ uri: img }} style={styles.galleryImage} />
              ))}
              <View style={styles.moreImagesCard}>
                <Text style={styles.moreImagesText}>+121</Text>
              </View>
            </View>
          </View>

          {/* Detailed Criteria Ratings Grid */}
          <View style={styles.section}>
            <View style={styles.ratingGrid}>
              {RATING_CATEGORIES.map((cat, idx) => (
                <View key={idx} style={styles.ratingCard}>
                  <View style={styles.ratingIconWrapper}>
                    <Ionicons name={cat.icon as any} size={20} color="#1E293B" />
                  </View>
                  <Text style={styles.ratingCardLabel}>{cat.label}</Text>
                  <Text style={styles.ratingCardScore}>{cat.score}</Text>
                </View>
              ))}
            </View>
          </View>

          {/* Reviews List */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Đánh giá</Text>
              <Pressable onPress={handleWriteReview}>
                <Text style={styles.writeReviewLink}>Viết đánh giá</Text>
              </Pressable>
            </View>

            <View style={styles.reviewsList}>
              {RESTAURANT_REVIEWS.map((review) => (
                <Pressable key={review.id} style={styles.reviewCard} onPress={handleSeeAllReviews}>
                  <View style={styles.reviewTop}>
                    <Image source={{ uri: review.avatar }} style={styles.userAvatar} />
                    <View style={styles.userInfo}>
                      <Text style={styles.userName}>{review.user}</Text>
                      <View style={styles.starsRow}>
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Ionicons key={s} name="star" size={12} color="#F59E0B" />
                        ))}
                      </View>
                    </View>
                    <Text style={styles.reviewDate}>{review.date}</Text>
                  </View>
                  <Text style={styles.reviewText}>{review.text}</Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={{ height: 40 }} />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  heroContainer: {
    height: 320,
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
    backgroundColor: 'rgba(255,255,255,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadow.card,
  },
  actionBtnIcon: { fontSize: 18, color: Colors.textPrimary, fontWeight: 'bold' },
  heroBottomContent: {
    paddingHorizontal: Spacing.lg,
    gap: 4,
  },
  restaurantTitle: {
    color: Colors.white,
    fontSize: FontSize.lg + 2,
    fontWeight: '800',
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  ratingText: {
    color: Colors.white,
    fontSize: FontSize.sm,
    fontWeight: '700',
  },
  reviewCount: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: FontSize.xs,
  },
  content: {
    paddingHorizontal: Spacing.lg,
    marginTop: Spacing.lg,
    gap: Spacing.lg,
  },
  section: {
    gap: Spacing.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: FontSize.md,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  seeAll: {
    fontSize: FontSize.sm,
    color: Colors.blue500,
    fontWeight: '700',
  },
  writeReviewLink: {
    fontSize: FontSize.sm,
    color: Colors.blue500,
    fontWeight: '700',
  },
  imagesRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  galleryImage: {
    flex: 1,
    height: 110,
    borderRadius: BorderRadius.md,
  },
  moreImagesCard: {
    flex: 1,
    height: 110,
    borderRadius: BorderRadius.md,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  moreImagesText: {
    fontSize: FontSize.md,
    fontWeight: '800',
    color: Colors.blue600,
  },
  ratingGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
  },
  ratingCard: {
    width: '47%',
    backgroundColor: '#EFF6FF',
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    gap: 4,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  ratingIconWrapper: {
    width: 32,
    height: 32,
    borderRadius: BorderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ratingCardIcon: {
    fontSize: FontSize.base,
  },
  ratingCardLabel: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  ratingCardScore: {
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  reviewsList: {
    gap: Spacing.sm,
  },
  reviewCard: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    gap: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.separator,
    ...Shadow.card,
  },
  reviewTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  userAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  userInfo: {
    flex: 1,
    gap: 2,
  },
  userName: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  starsRow: {
    flexDirection: 'row',
    gap: 2,
  },
  starIcon: {
    fontSize: 12,
    color: '#FBBF24',
  },
  reviewDate: {
    fontSize: FontSize.xs - 1,
    color: Colors.textMuted,
  },
  reviewText: {
    fontSize: FontSize.sm,
    color: Colors.textMuted,
    lineHeight: 20,
  },
});
