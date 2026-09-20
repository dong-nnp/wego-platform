import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams } from 'expo-router';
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
import { router } from '@/lib/navigation';
import BottomNavBar from '@/components/BottomNavBar';
import { BorderRadius, FontSize, Shadow, Spacing } from '@/lib/theme';
import {
  AI_SUGGESTION,
  INITIAL_TIMELINE_ITEMS,
  MEMBERS_DATA,
  PLAN_ACTIONS,
  PLAN_TABS,
} from './data';

export default function TripPlanDetailScreen() {
  const params = useLocalSearchParams<{
    destination?: string;
    tripName?: string;
    timeRange?: string;
    peopleCount?: string;
  }>();

  const destination = params.destination || 'Đà Lạt';
  const tripTitle = params.tripName || `${destination} Tour`;
  const timeRange = params.timeRange || '15/05 - 20/05/2027';

  const [activeTab, setActiveTab] = useState<typeof PLAN_TABS[number]>('Timeline');
  const [timelineItems, setTimelineItems] = useState(INITIAL_TIMELINE_ITEMS);
  const [aiAdded, setAiAdded] = useState(false);

  const handleActionPress = (actionId: string) => {
    if (actionId === 'edit') {
      router.push({
        pathname: '/trip-ai-chat' as any,
        params: {
          destination,
          days: '1',
          peopleCount: params.peopleCount || '4',
        },
      });
    } else if (actionId === 'share') {
      Alert.alert('Chia sẻ', `Link kế hoạch "${tripTitle}" đã được sao chép vào bộ nhớ tạm!`);
    } else if (actionId === 'pdf') {
      Alert.alert('Xuất PDF', `Đang tạo tệp PDF lịch trình "${tripTitle}"...`);
    }
  };

  const handleAddAiSuggestion = () => {
    if (aiAdded) return;
    const newItem = {
      id: 'tl-ai-' + Date.now(),
      time: '02:00 PM',
      title: 'Tham quan Chùa Linh Phước',
      location: 'Trại Mát, Phường 11, Đà Lạt',
      image: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=500&auto=format&fit=crop',
      status: 'pending' as const,
    };
    setTimelineItems((prev) => [...prev, newItem]);
    setAiAdded(true);
    Alert.alert('Thành công', 'Đã thêm "Chùa Linh Phước" vào lịch trình ngày 1!');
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

        <Text style={styles.headerTitle}>Chi tiết kế hoạch</Text>

        <Pressable
          style={styles.headerBtn}
          onPress={() => {
            Alert.alert('Tùy chọn', 'Quản lý kế hoạch du lịch', [
              { text: 'Lưu vào mục yêu thích' },
              { text: 'Xóa kế hoạch', style: 'destructive' },
              { text: 'Đóng', style: 'cancel' },
            ]);
          }}
          hitSlop={10}
        >
          <Ionicons name="ellipsis-vertical" size={22} color="#0058A8" />
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* 2. Hero Trip Banner Card */}
        <View style={styles.heroBanner}>
          <Image
            source={{
              uri: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800&auto=format&fit=crop',
            }}
            style={styles.heroImage}
          />
          <LinearGradient
            colors={['rgba(0,0,0,0.1)', 'rgba(0,0,0,0.75)']}
            style={styles.heroGradient}
          />

          <View style={styles.heroContent}>
            <View style={styles.heroDateRow}>
              <Ionicons name="calendar-outline" size={14} color="#FFFFFF" />
              <Text style={styles.heroDateText}>{timeRange}</Text>
            </View>

            <View style={styles.heroTitleRow}>
              <Text style={styles.heroTitle}>{tripTitle}</Text>
              <View style={styles.heroProgressBadge}>
                <Text style={styles.heroProgressText}>Đã hoàn thành 45%</Text>
              </View>
            </View>
          </View>
        </View>

        {/* 3. Three Quick Action Buttons */}
        <View style={styles.actionsRow}>
          {PLAN_ACTIONS.map((act) => (
            <Pressable
              key={act.id}
              style={styles.actionCard}
              onPress={() => handleActionPress(act.id)}
            >
              <View style={styles.actionIconCircle}>
                <Ionicons name={act.icon} size={18} color="#1E293B" />
              </View>
              <Text style={styles.actionCardLabel}>{act.label}</Text>
            </Pressable>
          ))}
        </View>

        {/* 4. Tabs Navigation */}
        <View style={styles.tabsContainer}>
          {PLAN_TABS.map((tab) => {
            const isActive = activeTab === tab;
            return (
              <Pressable
                key={tab}
                style={[styles.tabBtn, isActive && styles.tabBtnActive]}
                onPress={() => setActiveTab(tab)}
              >
                <Text
                  style={[styles.tabBtnText, isActive && styles.tabBtnTextActive]}
                >
                  {tab}
                </Text>
                {isActive && <View style={styles.tabIndicator} />}
              </Pressable>
            );
          })}
        </View>

        {/* 5. Section: Ngày 1: Thung Lũng Tình Yêu */}
        <View style={styles.dayHeaderSection}>
          <Text style={styles.daySectionTitle}>
            Ngày 1: Thung Lũng Tình Yêu
          </Text>
          <Pressable
            style={styles.changeDayBtn}
            onPress={() => Alert.alert('Đổi ngày', 'Chọn ngày bạn muốn xem lịch trình')}
          >
            <Text style={styles.changeDayText}>Thay đổi</Text>
            <Ionicons name="chevron-down" size={14} color="#0058A8" />
          </Pressable>
        </View>

        {/* 6. Timeline List */}
        <View style={styles.timelineSection}>
          {timelineItems.map((item, index) => {
            const isFirst = index === 0;
            return (
              <View key={item.id} style={styles.timelineRow}>
                {/* Timeline Track Node */}
                <View style={styles.timelineTrackCol}>
                  <View
                    style={[
                      styles.timelineNode,
                      isFirst ? styles.timelineNodeActive : styles.timelineNodeMuted,
                    ]}
                  />
                  <View style={styles.timelineLine} />
                </View>

                {/* Timeline Content */}
                <View style={styles.timelineContentCol}>
                  {/* Time Badge & Menu */}
                  <View style={styles.timelineHeaderRow}>
                    <View
                      style={[
                        styles.timelineTimeBadge,
                        isFirst
                          ? styles.timeBadgeActive
                          : styles.timeBadgeMuted,
                      ]}
                    >
                      <Text
                        style={[
                          styles.timelineTimeText,
                          isFirst
                            ? styles.timeTextActive
                            : styles.timeTextMuted,
                        ]}
                      >
                        {item.time}
                      </Text>
                    </View>

                    <Pressable
                      style={styles.itemMenuBtn}
                      onPress={() =>
                        Alert.alert('Thao tác', item.title, [
                          { text: 'Chỉnh sửa giờ' },
                          { text: 'Đổi địa điểm' },
                          { text: 'Xóa', style: 'destructive' },
                          { text: 'Đóng', style: 'cancel' },
                        ])
                      }
                      hitSlop={8}
                    >
                      <Ionicons
                        name="ellipsis-vertical"
                        size={16}
                        color="#94A3B8"
                      />
                    </Pressable>
                  </View>

                  {/* Activity Card */}
                  <View style={styles.activityCard}>
                    <Image
                      source={{ uri: item.image }}
                      style={styles.activityThumb}
                    />
                    <View style={styles.activityInfo}>
                      <Text style={styles.activityTitle} numberOfLines={2}>
                        {item.title}
                      </Text>
                      <View style={styles.locationRow}>
                        <Ionicons
                          name="location-outline"
                          size={13}
                          color="#64748B"
                        />
                        <Text style={styles.locationText} numberOfLines={1}>
                          {item.location}
                        </Text>
                      </View>
                    </View>
                  </View>
                </View>
              </View>
            );
          })}

          {/* AI Suggestion Card */}
          <View style={styles.timelineRow}>
            {/* Timeline Track Node */}
            <View style={styles.timelineTrackCol}>
              <View style={[styles.timelineNode, styles.timelineNodeTeal]} />
            </View>

            <View style={styles.timelineContentCol}>
              <View style={styles.aiSuggestionCard}>
                <View style={styles.aiCardHeader}>
                  <Ionicons name="sparkles-outline" size={15} color="#0058A8" />
                  <Text style={styles.aiCardTag}>{AI_SUGGESTION.tag}</Text>
                </View>

                <Text style={styles.aiCardContent}>
                  "{AI_SUGGESTION.content}"
                </Text>

                <Pressable
                  style={[
                    styles.aiAddBtn,
                    aiAdded && styles.aiAddBtnDone,
                  ]}
                  onPress={handleAddAiSuggestion}
                  disabled={aiAdded}
                >
                  <Text style={styles.aiAddBtnText}>
                    {aiAdded ? '✓ Đã thêm vào lịch trình' : AI_SUGGESTION.actionText}
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        </View>

        {/* 7. Section: Thành viên (4) */}
        <View style={styles.membersSection}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionHeading}>
              Thành viên ({MEMBERS_DATA.count})
            </Text>
            <Pressable
              style={styles.addMemberBtn}
              onPress={() => Alert.alert('Thêm thành viên', 'Nhập email hoặc số điện thoại bạn bè để mời tham gia')}
            >
              <Ionicons
                name="person-add-outline"
                size={19}
                color="#0058A8"
              />
            </Pressable>
          </View>

          <View style={styles.membersCard}>
            {/* Leader Row */}
            <View style={styles.leaderRow}>
              <Image
                source={{ uri: MEMBERS_DATA.leader.avatar }}
                style={styles.leaderAvatar}
              />
              <View style={styles.leaderInfo}>
                <Text style={styles.leaderName}>
                  {MEMBERS_DATA.leader.name}
                </Text>
                <Text style={styles.leaderRole}>
                  {MEMBERS_DATA.leader.role}
                </Text>
              </View>

              <Pressable
                style={styles.chatLeaderBtn}
                onPress={() => router.push('/trip-ai-chat' as any)}
                hitSlop={6}
              >
                <Ionicons
                  name="chatbubble-outline"
                  size={19}
                  color="#64748B"
                />
              </Pressable>
            </View>

            <View style={styles.memberDivider} />

            {/* Others Row */}
            <View style={styles.othersRow}>
              <View style={styles.avatarStack}>
                {MEMBERS_DATA.avatars.map((av, idx) => (
                  <Image
                    key={idx}
                    source={{ uri: av }}
                    style={[styles.stackedAvatar, { left: idx * 22 }]}
                  />
                ))}
                <View
                  style={[
                    styles.stackedAvatar,
                    styles.moreAvatarBadge,
                    { left: MEMBERS_DATA.avatars.length * 22 },
                  ]}
                >
                  <Text style={styles.moreAvatarText}>+1</Text>
                </View>
              </View>

              <Text style={styles.othersSummaryText} numberOfLines={1}>
                {MEMBERS_DATA.othersSummary}
              </Text>
            </View>
          </View>
        </View>

        <View style={{ height: Spacing.md }} />
      </ScrollView>

      {/* Bottom Navigation Bar */}
      <BottomNavBar activeTab="trip" />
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
    paddingVertical: Spacing.md,
    backgroundColor: 'transparent',
  },
  headerBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: FontSize.lg,
    fontWeight: '800',
    color: '#0058A8',
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.xxl,
  },

  // 2. Hero Banner Card
  heroBanner: {
    height: 180,
    borderRadius: 20,
    overflow: 'hidden',
    position: 'relative',
    marginTop: Spacing.xs,
    marginBottom: Spacing.md,
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  heroGradient: {
    ...StyleSheet.absoluteFill,
  },
  heroContent: {
    position: 'absolute',
    bottom: 14,
    left: 14,
    right: 14,
    gap: 6,
  },
  heroDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  heroDateText: {
    fontSize: FontSize.xs,
    color: '#FFFFFF',
    fontWeight: '500',
  },
  heroTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroTitle: {
    fontSize: FontSize.xl,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  heroProgressBadge: {
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  heroProgressText: {
    fontSize: 11,
    color: '#FFFFFF',
    fontWeight: '600',
  },

  // 3. Quick Action Buttons
  actionsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: Spacing.md,
  },
  actionCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 3,
    elevation: 1,
  },
  actionIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#E8F1FC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionCardLabel: {
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: '#334155',
  },

  // 4. Tabs
  tabsContainer: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    marginBottom: Spacing.md,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    position: 'relative',
  },
  tabBtnActive: {},
  tabBtnText: {
    fontSize: FontSize.sm,
    fontWeight: '500',
    color: '#64748B',
  },
  tabBtnTextActive: {
    color: '#0058A8',
    fontWeight: '700',
  },
  tabIndicator: {
    position: 'absolute',
    bottom: -1,
    height: 2.5,
    width: '80%',
    backgroundColor: '#0058A8',
    borderRadius: 2,
  },

  // 5. Day Header
  dayHeaderSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: Spacing.xs + 2,
  },
  daySectionTitle: {
    fontSize: FontSize.md,
    fontWeight: '800',
    color: '#0F172A',
  },
  changeDayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  changeDayText: {
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: '#0058A8',
  },

  // 6. Timeline
  timelineSection: {
    marginTop: Spacing.sm,
    gap: Spacing.sm,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  timelineTrackCol: {
    width: 24,
    alignItems: 'center',
  },
  timelineNode: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginTop: 4,
  },
  timelineNodeActive: {
    backgroundColor: '#0060A9',
  },
  timelineNodeMuted: {
    backgroundColor: '#CBD5E1',
  },
  timelineNodeTeal: {
    backgroundColor: '#0D9488',
  },
  timelineLine: {
    width: 1.5,
    backgroundColor: '#E2E8F0',
    flex: 1,
    marginTop: 4,
  },
  timelineContentCol: {
    flex: 1,
    paddingLeft: 8,
    gap: 8,
    paddingBottom: 14,
  },
  timelineHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  timelineTimeBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
  },
  timeBadgeActive: {
    backgroundColor: '#EBF3FE',
  },
  timeBadgeMuted: {
    backgroundColor: '#F1F5F9',
  },
  timelineTimeText: {
    fontSize: FontSize.xs,
    fontWeight: '700',
  },
  timeTextActive: {
    color: '#0052B4',
  },
  timeTextMuted: {
    color: '#64748B',
  },
  itemMenuBtn: {
    padding: 2,
  },
  activityCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 3,
    elevation: 1,
  },
  activityThumb: {
    width: 68,
    height: 68,
    borderRadius: 12,
  },
  activityInfo: {
    flex: 1,
    justifyContent: 'center',
    gap: 6,
  },
  activityTitle: {
    fontSize: FontSize.sm + 0.5,
    fontWeight: '700',
    color: '#0F172A',
    lineHeight: 19,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  locationText: {
    fontSize: FontSize.xs,
    color: '#64748B',
  },

  // AI Suggestion Card
  aiSuggestionCard: {
    backgroundColor: '#F0F6FF',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    gap: 10,
  },
  aiCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  aiCardTag: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0058A8',
  },
  aiCardContent: {
    fontSize: FontSize.xs + 1,
    color: '#334155',
    lineHeight: 19,
    fontStyle: 'italic',
  },
  aiAddBtn: {
    backgroundColor: '#0060A9',
    borderRadius: 12,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  aiAddBtnDone: {
    backgroundColor: '#16A34A',
  },
  aiAddBtnText: {
    fontSize: FontSize.xs + 1,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  // 7. Members Section
  membersSection: {
    marginTop: Spacing.md,
    gap: 10,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionHeading: {
    fontSize: FontSize.md,
    fontWeight: '800',
    color: '#0F172A',
  },
  addMemberBtn: {
    padding: 4,
  },
  membersCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  leaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  leaderAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  leaderInfo: {
    flex: 1,
    gap: 2,
  },
  leaderName: {
    fontSize: FontSize.base,
    fontWeight: '700',
    color: '#0F172A',
  },
  leaderRole: {
    fontSize: FontSize.xs,
    color: '#0058A8',
    fontWeight: '600',
  },
  chatLeaderBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  memberDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
  },
  othersRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarStack: {
    width: 105,
    height: 28,
    position: 'relative',
  },
  stackedAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    position: 'absolute',
  },
  moreAvatarBadge: {
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreAvatarText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
  },
  othersSummaryText: {
    fontSize: FontSize.xs,
    color: '#64748B',
    flex: 1,
  },
});
