import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { PlaceCard, type PlaceCardItem } from './PlaceCard';
import { Ionicons } from '@expo/vector-icons';

interface PlaceCardListProps {
  places: PlaceCardItem[];
  selectedPlaceIds?: number[];
  onToggleSelectPlace?: (place: PlaceCardItem) => void;
  onPressPlaceDetail?: (place: PlaceCardItem) => void;
}

export const PlaceCardList: React.FC<PlaceCardListProps> = ({
  places,
  selectedPlaceIds = [],
  onToggleSelectPlace,
  onPressPlaceDetail,
}) => {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  if (!places || places.length === 0) return null;

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Ionicons name="location-outline" size={15} color={themeColor('#0060A9')} />
        <Text style={styles.headerTitle}>Địa điểm gợi ý ({places.length})</Text>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {places.map((place, idx) => {
          const isSelected = Boolean(
            place.placeCacheId && selectedPlaceIds.includes(place.placeCacheId),
          );

          return (
            <PlaceCard
              key={
                place.placeCacheId
                  ? `place-${place.placeCacheId}`
                  : `place-g-${place.googlePlaceId}-${idx}`
              }
              place={place}
              isSelected={isSelected}
              onToggleSelect={onToggleSelectPlace}
              onPressDetail={onPressPlaceDetail}
            />
          );
        })}
      </ScrollView>
    </View>
  );
};

export default PlaceCardList;

const baseStyles = StyleSheet.create({
  container: {
    marginTop: 8,
    marginBottom: 6,
    width: '100%',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  headerTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#004B87',
  },
  scrollContent: {
    paddingLeft: 4,
    paddingRight: 16,
    paddingBottom: 4,
  },
});
