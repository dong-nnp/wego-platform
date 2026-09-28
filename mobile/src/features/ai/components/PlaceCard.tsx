import React, { useState } from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

export interface PlaceCardItem {
  placeCacheId?: number;
  googlePlaceId: string;
  name: string;
  photoUrl?: string;
  rating?: number | null;
  wegoRating?: number | null;
  wegoReviewCount?: number;
  formattedAddress?: string;
}

interface PlaceCardProps {
  place: PlaceCardItem;
  isSelected?: boolean;
  onToggleSelect?: (place: PlaceCardItem) => void;
  onPressDetail?: (place: PlaceCardItem) => void;
}

export const PlaceCard: React.FC<PlaceCardProps> = ({
  place,
  isSelected = false,
  onToggleSelect,
  onPressDetail,
}) => {
  const [imgError, setImgError] = useState(false);

  // Chỉ dùng rating từ WEGO reviews
  const hasWegoReviews =
    typeof place.wegoReviewCount === 'number' &&
    place.wegoReviewCount > 0 &&
    typeof place.wegoRating === 'number';

  const addressClean = place.formattedAddress
    ? place.formattedAddress.replace(/, Việt Nam$/i, '').trim()
    : 'Việt Nam';

  return (
    <View style={[styles.cardContainer, isSelected && styles.cardSelected]}>
      {/* 1. Phần ảnh / Header ảnh */}
      <View style={styles.imageWrapper}>
        {place.photoUrl && !imgError ? (
          <Image
            source={{ uri: place.photoUrl }}
            style={styles.image}
            resizeMode="cover"
            onError={() => setImgError(true)}
          />
        ) : (
          <LinearGradient
            colors={['#0058A8', '#0284C7']}
            style={styles.imagePlaceholder}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
          >
            <Ionicons name="location-outline" size={28} color="#FFFFFF" />
          </LinearGradient>
        )}

        {/* Nút chọn địa điểm để đưa vào lịch trình */}
        {onToggleSelect && (
          <Pressable
            style={[styles.selectBtn, isSelected && styles.selectBtnActive]}
            onPress={() => onToggleSelect(place)}
            hitSlop={8}
          >
            <Ionicons
              name={isSelected ? 'checkmark-circle' : 'ellipse-outline'}
              size={22}
              color={isSelected ? '#16A34A' : '#FFFFFF'}
            />
          </Pressable>
        )}
      </View>

      {/* 2. Nội dung thông tin */}
      <View style={styles.infoWrapper}>
        <Text style={styles.placeName} numberOfLines={2}>
          {place.name}
        </Text>

        {/* Badge Rating WEGO hoặc "Chưa có đánh giá" */}
        <View style={styles.ratingRow}>
          {hasWegoReviews ? (
            <View style={styles.wegoRatingBadge}>
              <Ionicons name="star" size={13} color="#F59E0B" />
              <Text style={styles.wegoRatingText}>
                {place.wegoRating!.toFixed(1)}
              </Text>
              <Text style={styles.reviewCountText}>
                ({place.wegoReviewCount})
              </Text>
            </View>
          ) : (
            <View style={styles.noRatingBadge}>
              <Text style={styles.noRatingText}>Chưa có đánh giá</Text>
            </View>
          )}
        </View>

        {/* Địa chỉ ngắn gọn */}
        <View style={styles.addressRow}>
          <Ionicons name="location-sharp" size={12} color="#94A3B8" />
          <Text style={styles.addressText} numberOfLines={1}>
            {addressClean}
          </Text>
        </View>

        {/* 3. Nút bấm xem chi tiết */}
        {onPressDetail && (
          <Pressable
            style={styles.detailBtn}
            onPress={() => onPressDetail(place)}
          >
            <Text style={styles.detailBtnText}>Xem chi tiết</Text>
            <Ionicons name="chevron-forward" size={14} color="#0060A9" />
          </Pressable>
        )}
      </View>
    </View>
  );
};

export default PlaceCard;

const styles = StyleSheet.create({
  cardContainer: {
    width: 200,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    overflow: 'hidden',
    marginRight: 12,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    shadowColor: '#004B87',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  cardSelected: {
    borderColor: '#16A34A',
    backgroundColor: '#F0FDF4',
  },
  imageWrapper: {
    width: '100%',
    height: 105,
    backgroundColor: '#E2E8F0',
    position: 'relative',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  imagePlaceholder: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    borderRadius: 14,
    padding: 2,
  },
  selectBtnActive: {
    backgroundColor: '#FFFFFF',
  },
  infoWrapper: {
    padding: 10,
    flex: 1,
    justifyContent: 'space-between',
  },
  placeName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    lineHeight: 19,
    minHeight: 38,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 4,
  },
  wegoRatingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    gap: 3,
  },
  wegoRatingText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#B45309',
  },
  reviewCountText: {
    fontSize: 11,
    color: '#78350F',
  },
  noRatingBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  noRatingText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
    marginBottom: 8,
  },
  addressText: {
    fontSize: 11.5,
    color: '#64748B',
    flex: 1,
  },
  detailBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F0F9FF',
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#BAE6FD',
  },
  detailBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0060A9',
  },
});
