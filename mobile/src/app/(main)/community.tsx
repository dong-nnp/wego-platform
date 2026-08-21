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

const TOURS = [
  {
    id: '1',
    title: 'Đà Lạt Tour',
    duration: '4 Ngày 3 Đêm',
    location: 'Lâm Đồng, Việt Nam',
    price: '4.5tr đ',
    priceType: 'TRỌN GÓI',
    coverImage: 'https://images.unsplash.com/photo-1448375240586-882707db888b?w=800&auto=format&fit=crop',
    author: {
      name: 'Minh Anh',
      avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100&auto=format&fit=crop',
    },
    likes: '1.2k',
    copies: '450',
    isGridImage: false,
  },
  {
    id: '2',
    title: 'Hoài niệm Hội An 3 ngày',
    duration: '3 Ngày 2 Đêm',
    location: 'Quảng Nam, Việt Nam',
    price: '2.8tr đ',
    priceType: 'CHI PHÍ LẺ',
    gridImages: {
      left: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=500&auto=format&fit=crop',
      topRight: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=500&auto=format&fit=crop',
      bottomRight: 'https://images.unsplash.com/photo-1616422285623-13ff0162193c?w=500&auto=format&fit=crop',
    },
    author: {
      name: 'Lê Nam',
      avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100&auto=format&fit=crop',
    },
    likes: '890',
    copies: '312',
    isGridImage: true,
  },
  {
    id: '3',
    title: 'Chinh phục đỉnh Fansipan',
    duration: '5 Ngày 4 Đêm',
    location: 'Sapa, Lào Cai',
    price: '5.2tr đ',
    priceType: 'TRỌN GÓI',
    coverImage: 'https://images.unsplash.com/photo-1528127269322-539801943592?w=800&auto=format&fit=crop',
    author: {
      name: 'Thảo Linh',
      avatar: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=100&auto=format&fit=crop',
    },
    likes: '2.5k',
    copies: '1.1k',
    isGridImage: false,
  },
];

export default function CommunityScreen() {
  const [activeFilter, setActiveFilter] = useState('all');

  return (
    <SafeAreaView style={styles.safe}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Cộng đồng</Text>
        <View style={styles.headerRight}>
          <Pressable style={styles.iconBtn}>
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
        {/* Filters */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll} contentContainerStyle={styles.filterContainer}>
          <Pressable
            onPress={() => setActiveFilter('all')}
            style={[styles.filterChip, activeFilter === 'all' && styles.filterChipActive]}
          >
            <Text style={[styles.filterText, activeFilter === 'all' && styles.filterTextActive]}>🧭 Tất cả</Text>
          </Pressable>
          <Pressable
            onPress={() => setActiveFilter('nature')}
            style={[styles.filterChip, activeFilter === 'nature' && styles.filterChipActive]}
          >
            <Text style={[styles.filterText, activeFilter === 'nature' && styles.filterTextActive]}>🌲 Thiên nhiên</Text>
          </Pressable>
          <Pressable
            onPress={() => setActiveFilter('food')}
            style={[styles.filterChip, activeFilter === 'food' && styles.filterChipActive]}
          >
            <Text style={[styles.filterText, activeFilter === 'food' && styles.filterTextActive]}>🍴 Ẩm thực</Text>
          </Pressable>
        </ScrollView>

        {/* Tour List */}
        <View style={styles.tourList}>
          {TOURS.map((tour) => (
            <View key={tour.id} style={styles.tourCard}>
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
                      <Text style={styles.durationText}>🕒 {tour.duration}</Text>
                    </View>
                    <Pressable style={styles.heartBtn}>
                      <Text style={styles.heartIcon}>❤️</Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <View style={styles.coverContainer}>
                  <Image source={{ uri: tour.coverImage }} style={styles.coverImage} />
                  <View style={styles.cardHeaderOverlay}>
                    <View style={styles.durationBadge}>
                      <Text style={styles.durationText}>🕒 {tour.duration}</Text>
                    </View>
                    <Pressable style={styles.heartBtn}>
                      <Text style={styles.heartIcon}>❤️</Text>
                    </Pressable>
                  </View>
                </View>
              )}

              {/* Card Body */}
              <View style={styles.cardBody}>
                <View style={styles.cardBodyTop}>
                  <View style={styles.titleCol}>
                    <Text style={styles.tourTitle}>{tour.title}</Text>
                    <Text style={styles.tourLocation}>📍 {tour.location}</Text>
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
                    <Text style={styles.statText}>🤍 {tour.likes}</Text>
                    <Text style={styles.statText}>🖨️ {tour.copies}</Text>
                  </View>
                </View>

                {/* Action button */}
                <Pressable style={styles.copyBtn}>
                  <Text style={styles.copyBtnText}>🖨️ Sao chép kế hoạch</Text>
                </Pressable>
              </View>
            </View>
          ))}
        </View>

        <View style={{ height: Spacing.xxl }} />
      </ScrollView>

      {/* FAB */}
      <Pressable style={styles.fab}>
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
    borderBottomWidth: 1,
    borderBottomColor: Colors.separator,
  },
  headerTitle: {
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
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
  },
  durationText: {
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Colors.textPrimary,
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
    height: 40,
    borderRadius: BorderRadius.md,
    borderWidth: 1.5,
    borderColor: Colors.blue500,
    alignItems: 'center',
    justifyContent: 'center',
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
