import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from '@/lib/navigation';
import BottomNavBar from '@/components/BottomNavBar';
import { BorderRadius, FontSize, Spacing } from '@/lib/theme';
import {
  COST_BREAKDOWN_CATEGORIES,
  INITIAL_PROPOSAL_DAYS,
} from './data';

export default function AiProposalScreen() {
  const params = useLocalSearchParams<{
    destination?: string;
    peopleCount?: string;
    days?: string;
    budget?: string;
  }>();

  const destination = params.destination || 'Đà Lạt';
  const peopleCount = params.peopleCount || '2';
  const days = params.days || '1';
  const budget = params.budget || '1.200.000đ';

  const [showCostModal, setShowCostModal] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [isMapExpanded, setIsMapExpanded] = useState(false);

  const handleEditWithAi = () => {
    router.push({
      pathname: '/trip-ai-chat' as any,
      params: {
        destination,
        peopleCount,
        days,
        budget: typeof budget === 'string' && !budget.includes('đ') ? `${budget} triệu VNĐ` : budget,
      },
    });
  };

  const handleAgreePlan = () => {
    router.push({
      pathname: '/trip-plan-detail' as any,
      params: {
        destination,
        tripName: `${destination} Tour`,
        timeRange: '15/05 - 20/05/2027',
        peopleCount,
      },
    });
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

        <Text style={styles.headerTitle}>{destination}</Text>

        <Pressable
          style={styles.headerBtn}
          onPress={() => {
            Alert.alert('Tùy chọn', 'Bạn có thể xuất PDF hoặc chia sẻ lịch trình này.', [
              { text: 'Chia sẻ', onPress: () => Alert.alert('Đã chia sẻ link lịch trình!') },
              { text: 'Lưu nháp' },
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
        {/* 2. Map Route Banner Card */}
        <View style={[styles.mapCard, isMapExpanded && styles.mapCardExpanded]}>
          {/* Decorative Map Graphic */}
          <View style={styles.mapGraphicContainer}>
            <View style={styles.routeCurveWrapper}>
              {/* Dashed curved arc */}
              <View style={styles.dashedCurve} />

              {/* Waypoint 1 */}
              <View style={[styles.waypointDot, styles.waypoint1]}>
                <View style={styles.waypointInner} />
              </View>

              {/* Waypoint 2 (Apex) */}
              <View style={[styles.waypointDot, styles.waypoint2]}>
                <View style={styles.waypointInner} />
              </View>

              {/* Waypoint 3 */}
              <View style={[styles.waypointDot, styles.waypoint3]}>
                <View style={styles.waypointInner} />
              </View>
            </View>
          </View>

          {/* Badge Lộ trình: Trung tâm Đà Lạt */}
          <View style={styles.mapBadge}>
            <Ionicons name="map-outline" size={15} color="#0058A8" />
            <Text style={styles.mapBadgeText}>
              Lộ trình: Trung tâm {destination}
            </Text>
          </View>

          {/* Expand Button */}
          <Pressable
            style={styles.mapExpandBtn}
            onPress={() => setIsMapExpanded(!isMapExpanded)}
            hitSlop={8}
          >
            <Ionicons
              name={isMapExpanded ? 'contract-outline' : 'scan-outline'}
              size={18}
              color="#0058A8"
            />
          </Pressable>
        </View>

        {/* 3. Title & AI Edit Button Row */}
        <View style={styles.titleSection}>
          <View style={styles.titleLeft}>
            <Text style={styles.tripTitle}>Khám phá {destination}</Text>
            <Text style={styles.tripSubtitle}>
              {days} ngày • {peopleCount} người
            </Text>
          </View>

          <Pressable
            style={styles.aiEditBtn}
            onPress={handleEditWithAi}
          >
            <Ionicons name="sparkles" size={14} color="#0060A9" />
            <Text style={styles.aiEditBtnText}>Chỉnh sửa bằng AI</Text>
          </Pressable>
        </View>

        {/* 4. Timeline Itinerary */}
        <View style={styles.timelineSection}>
          {INITIAL_PROPOSAL_DAYS.map((day) => {
            const isDay1 = day.dayNumber === 1;
            return (
              <View key={day.dayNumber} style={styles.dayGroup}>
                {/* Day Header */}
                <View style={styles.dayHeaderRow}>
                  <View
                    style={[
                      styles.dayBadge,
                      isDay1 ? styles.dayBadgeActive : styles.dayBadgeLight,
                    ]}
                  >
                    <Text
                      style={
                        isDay1
                          ? styles.dayBadgeTextActive
                          : styles.dayBadgeTextLight
                      }
                    >
                      {day.dayNumber}
                    </Text>
                  </View>
                  <Text style={styles.dayTitle}>{day.dayTitle}</Text>
                </View>

                {/* Day Activities */}
                <View style={styles.dayBodyRow}>
                  <View style={styles.timelineTrackContainer}>
                    <View style={styles.timelineLine} />
                  </View>

                  <View style={styles.activitiesContainer}>
                    {day.activities.map((act) => (
                      <View key={act.id} style={styles.activityItemWrapper}>
                        {/* Timeline Dot */}
                        <View
                          style={[
                            styles.timelineDot,
                            !isDay1 && styles.timelineDotMuted,
                          ]}
                        />

                        {/* Activity Card */}
                        <View style={styles.activityCard}>
                          <View style={styles.cardHeaderRow}>
                            <View style={styles.timeBadge}>
                              <Text style={styles.timeBadgeText}>{act.time}</Text>
                            </View>

                            {act.tag && (
                              <View
                                style={[
                                  styles.tagBadge,
                                  act.tag.type === 'ai'
                                    ? styles.aiTagBadge
                                    : styles.saveTagBadge,
                                ]}
                              >
                                {act.tag.icon && (
                                  <Ionicons
                                    name={act.tag.icon}
                                    size={11}
                                    color="#0D9488"
                                  />
                                )}
                                <Text style={styles.tagBadgeText}>
                                  {act.tag.text}
                                </Text>
                              </View>
                            )}
                          </View>

                          <Text style={styles.activityTitle}>{act.title}</Text>
                          <Text style={styles.activityDesc}>
                            {act.description}
                          </Text>

                          {act.tip && (
                            <View style={styles.tipBox}>
                              <Ionicons
                                name="information-circle-outline"
                                size={15}
                                color="#475569"
                              />
                              <Text style={styles.tipText}>{act.tip}</Text>
                            </View>
                          )}
                        </View>
                      </View>
                    ))}
                  </View>
                </View>
              </View>
            );
          })}
        </View>

        {/* 5. Estimated Cost Summary Card */}
        <View style={styles.costCard}>
          <View style={styles.costHeaderRow}>
            <Text style={styles.costLabel}>Tổng chi phí dự kiến</Text>
            <Ionicons name="card-outline" size={20} color="#FFFFFF" />
          </View>

          <View style={styles.costBottomRow}>
            <View style={styles.costAmountGroup}>
              <Text style={styles.costAmount}>~1.200.000đ</Text>
              <Text style={styles.costSub}>
                Chi phí cho {days} ngày tại {destination}
              </Text>
            </View>

            <Pressable
              style={styles.detailBtn}
              onPress={() => setShowCostModal(true)}
            >
              <Text style={styles.detailBtnText}>Chi tiết</Text>
            </Pressable>
          </View>
        </View>

        {/* 6. Primary Action Button */}
        <Pressable
          style={styles.agreeBtn}
          onPress={handleAgreePlan}
        >
          <Text style={styles.agreeBtnText}>Đồng ý với kế hoạch</Text>
        </Pressable>

        <View style={{ height: Spacing.md }} />
      </ScrollView>

      {/* Bottom Navigation Bar */}
      <BottomNavBar activeTab="trip" />

      {/* Cost Detail Modal (with simple monochrome black-and-white outline icons) */}
      <Modal
        visible={showCostModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowCostModal(false)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setShowCostModal(false)}
        >
          <View style={styles.costModalBox}>
            <Text style={styles.costModalTitle}>Bảng chi phí dự kiến</Text>
            <Text style={styles.costModalSub}>
              Tính toán tự động dựa trên {peopleCount} người tại {destination}
            </Text>

            <View style={styles.costBreakdownList}>
              {COST_BREAKDOWN_CATEGORIES.map((cat) => (
                <View key={cat.id} style={styles.breakdownItem}>
                  <View style={styles.breakdownLeft}>
                    <Ionicons name={cat.icon} size={18} color="#1E293B" />
                    <Text style={styles.breakdownName}>{cat.name}</Text>
                  </View>
                  <Text style={styles.breakdownPrice}>{cat.amount}</Text>
                </View>
              ))}

              <View style={styles.breakdownTotal}>
                <Text style={styles.breakdownTotalLabel}>Tổng cộng</Text>
                <Text style={styles.breakdownTotalValue}>~1.200.000đ</Text>
              </View>
            </View>

            <Pressable
              style={styles.modalCloseBtn}
              onPress={() => setShowCostModal(false)}
            >
              <Text style={styles.modalCloseBtnText}>Đã hiểu</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>

      {/* Success Confirmation Modal */}
      <Modal
        visible={showSuccessModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowSuccessModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.successModalBox}>
            <View style={styles.successIconCircle}>
              <Ionicons name="checkmark-sharp" size={32} color="#FFFFFF" />
            </View>
            <Text style={styles.successTitle}>Kế hoạch đã được lưu!</Text>
            <Text style={styles.successSub}>
              Lịch trình khám phá {destination} của bạn đã sẵn sàng. Bạn có thể
              xem lại và chia sẻ bất kỳ lúc nào trong mục Chuyến đi.
            </Text>

            <Pressable
              style={styles.successBtn}
              onPress={() => {
                setShowSuccessModal(false);
                router.push({
                  pathname: '/trip-plan-detail' as any,
                  params: {
                    destination,
                    tripName: `${destination} Tour`,
                    timeRange: '15/05 - 20/05/2027',
                    peopleCount,
                  },
                });
              }}
            >
              <Text style={styles.successBtnText}>Xem chi tiết kế hoạch</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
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
    fontSize: FontSize.lg + 2,
    fontWeight: '800',
    color: '#0058A8',
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.xxl,
  },

  // 2. Map Route Banner
  mapCard: {
    height: 180,
    backgroundColor: '#DCEBFC',
    borderRadius: 22,
    position: 'relative',
    overflow: 'hidden',
    marginTop: Spacing.xs,
    marginBottom: Spacing.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  mapCardExpanded: {
    height: 260,
  },
  mapGraphicContainer: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
  },
  routeCurveWrapper: {
    width: 220,
    height: 90,
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  dashedCurve: {
    width: 200,
    height: 100,
    borderTopWidth: 2.5,
    borderColor: '#7FAAE3',
    borderStyle: 'dashed',
    borderRadius: 100,
    position: 'absolute',
    top: 20,
  },
  waypointDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.7)',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'absolute',
  },
  waypointInner: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#0052B4',
  },
  waypoint1: {
    left: 8,
    top: 52,
  },
  waypoint2: {
    left: 100,
    top: 10,
  },
  waypoint3: {
    right: 8,
    top: 68,
  },
  mapBadge: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  mapBadgeText: {
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: '#00467F',
  },
  mapExpandBtn: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },

  // 3. Title Section
  titleSection: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginVertical: Spacing.sm,
  },
  titleLeft: {
    flex: 1,
    gap: 3,
  },
  tripTitle: {
    fontSize: FontSize.xl - 2,
    fontWeight: '800',
    color: '#0F172A',
  },
  tripSubtitle: {
    fontSize: FontSize.sm,
    color: '#64748B',
    fontWeight: '500',
  },
  aiEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#0060A9',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  aiEditBtnText: {
    fontSize: FontSize.xs + 0.5,
    fontWeight: '700',
    color: '#0060A9',
  },

  // 4. Timeline
  timelineSection: {
    marginTop: Spacing.md,
    gap: Spacing.md,
  },
  dayGroup: {
    gap: 8,
  },
  dayHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  dayBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayBadgeActive: {
    backgroundColor: '#0052B4',
  },
  dayBadgeLight: {
    backgroundColor: '#DCEBFC',
  },
  dayBadgeTextActive: {
    color: '#FFFFFF',
    fontSize: FontSize.base,
    fontWeight: '800',
  },
  dayBadgeTextLight: {
    color: '#0052B4',
    fontSize: FontSize.base,
    fontWeight: '800',
  },
  dayTitle: {
    fontSize: FontSize.md,
    fontWeight: '800',
    color: '#0F172A',
  },
  dayBodyRow: {
    flexDirection: 'row',
  },
  timelineTrackContainer: {
    width: 32,
    alignItems: 'center',
  },
  timelineLine: {
    width: 1.5,
    backgroundColor: '#CBD5E1',
    flex: 1,
    marginTop: 4,
  },
  activitiesContainer: {
    flex: 1,
    gap: 14,
    paddingLeft: 4,
  },
  activityItemWrapper: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    position: 'relative',
  },
  timelineDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#0052B4',
    position: 'absolute',
    left: -20,
    top: 16,
  },
  timelineDotMuted: {
    backgroundColor: '#64748B',
  },
  activityCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  timeBadge: {
    backgroundColor: '#EBF3FE',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  timeBadgeText: {
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: '#0052B4',
  },
  tagBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  aiTagBadge: {
    backgroundColor: '#E6F9F5',
  },
  saveTagBadge: {
    backgroundColor: '#E6F9F5',
  },
  tagBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#0D9488',
  },
  activityTitle: {
    fontSize: FontSize.sm + 1.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  activityDesc: {
    fontSize: FontSize.xs + 1.5,
    color: '#475569',
    lineHeight: 20,
  },
  tipBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    marginTop: 2,
  },
  tipText: {
    fontSize: FontSize.xs,
    color: '#475569',
    flex: 1,
    lineHeight: 16,
  },

  // 5. Cost Summary Card
  costCard: {
    backgroundColor: '#004F9E',
    borderRadius: 20,
    padding: 18,
    marginTop: Spacing.lg,
    gap: 12,
    shadowColor: '#004F9E',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 6,
  },
  costHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  costLabel: {
    fontSize: FontSize.sm + 1,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  costBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  costAmountGroup: {
    gap: 2,
  },
  costAmount: {
    fontSize: FontSize.xxl - 4,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  costSub: {
    fontSize: FontSize.xs,
    color: '#DCEBFC',
  },
  detailBtn: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
  detailBtnText: {
    fontSize: FontSize.xs + 1,
    fontWeight: '700',
    color: '#004F9E',
  },

  // 6. Primary Action Button
  agreeBtn: {
    backgroundColor: '#0060A9',
    borderRadius: BorderRadius.md,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.md,
    shadowColor: '#0060A9',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 5,
  },
  agreeBtnText: {
    fontSize: FontSize.base,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Cost Modal Box with monochrome icons
  costModalBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    margin: Spacing.lg,
    padding: Spacing.lg,
    gap: Spacing.md,
    alignSelf: 'center',
    width: '90%',
  },
  costModalTitle: {
    fontSize: FontSize.md + 1,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  costModalSub: {
    fontSize: FontSize.xs,
    color: '#64748B',
    textAlign: 'center',
  },
  costBreakdownList: {
    gap: 12,
    paddingVertical: 6,
  },
  breakdownItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  breakdownLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  breakdownName: {
    fontSize: FontSize.sm,
    color: '#1E293B',
    fontWeight: '500',
  },
  breakdownPrice: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: '#0F172A',
  },
  breakdownTotal: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingTop: 12,
    marginTop: 6,
  },
  breakdownTotalLabel: {
    fontSize: FontSize.base,
    fontWeight: '800',
    color: '#0F172A',
  },
  breakdownTotalValue: {
    fontSize: FontSize.base,
    fontWeight: '800',
    color: '#0060A9',
  },
  modalCloseBtn: {
    backgroundColor: '#F1F5F9',
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  modalCloseBtnText: {
    color: '#1E293B',
    fontSize: FontSize.sm + 1,
    fontWeight: '700',
  },

  // Success Modal
  successModalBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    margin: Spacing.lg,
    padding: Spacing.xl,
    gap: Spacing.md,
    alignItems: 'center',
    alignSelf: 'center',
    width: '88%',
  },
  successIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#16A34A',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  successTitle: {
    fontSize: FontSize.lg,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  successSub: {
    fontSize: FontSize.sm,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 20,
  },
  successBtn: {
    backgroundColor: '#0060A9',
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    marginTop: 6,
  },
  successBtnText: {
    color: '#FFFFFF',
    fontSize: FontSize.base,
    fontWeight: '700',
  },
});
