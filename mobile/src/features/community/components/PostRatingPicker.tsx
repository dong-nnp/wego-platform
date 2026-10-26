import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface PostRatingPickerProps {
  value: number | null;
  onChange: (rating: number | null) => void;
}

const RATING_LABELS: Record<number, string> = {
  1: '1/5 - Cần cải thiện',
  2: '2/5 - Tạm được',
  3: '3/5 - Hài lòng',
  4: '4/5 - Rất tốt',
  5: '5/5 - Tuyệt vời!',
};

export const PostRatingPicker: React.FC<PostRatingPickerProps> = ({ value, onChange }) => {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  const handlePressStar = (star: number) => {
    if (value === star) {
      onChange(null); // Bấm lại vào sao đang chọn để hủy
    } else {
      onChange(star);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.label}>Đánh giá trải nghiệm chuyến đi</Text>
        <Text style={styles.sublabel}>(Tùy chọn)</Text>
      </View>

      <View style={styles.starsRow}>
        {[1, 2, 3, 4, 5].map((star) => {
          const isSelected = value !== null && star <= value;
          return (
            <Pressable
              key={star}
              onPress={() => handlePressStar(star)}
              hitSlop={8}
              style={styles.starBtn}
              accessibilityLabel={`Chấm ${star} sao`}
              accessibilityRole="button"
            >
              <Ionicons
                name={isSelected ? 'star' : 'star-outline'}
                size={28}
                color={themeColor(isSelected ? '#F59E0B' : '#CBD5E1')}
              />
            </Pressable>
          );
        })}
      </View>

      {value !== null && (
        <View style={styles.badgeRow}>
          <Text style={styles.ratingText}>{RATING_LABELS[value]}</Text>
          <Pressable onPress={() => onChange(null)} hitSlop={6}>
            <Text style={styles.clearText}>Xóa điểm</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
};

const baseStyles = StyleSheet.create({
  container: {
    marginVertical: 10,
    padding: 12,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1E293B',
  },
  sublabel: {
    fontSize: 12,
    color: '#94A3B8',
  },
  starsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  starBtn: {
    padding: 2,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  ratingText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#D97706',
  },
  clearText: {
    fontSize: 12,
    color: '#64748B',
    textDecorationLine: 'underline',
  },
});
