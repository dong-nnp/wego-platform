import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { DayPlanOption } from '@/lib/types/api.types';
import { FontSize, Spacing } from '@/lib/theme';

interface DayPlanOptionCardProps {
  option: DayPlanOption;
  onViewDetail: (option: DayPlanOption) => void;
  onApply: (option: DayPlanOption) => void;
  disabled?: boolean;
  isApplied?: boolean;
  isExpired?: boolean;
}

export function DayPlanOptionCard({
  option,
  onViewDetail,
  onApply,
  disabled,
  isApplied,
  isExpired,
}: DayPlanOptionCardProps) {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  const getPaceColor = (pace?: string) => {
    if (pace?.includes('Ít'))
      return { bg: '#ECFDF5', text: '#059669', icon: 'leaf-outline' as const };
    if (pace?.includes('Khám phá') || pace?.includes('Nhiều'))
      return { bg: '#FEF3C7', text: '#D97706', icon: 'flash-outline' as const };
    return { bg: '#EFF6FF', text: '#0284C7', icon: 'scale-outline' as const };
  };

  const paceStyle = getPaceColor(option.paceBadge);
  const isDisabled = disabled || isApplied || isExpired;

  return (
    <View style={[styles.card, isApplied && styles.cardApplied, isExpired && styles.cardExpired]}>
      {/* 1. Header: Tiêu đề phương án + Badge nhịp độ */}
      <View style={styles.headerRow}>
        <View style={styles.titleWrap}>
          <View
            style={[
              styles.optionNumBadge,
              isApplied && { backgroundColor: themeColor('#059669', 'background') },
              isExpired && { backgroundColor: themeColor('#94A3B8', 'background') },
            ]}
          >
            <Text style={styles.optionNumText}>{isApplied ? 'ĐÃ CHỌN' : 'Phương án'}</Text>
          </View>
          <Text
            style={[styles.titleText, isExpired && { color: themeColor('#64748B') }]}
            numberOfLines={1}
          >
            {option.title}
          </Text>
        </View>

        {option.paceBadge ? (
          <View
            style={[styles.paceBadge, { backgroundColor: themeColor(paceStyle.bg, 'background') }]}
          >
            <Ionicons name={paceStyle.icon} size={11} color={themeColor(paceStyle.text)} />
            <Text style={[styles.paceText, { color: themeColor(paceStyle.text) }]}>
              {option.paceBadge}
            </Text>
          </View>
        ) : null}
      </View>

      {/* 2. Tóm tắt luồng di chuyển */}
      <View
        style={[
          styles.summaryBox,
          isApplied && { borderLeftColor: themeColor('#059669', 'border') },
          isExpired && { borderLeftColor: themeColor('#CBD5E1', 'border') },
        ]}
      >
        <Text
          style={[styles.summaryText, isExpired && { color: themeColor('#94A3B8') }]}
          numberOfLines={2}
        >
          {option.summary}
        </Text>
      </View>

      {/* 3. Danh sách điểm nhấn chính */}
      {option.highlights && option.highlights.length > 0 && (
        <View style={styles.highlightsRow}>
          {option.highlights.slice(0, 3).map((hl, idx) => (
            <View
              key={idx}
              style={[
                styles.highlightChip,
                isExpired && { backgroundColor: themeColor('#F1F5F9', 'background') },
              ]}
            >
              <Ionicons
                name="location-outline"
                size={10}
                color={themeColor(isExpired ? '#94A3B8' : '#0052B4')}
              />
              <Text
                style={[styles.highlightText, isExpired && { color: themeColor('#94A3B8') }]}
                numberOfLines={1}
              >
                {hl}
              </Text>
            </View>
          ))}
        </View>
      )}

      {/* 4. Footer: Số lượng điểm & Nút hành động */}
      <View style={styles.footerRow}>
        <View style={styles.metaLeft}>
          <Ionicons name="time-outline" size={13} color={themeColor('#64748B')} />
          <Text style={styles.metaText}>
            {option.totalPlaces || option.places.length} điểm • Ngày {option.dayNumber}
          </Text>
        </View>

        <View style={styles.actionsRow}>
          <Pressable
            style={({ pressed }) => [styles.detailBtn, pressed && { opacity: 0.8 }]}
            onPress={() => onViewDetail(option)}
          >
            <Ionicons name="eye-outline" size={13} color={themeColor('#0052B4')} />
            <Text style={styles.detailBtnText}>Chi tiết</Text>
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.applyBtn,
              pressed && !isDisabled && { opacity: 0.85 },
              isApplied && styles.applyBtnApplied,
              isExpired && styles.applyBtnExpired,
              disabled && !isApplied && !isExpired && { opacity: 0.5 },
            ]}
            onPress={() => !isDisabled && onApply(option)}
            disabled={isDisabled}
          >
            <Ionicons
              name={
                isApplied
                  ? 'checkmark-circle'
                  : isExpired
                    ? 'ban-outline'
                    : 'checkmark-circle-outline'
              }
              size={13}
              color={themeColor(isApplied ? '#059669' : isExpired ? '#94A3B8' : '#FFFFFF')}
            />
            <Text
              style={[
                styles.applyBtnText,
                isApplied && { color: themeColor('#059669') },
                isExpired && { color: themeColor('#94A3B8') },
              ]}
            >
              {isApplied ? 'Đã áp dụng' : isExpired ? 'Hết hiệu lực' : 'Áp dụng'}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const baseStyles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: Spacing.md,
    marginVertical: 6,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
    gap: 8,
  },
  headerRow: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  titleWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  optionNumBadge: {
    backgroundColor: '#0052B4',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  optionNumText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#FFFFFF',
    textTransform: 'uppercase',
  },
  titleText: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  paceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
  },
  paceText: {
    fontSize: 11,
    fontWeight: '600',
  },
  summaryBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderLeftWidth: 3,
    borderLeftColor: '#0052B4',
  },
  summaryText: {
    fontSize: 12,
    color: '#334155',
    lineHeight: 18,
  },
  highlightsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  highlightChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  highlightText: {
    fontSize: 11,
    color: '#0052B4',
    fontWeight: '500',
    maxWidth: 160,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  metaLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  detailBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  detailBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0052B4',
  },
  applyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#0052B4',
  },
  applyBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  cardApplied: {
    borderColor: '#A7F3D0',
    backgroundColor: '#F0FDF4',
  },
  cardExpired: {
    opacity: 0.65,
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
  },
  applyBtnApplied: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  applyBtnExpired: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
});
