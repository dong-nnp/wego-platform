import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from '@/lib/navigation';
import BottomNavBar from '@/components/BottomNavBar';
import { FontSize, Spacing } from '@/lib/theme';
import { DAY_SCHEDULES, DEFAULT_COMMUNITY_TOUR } from './data';

export default function CommunityPlanDetailScreen() {
  const params = useLocalSearchParams<{
    title?: string;
    author?: string;
    duration?: string;
    budget?: string;
    likes?: string;
    image?: string;
  }>();

  const tourTitle = params.title || DEFAULT_COMMUNITY_TOUR.title;
  const authorName = params.author || DEFAULT_COMMUNITY_TOUR.author.name;
  const duration = params.duration || DEFAULT_COMMUNITY_TOUR.duration;
  const budget = params.budget || DEFAULT_COMMUNITY_TOUR.budget;
  const likesCount = params.likes || DEFAULT_COMMUNITY_TOUR.likesCount;
  const heroImage = params.image || DEFAULT_COMMUNITY_TOUR.heroImage;
  const authorAvatar = DEFAULT_COMMUNITY_TOUR.author.avatar;

  const [isSaved, setIsSaved] = useState(false);

  const handleSavePlan = () => {
    setIsSaved((prev) => {
      const next = !prev;
      Alert.alert(
        next ? 'Đã lưu kế hoạch' : 'Đã bỏ lưu',
        next
          ? `Kế hoạch "${tourTitle}" đã được lưu vào danh sách của bạn!`
          : `Đã gỡ kế hoạch "${tourTitle}" khỏi danh sách lưu.`
      );
      return next;
    });
  };

  const handleShare = async () => {
    try {
      await Share.share({
        message: `Khám phá kế hoạch du lịch "${tourTitle}" bởi ${authorName} trên WEGO! https://wego.app/plans/dalat-tour`,
        title: tourTitle,
      });
    } catch {
      Alert.alert('Chia sẻ', 'Link kế hoạch đã được sao chép vào bộ nhớ tạm!');
    }
  };

  const handleOpenMap = () => {
    Alert.alert('Bản đồ lịch trình', `Hiển thị các toạ độ check-in của ${tourTitle} trên bản đồ vệ tinh WEGO.`);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      {/* 1. Header */}
      <View style={styles.header}>
        <Pressable
          style={styles.headerBtn}
          onPress={() => router.back()}
          hitSlop={10}
        >
          <Ionicons name="arrow-back" size={24} color="#0058A8" />
        </Pressable>

        <Text style={styles.headerBrandTitle}>WEGO</Text>

        <Pressable
          style={styles.headerBtn}
          onPress={() => {
            Alert.alert('Tùy chọn', 'Quản lý lịch trình cộng đồng', [
              { text: isSaved ? 'Bỏ lưu kế hoạch' : 'Lưu kế hoạch', onPress: handleSavePlan },
              { text: 'Chia sẻ lịch trình', onPress: handleShare },
              { text: 'Báo cáo vi phạm', style: 'destructive' },
              { text: 'Đóng', style: 'cancel' },
            ]);
          }}
          hitSlop={10}
        >
          <Ionicons name="ellipsis-vertical" size={22} color="#0058A8" />
        </Pressable>
      </View>

      {/* Main Scroll Content */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* 2. Hero Banner Image */}
        <View style={styles.heroBanner}>
          <Image
            source={{
              uri: heroImage,
            }}
            style={styles.heroImage}
            resizeMode="cover"
          />

          <LinearGradient
            colors={['transparent', 'rgba(0,0,0,0.2)', 'rgba(0,0,0,0.75)']}
            style={styles.heroGradient}
          />

          {/* Tour Title & Creator overlay */}
          <View style={styles.heroInfoOverlay}>
            <Text style={styles.heroTitle}>{tourTitle}</Text>
            <View style={styles.creatorRow}>
              <Image
                source={{
                  uri: authorAvatar,
                }}
                style={styles.creatorAvatar}
              />
              <View style={styles.creatorInfo}>
                <Text style={styles.creatorName}>{authorName}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* 3. Floating Stats Card */}
        <View style={styles.statsCardWrapper}>
          <View style={styles.statsCard}>
            {/* Duration Col */}
            <View style={styles.statCol}>
              <Ionicons name="calendar-outline" size={20} color="#0066CC" />
              <Text style={styles.statText}>{duration}</Text>
            </View>

            <View style={styles.statDivider} />

            {/* Budget Col */}
            <View style={styles.statCol}>
              <Ionicons name="cash-outline" size={20} color="#0066CC" />
              <Text style={styles.statText}>{budget}</Text>
            </View>

            <View style={styles.statDivider} />

            {/* Likes Col */}
            <View style={styles.statCol}>
              <Ionicons name="heart" size={20} color="#EF4444" />
              <Text style={styles.statText}>{likesCount}</Text>
            </View>
          </View>
        </View>

        {/* 4. Section Heading: Lịch trình chi tiết & Xem bản đồ */}
        <View style={styles.scheduleHeaderRow}>
          <Text style={styles.scheduleHeading}>Lịch trình chi tiết</Text>
          <Pressable onPress={handleOpenMap} hitSlop={8}>
            <Text style={styles.viewMapLink}>Xem bản đồ</Text>
          </Pressable>
        </View>

        {/* 5. Day Schedules Timeline */}
        {DAY_SCHEDULES.map((day) => (
          <View key={day.dayNumber} style={styles.dayBlock}>
            {/* Day Badge & Title */}
            <View style={styles.dayBadgeRow}>
              <View style={day.dayNumber === 1 ? styles.day1Badge : styles.day2Badge}>
                <Text style={day.dayNumber === 1 ? styles.day1BadgeText : styles.day2BadgeText}>
                  {day.dayNumber}
                </Text>
              </View>
              <Text style={styles.dayTitle}>{day.title}</Text>
            </View>

            {/* Timeline Items Container */}
            <View style={styles.timelineItemsContainer}>
              {/* Vertical Line */}
              <View style={day.isDashed ? styles.day2DashedLine : styles.day1SolidLine} />

              <View style={styles.cardsCol}>
                {day.activities.map((activity) => (
                  <View key={activity.id} style={styles.activityCard}>
                    {activity.image ? (
                      <Image
                        source={{ uri: activity.image }}
                        style={styles.activityThumb}
                      />
                    ) : activity.icon ? (
                      <View style={styles.activityIconSquare}>
                        <Ionicons name={activity.icon} size={24} color="#0066CC" />
                      </View>
                    ) : null}

                    <View style={styles.activityDetails}>
                      {activity.timeTag ? (
                        <Text style={styles.activityTimeTag}>{activity.timeTag}</Text>
                      ) : null}
                      <Text style={styles.activityName}>{activity.name}</Text>
                      <Text style={styles.activityDesc}>{activity.description}</Text>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          </View>
        ))}

        {/* 6. Note Card */}
        <View style={styles.noteCard}>
          <View style={styles.noteHeaderRow}>
            <Ionicons name="bulb-outline" size={18} color="#0066CC" />
            <Text style={styles.noteTitle}>Lưu ý từ {authorName}</Text>
          </View>
          <Text style={styles.noteBody}>{DEFAULT_COMMUNITY_TOUR.note}</Text>
        </View>

        <View style={{ height: Spacing.md }} />
      </ScrollView>

      {/* 8. Bottom Action Floating Buttons Bar */}
      <View style={styles.bottomBar}>
        <Pressable
          style={[styles.saveBtn, isSaved && styles.savedActiveBtn]}
          onPress={handleSavePlan}
        >
          <Ionicons
            name={isSaved ? 'bookmark' : 'bookmark-outline'}
            size={18}
            color="#FFFFFF"
          />
          <Text style={styles.saveBtnText}>
            {isSaved ? 'Đã lưu kế hoạch' : 'Lưu kế hoạch này'}
          </Text>
        </Pressable>

        <Pressable style={styles.shareBtn} onPress={handleShare}>
          <Ionicons name="share-social-outline" size={20} color="#0066CC" />
        </Pressable>
      </View>

      {/* 9. Bottom Navigation Bar */}
      <BottomNavBar activeTab="community" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md - 2,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerBtn: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBrandTitle: {
    fontSize: 21,
    fontWeight: '900',
    color: '#0058A8',
    letterSpacing: 0.8,
  },
  scrollContent: {
    paddingBottom: Spacing.md,
  },

  // 2. Hero Banner
  heroBanner: {
    height: 270,
    position: 'relative',
    backgroundColor: '#0F172A',
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  heroGradient: {
    ...StyleSheet.absoluteFill,
  },
  heroInfoOverlay: {
    position: 'absolute',
    bottom: 40,
    left: Spacing.lg,
    right: Spacing.lg,
    gap: 8,
  },
  heroTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
    textShadowColor: 'rgba(0, 0, 0, 0.4)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  creatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  creatorAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  creatorInfo: {
    gap: 1,
  },
  creatorName: {
    fontSize: FontSize.sm + 1,
    fontWeight: '700',
    color: '#FFFFFF',
    textShadowColor: 'rgba(0, 0, 0, 0.4)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },

  // 3. Floating Stats Card
  statsCardWrapper: {
    paddingHorizontal: Spacing.lg,
    marginTop: -28,
  },
  statsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 4,
  },
  statCol: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  statDivider: {
    width: 1,
    height: 28,
    backgroundColor: '#E2E8F0',
  },
  statText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#1E293B',
  },

  // 4. Schedule Header Row
  scheduleHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    marginTop: 22,
    marginBottom: 14,
  },
  scheduleHeading: {
    fontSize: FontSize.base,
    fontWeight: '800',
    color: '#0058A8',
  },
  viewMapLink: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: '#0066CC',
  },

  // 5 & 6. Day Timelines
  dayBlock: {
    paddingHorizontal: Spacing.lg,
    marginBottom: 10,
  },
  dayBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  day1Badge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#0058A8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  day1BadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  day2Badge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  day2BadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0066CC',
  },
  dayTitle: {
    fontSize: FontSize.base - 1,
    fontWeight: '700',
    color: '#0F172A',
  },
  timelineItemsContainer: {
    position: 'relative',
    paddingLeft: 11,
  },
  day1SolidLine: {
    position: 'absolute',
    left: 10,
    top: 0,
    bottom: 14,
    width: 2,
    backgroundColor: '#BFDBFE',
  },
  day2DashedLine: {
    position: 'absolute',
    left: 10,
    top: 0,
    bottom: 14,
    width: 1.5,
    borderWidth: 1,
    borderColor: '#93C5FD',
    borderStyle: 'dashed',
  },
  cardsCol: {
    paddingLeft: 14,
    gap: 10,
  },
  activityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  activityThumb: {
    width: 76,
    height: 76,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
  },
  activityIconSquare: {
    width: 50,
    height: 50,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityDetails: {
    flex: 1,
    gap: 2,
  },
  activityTimeTag: {
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: '#0066CC',
    letterSpacing: 0.2,
  },
  activityName: {
    fontSize: FontSize.sm + 1,
    fontWeight: '700',
    color: '#0F172A',
  },
  activityDesc: {
    fontSize: FontSize.xs,
    color: '#64748B',
    lineHeight: 16,
    marginTop: 2,
  },

  // 7. Note Card
  noteCard: {
    backgroundColor: '#EFF6FF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#DBEAFE',
    marginHorizontal: Spacing.lg,
    marginTop: 8,
    padding: 14,
    gap: 6,
  },
  noteHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  noteTitle: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: '#0058A8',
  },
  noteBody: {
    fontSize: FontSize.xs + 1,
    fontStyle: 'italic',
    color: '#475569',
    lineHeight: 19,
  },

  // 8. Bottom Floating Action Buttons Bar
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 12,
  },
  saveBtn: {
    flex: 1,
    height: 48,
    borderRadius: 16,
    backgroundColor: '#0066CC',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  savedActiveBtn: {
    backgroundColor: '#059669',
  },
  saveBtnText: {
    fontSize: FontSize.base,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  shareBtn: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
