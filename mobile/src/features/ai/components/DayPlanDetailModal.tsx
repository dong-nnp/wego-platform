import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  ScrollView,
  Pressable,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { DayPlanOption, DayPlanPlaceItem } from '@/lib/types/api.types';
import { SmartImage } from '@/components/SmartImage';
import { FontSize, Spacing } from '@/lib/theme';

interface DayPlanDetailModalProps {
  visible: boolean;
  option: DayPlanOption | null;
  onClose: () => void;
  onApply: (option: DayPlanOption) => void;
  isApplying?: boolean;
  isApplied?: boolean;
  isExpired?: boolean;
  onPlacePress?: (place: DayPlanPlaceItem) => void;
}

export function DayPlanDetailModal({
  visible,
  option,
  onClose,
  onApply,
  isApplying = false,
  isApplied = false,
  isExpired = false,
  onPlacePress,
}: DayPlanDetailModalProps) {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  if (!option) return null;
  const isDisabled = isApplying || isApplied || isExpired;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.safeArea}>
        {/* Header */}
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <View style={styles.headerBadgeRow}>
              <View style={styles.dayBadge}>
                <Text style={styles.dayBadgeText}>Ngày {option.dayNumber}</Text>
              </View>
              {option.paceBadge ? (
                <View style={styles.paceBadge}>
                  <Text style={styles.paceBadgeText}>{option.paceBadge}</Text>
                </View>
              ) : null}
            </View>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {option.title}
            </Text>
            <Text style={styles.headerSubtitle}>
              {option.places.length} địa điểm • Toàn bộ ngày
            </Text>
          </View>

          <Pressable style={styles.closeBtn} onPress={onClose}>
            <Ionicons name="close" size={22} color={themeColor('#0F172A')} />
          </Pressable>
        </View>

        {/* Content list */}
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {option.places.map((place, idx) => (
            <Pressable
              key={idx}
              style={({ pressed }) => [
                styles.placeCard,
                pressed && onPlacePress && { opacity: 0.85 },
              ]}
              onPress={() => onPlacePress?.(place)}
              disabled={!onPlacePress}
            >
              {/* Timeline Header: Time + Order */}
              <View style={styles.timelineRow}>
                <View style={styles.timeChip}>
                  <Ionicons name="time-outline" size={12} color={themeColor('#0284C7')} />
                  <Text style={styles.timeChipText}>
                    {place.startTime} – {place.endTime}
                  </Text>
                  <Text style={styles.durationText}>({place.duration}p)</Text>
                </View>

                {place.mealType ? (
                  <View style={styles.mealChip}>
                    <Text style={styles.mealChipText}>{place.mealType.toUpperCase()}</Text>
                  </View>
                ) : null}
              </View>

              {/* Main Place Row: Image + Details */}
              <View style={styles.placeBody}>
                <SmartImage
                  source={place.photoUrl ? { uri: place.photoUrl } : null}
                  categoryInfo={{
                    name: place.placeName,
                    mealType: place.mealType,
                  }}
                  style={styles.placeImage}
                  resizeMode="cover"
                  showIllustrationBadge={true}
                  badgePosition="top-left"
                />

                <View style={styles.placeInfo}>
                  <Text style={styles.placeName} numberOfLines={1}>
                    {place.placeName}
                  </Text>

                  {/* Verification Badge */}
                  <View style={styles.metaRow}>
                    {place.isVerified ? (
                      <View style={styles.verifiedBadge}>
                        <Ionicons name="checkmark-circle" size={11} color={themeColor('#059669')} />
                        <Text style={styles.verifiedText}>Đã xác minh</Text>
                      </View>
                    ) : (
                      <View style={styles.unverifiedBadge}>
                        <Ionicons
                          name="alert-circle-outline"
                          size={11}
                          color={themeColor('#D97706')}
                        />
                        <Text style={styles.unverifiedText}>Điểm đề xuất</Text>
                      </View>
                    )}

                    {/* WEGO Rating only */}
                    {place.wegoReviewCount > 0 ? (
                      <View style={styles.ratingBadge}>
                        <Ionicons name="star" size={11} color={themeColor('#EAB308')} />
                        <Text style={styles.ratingText}>
                          {place.wegoRating?.toFixed(1)} ({place.wegoReviewCount} WEGO)
                        </Text>
                      </View>
                    ) : (
                      <Text style={styles.noRatingText}>Chưa có đánh giá WEGO</Text>
                    )}
                  </View>

                  {/* Address if available */}
                  {place.address ? (
                    <View style={styles.addressRow}>
                      <Ionicons name="location-outline" size={11} color={themeColor('#64748B')} />
                      <Text style={styles.addressText} numberOfLines={1}>
                        {place.address}
                      </Text>
                    </View>
                  ) : null}

                  {/* Description */}
                  {place.description ? (
                    <Text style={styles.descriptionText} numberOfLines={2}>
                      {place.description}
                    </Text>
                  ) : null}
                </View>
              </View>
            </Pressable>
          ))}
        </ScrollView>

        {/* Footer */}
        <View style={styles.footer}>
          <Text style={styles.footerNotice}>
            {isApplied
              ? 'Phương án này đã được áp dụng vào lịch trình chuyến đi của bạn.'
              : isExpired
                ? 'Phương án này đã hết hiệu lực. Muốn thử phương án mới, vui lòng chat yêu cầu mới.'
                : `Áp dụng sẽ thay thế toàn bộ lịch trình Ngày ${option.dayNumber} và trừ 1 lượt sửa AI.`}
          </Text>

          <Pressable
            style={({ pressed }) => [
              styles.applyFullBtn,
              pressed && !isDisabled && { opacity: 0.9 },
              isApplied && { backgroundColor: themeColor('#059669', 'background') },
              isExpired && { backgroundColor: themeColor('#94A3B8', 'background') },
              isDisabled && !isApplied && !isExpired && { opacity: 0.6 },
            ]}
            onPress={() => !isDisabled && onApply(option)}
            disabled={isDisabled}
          >
            {isApplying ? (
              <ActivityIndicator color={themeColor('#FFFFFF')} size="small" />
            ) : isApplied ? (
              <>
                <Ionicons name="checkmark-circle" size={18} color={themeColor('#FFFFFF')} />
                <Text style={styles.applyFullBtnText}>✓ Đã áp dụng vào lịch trình</Text>
              </>
            ) : isExpired ? (
              <>
                <Ionicons name="ban-outline" size={18} color={themeColor('#FFFFFF')} />
                <Text style={styles.applyFullBtnText}>Phương án đã hết hiệu lực</Text>
              </>
            ) : (
              <>
                <Ionicons name="checkmark-done" size={18} color={themeColor('#FFFFFF')} />
                <Text style={styles.applyFullBtnText}>
                  Áp dụng toàn bộ phương án cho Ngày {option.dayNumber}
                </Text>
              </>
            )}
          </Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const baseStyles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 4,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  headerBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  dayBadge: {
    backgroundColor: '#0052B4',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  dayBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  paceBadge: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  paceBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#0284C7',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.md,
    gap: 12,
  },
  placeCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: Spacing.sm + 4,
    gap: 8,
  },
  timelineRow: {
    gap: 6,
    flexWrap: 'wrap',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  timeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F0F9FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  timeChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0284C7',
  },
  durationText: {
    fontSize: 11,
    color: '#64748B',
  },
  mealChip: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  mealChipText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#B45309',
  },
  placeBody: {
    flexDirection: 'row',
    gap: 10,
  },
  placeImage: {
    width: 80,
    height: 80,
    borderRadius: 10,
    backgroundColor: '#E2E8F0',
  },
  placeInfo: {
    minWidth: 0,
    flex: 1,
    gap: 4,
    justifyContent: 'center',
  },
  placeName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
  },
  verifiedText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#059669',
  },
  unverifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#FFFBEB',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
  },
  unverifiedText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#D97706',
  },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  ratingText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#334155',
  },
  noRatingText: {
    fontSize: 10,
    color: '#94A3B8',
    fontStyle: 'italic',
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  addressText: {
    fontSize: 11,
    color: '#64748B',
    flex: 1,
  },
  descriptionText: {
    fontSize: 11,
    color: '#475569',
    lineHeight: 16,
  },
  footer: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    padding: Spacing.md,
    gap: 8,
  },
  footerNotice: {
    fontSize: 11,
    color: '#64748B',
    textAlign: 'center',
  },
  applyFullBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#0052B4',
    paddingVertical: 12,
    borderRadius: 12,
  },
  applyFullBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
