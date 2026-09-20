import { Ionicons } from '@expo/vector-icons';
import { router } from '@/lib/navigation';
import { useState } from 'react';
import {
  Alert,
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
import { TOURS } from './data';

export default function CommunityScreen() {
  const [activeFilter, setActiveFilter] = useState('all');

  return (
    <SafeAreaView style={styles.safe}>
      {/* Header */}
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
        {/* Page Title */}
        <View style={styles.titleSection}>
          <Text style={styles.pageTitle}>Cộng đồng</Text>
        </View>

        {/* Filters */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll} contentContainerStyle={styles.filterContainer}>
          <Pressable
            onPress={() => setActiveFilter('all')}
            style={[styles.filterChip, activeFilter === 'all' && styles.filterChipActive]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Ionicons name="compass-outline" size={14} color={activeFilter === 'all' ? '#FFFFFF' : '#475569'} />
              <Text style={[styles.filterText, activeFilter === 'all' && styles.filterTextActive]}>Tất cả</Text>
            </View>
          </Pressable>
          <Pressable
            onPress={() => setActiveFilter('nature')}
            style={[styles.filterChip, activeFilter === 'nature' && styles.filterChipActive]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Ionicons name="leaf-outline" size={14} color={activeFilter === 'nature' ? '#FFFFFF' : '#475569'} />
              <Text style={[styles.filterText, activeFilter === 'nature' && styles.filterTextActive]}>Thiên nhiên</Text>
            </View>
          </Pressable>
          <Pressable
            onPress={() => setActiveFilter('food')}
            style={[styles.filterChip, activeFilter === 'food' && styles.filterChipActive]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Ionicons name="restaurant-outline" size={14} color={activeFilter === 'food' ? '#FFFFFF' : '#475569'} />
              <Text style={[styles.filterText, activeFilter === 'food' && styles.filterTextActive]}>Ẩm thực</Text>
            </View>
          </Pressable>
        </ScrollView>

        {/* Tour List */}
        <View style={styles.tourList}>
          {TOURS.map((tour) => (
            <Pressable
              key={tour.id}
              style={styles.tourCard}
              onPress={() =>
                router.push({
                  pathname: '/community-plan-detail' as any,
                  params: {
                    title: tour.title,
                    author: tour.author.name,
                    duration: tour.duration,
                    budget: tour.price,
                    likes: `${tour.likes} Likes`,
                    image: tour.coverImage || tour.gridImages?.left,
                  },
                })
              }
            >
              {/* Cover Image Area */}
              {tour.isGridImage && tour.gridImages ? (
                <View style={styles.gridImageContainer}>
                  <View style={styles.gridLeft}>
                    <Image source={{ uri: tour.gridImages.left }} style={styles.gridImg} />
                  </View>
                  <View style={styles.gridRight}>
                    <Image source={{ uri: tour.gridImages.topRight }} style={styles.gridImgHalf} />
                    <Image source={{ uri: tour.gridImages.bottomRight }} style={styles.gridImgHalf} />
                  </View>
                  {/* Floating Elements on Grid */}
                  <View style={styles.cardHeaderOverlay}>
                    <View style={styles.durationBadge}>
                      <Ionicons name="time-outline" size={13} color="#1E293B" />
                      <Text style={styles.durationText}>{tour.duration}</Text>
                    </View>
                    <Pressable style={styles.heartBtn}>
                      <Ionicons name="heart" size={16} color="#EF4444" />
                    </Pressable>
                  </View>
                </View>
              ) : (
                <View style={styles.coverContainer}>
                  <Image source={{ uri: tour.coverImage }} style={styles.coverImage} />
                  <View style={styles.cardHeaderOverlay}>
                    <View style={styles.durationBadge}>
                      <Ionicons name="time-outline" size={13} color="#1E293B" />
                      <Text style={styles.durationText}>{tour.duration}</Text>
                    </View>
                    <Pressable style={styles.heartBtn}>
                      <Ionicons name="heart" size={16} color="#EF4444" />
                    </Pressable>
                  </View>
                </View>
              )}

              {/* Card Body */}
              <View style={styles.cardBody}>
                <View style={styles.cardBodyTop}>
                  <View style={styles.titleCol}>
                    <Text style={styles.tourTitle}>{tour.title}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                      <Ionicons name="location-outline" size={13} color={Colors.textMuted} />
                      <Text style={styles.tourLocation}>{tour.location}</Text>
                    </View>
                  </View>
                  <View style={styles.priceCol}>
                    <Text style={styles.tourPrice}>{tour.price}</Text>
                    <Text style={styles.tourPriceType}>{tour.priceType}</Text>
                  </View>
                </View>

                {/* Author row */}
                <View style={styles.authorRow}>
                  <View style={styles.authorLeft}>
                    <Image source={{ uri: tour.author.avatar }} style={styles.authorAvatar} />
                    <Text style={styles.authorName}>{tour.author.name}</Text>
                  </View>
                  <View style={styles.authorStats}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                      <Ionicons name="heart-outline" size={13} color={Colors.textMuted} />
                      <Text style={styles.statText}>{tour.likes}</Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                      <Ionicons name="copy-outline" size={13} color={Colors.textMuted} />
                      <Text style={styles.statText}>{tour.copies}</Text>
                    </View>
                  </View>
                </View>

                {/* Action button */}
                <Pressable
                  style={styles.copyBtn}
                  onPress={() => {
                    Alert.alert('Sao chép kế hoạch', `Đã sao chép kế hoạch "${tour.title}" vào danh sách của bạn!`);
                  }}
                >
                  <Ionicons name="copy-outline" size={16} color={Colors.blue500} />
                  <Text style={styles.copyBtnText}>Sao chép kế hoạch</Text>
                </Pressable>
              </View>
            </Pressable>
          ))}
        </View>

        <View style={{ height: Spacing.xxl }} />
      </ScrollView>

      {/* FAB */}
      <Pressable style={styles.fab}>
        <Ionicons name="add" size={26} color="#FFFFFF" />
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
  titleSection: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xs,
  },
  pageTitle: {
    fontSize: FontSize.xl,
    fontWeight: '800',
    color: Colors.textPrimary,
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
    backgroundColor: Colors.blue50,
    borderColor: Colors.blue200,
  },
  filterText: {
    fontSize: FontSize.sm,
    color: Colors.textPrimary,
    fontWeight: '600',
  },
  filterTextActive: {
    color: Colors.blue500,
    fontWeight: '700',
  },
  tourList: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.lg,
    marginTop: Spacing.sm,
  },
  tourCard: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    ...Shadow.card,
    borderWidth: 1,
    borderColor: Colors.separator,
  },
  coverContainer: {
    height: 180,
    position: 'relative',
  },
  coverImage: {
    width: '100%',
    height: '100%',
  },
  gridImageContainer: {
    height: 180,
    flexDirection: 'row',
    gap: 2,
    position: 'relative',
  },
  gridLeft: {
    flex: 1.2,
  },
  gridRight: {
    flex: 1,
    gap: 2,
  },
  gridImg: {
    width: '100%',
    height: '100%',
  },
  gridImgHalf: {
    width: '100%',
    height: 89, // roughly half of 180 minus gap
    flex: 1,
  },
  cardHeaderOverlay: {
    position: 'absolute',
    top: Spacing.md,
    left: Spacing.md,
    right: Spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  durationBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
    gap: 5,
  },
  durationText: {
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: '#1E293B',
  },
  heartBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadow.card,
  },
  heartIcon: {
    fontSize: 16,
  },
  cardBody: {
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  cardBodyTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  titleCol: {
    flex: 1.5,
    gap: 2,
  },
  tourTitle: {
    fontSize: FontSize.md,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  tourLocation: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
  },
  priceCol: {
    flex: 1,
    alignItems: 'flex-end',
    gap: 2,
  },
  tourPrice: {
    fontSize: FontSize.md,
    fontWeight: '800',
    color: Colors.blue500,
  },
  tourPriceType: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  authorRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.xs,
    borderTopWidth: 1,
    borderTopColor: Colors.separator,
    borderBottomWidth: 1,
    borderBottomColor: Colors.separator,
  },
  authorLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  authorAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
  },
  authorName: {
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  authorStats: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  statText: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  copyBtn: {
    height: 42,
    borderRadius: BorderRadius.md,
    borderWidth: 1.5,
    borderColor: Colors.blue500,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 4,
  },
  copyBtnText: {
    color: Colors.blue500,
    fontWeight: '700',
    fontSize: FontSize.sm,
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
