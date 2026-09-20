import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import {
  Image,
  ImageBackground,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Colors, FontSize, Shadow, Spacing } from '@/lib/theme';
import { savedCollections, savedPlaces } from '../data';

export function SavedPlacesList() {
  const [query, setQuery] = useState('');
  const filteredPlaces = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('vi');
    if (!normalizedQuery) return savedPlaces;
    return savedPlaces.filter((place) =>
      `${place.title} ${place.location}`.toLocaleLowerCase('vi').includes(normalizedQuery),
    );
  }, [query]);

  return (
    <ScrollView
      style={styles.scroll}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.content}
    >
      <View>
        <Text style={styles.title}>Địa điểm đã lưu</Text>
        <Text style={styles.description}>Quản lý các điểm đến yêu thích của bạn.</Text>
      </View>

      <View style={styles.searchBar}>
        <Ionicons name="search-outline" size={19} color={Colors.textMuted} />
        <TextInput
          onChangeText={setQuery}
          placeholder="Tìm kiếm địa điểm..."
          placeholderTextColor={Colors.textMuted}
          returnKeyType="search"
          style={styles.searchInput}
          value={query}
        />
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Bộ sưu tập</Text>
          <Pressable accessibilityRole="button"><Text style={styles.link}>Xem tất cả</Text></Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.collectionRow}>
          <Pressable accessibilityRole="button" style={styles.createCollection}>
            <View style={styles.plusCircle}><Ionicons name="add" size={24} color={Colors.blue600} /></View>
            <Text style={styles.createText}>Tạo mới</Text>
          </Pressable>
          {savedCollections.map((collection) => (
            <Pressable key={collection.id} accessibilityRole="button" style={styles.collectionCard}>
              <ImageBackground source={collection.image} style={styles.collectionImage} imageStyle={styles.collectionImageRadius}>
                <View style={styles.collectionOverlay} />
                <View style={styles.collectionCopy}>
                  <Text style={styles.collectionTitle}>{collection.title}</Text>
                  <Text style={styles.collectionCount}>{collection.count}</Text>
                </View>
              </ImageBackground>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Địa điểm đã lưu</Text>
          <Pressable accessibilityRole="button" style={styles.filterButton}>
            <Ionicons name="options-outline" size={16} color={Colors.textPrimary} />
            <Text style={styles.filterText}>Lọc</Text>
          </Pressable>
        </View>
        <View style={styles.placeList}>
          {filteredPlaces.map((place) => (
            <Pressable key={place.id} accessibilityRole="button" style={styles.placeCard}>
              <Image source={place.image} style={styles.placeImage} />
              <View style={styles.placeBody}>
                <View style={styles.placeCopy}>
                  <Text style={styles.category}>{place.category}</Text>
                  <Text style={styles.placeTitle}>{place.title}</Text>
                  <View style={styles.locationRow}>
                    <Ionicons name="location-outline" size={14} color={Colors.textMuted} />
                    <Text style={styles.location}>{place.location}</Text>
                  </View>
                </View>
                <Pressable accessibilityLabel={`Xóa ${place.title}`} accessibilityRole="button" hitSlop={8} style={styles.deleteButton}>
                  <Ionicons name="trash-outline" size={19} color={Colors.error} />
                </Pressable>
              </View>
            </Pressable>
          ))}
          {filteredPlaces.length === 0 && <Text style={styles.empty}>Không tìm thấy địa điểm phù hợp.</Text>}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: Spacing.md, paddingBottom: 96, gap: Spacing.lg },
  title: { fontSize: 24, lineHeight: 32, fontWeight: '800', color: Colors.textPrimary },
  description: { marginTop: 4, fontSize: 16, lineHeight: 24, color: '#414751' },
  searchBar: {
    height: 56,
    paddingHorizontal: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    borderRadius: 28,
    backgroundColor: Colors.white,
    ...Shadow.card,
  },
  searchInput: { flex: 1, height: '100%', fontSize: FontSize.base, color: Colors.textPrimary },
  section: { gap: Spacing.md },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 20, lineHeight: 28, fontWeight: '700', color: Colors.textPrimary },
  link: { fontSize: FontSize.sm, fontWeight: '700', color: Colors.blue500 },
  collectionRow: { gap: Spacing.md },
  createCollection: {
    width: 160,
    height: 200,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    borderRadius: 24,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: Colors.blue300,
    backgroundColor: '#DCE9FF',
  },
  plusCircle: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.blue50 },
  createText: { fontSize: FontSize.sm, fontWeight: '700', color: Colors.blue600 },
  collectionCard: { width: 160, height: 200, borderRadius: 24, overflow: 'hidden', ...Shadow.card },
  collectionImage: { flex: 1, justifyContent: 'flex-end' },
  collectionImageRadius: { borderRadius: 24 },
  collectionOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0,27,43,0.38)',
  },
  collectionCopy: { padding: Spacing.md },
  collectionTitle: { fontSize: FontSize.base, fontWeight: '800', color: Colors.white },
  collectionCount: { marginTop: 3, fontSize: FontSize.xs, color: Colors.white },
  filterButton: { minHeight: 30, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 15, backgroundColor: '#DCE9FF' },
  filterText: { fontSize: FontSize.xs, fontWeight: '700', color: Colors.textPrimary },
  placeList: { gap: Spacing.md },
  placeCard: { overflow: 'hidden', borderRadius: 24, backgroundColor: Colors.white, ...Shadow.card },
  placeImage: { width: '100%', height: 160 },
  placeBody: { padding: Spacing.md, flexDirection: 'row', alignItems: 'center' },
  placeCopy: { flex: 1 },
  category: { fontSize: 10, fontWeight: '800', color: Colors.blue500 },
  placeTitle: { marginTop: 4, fontSize: FontSize.md, fontWeight: '700', color: Colors.textPrimary },
  locationRow: { marginTop: 6, flexDirection: 'row', alignItems: 'center', gap: 4 },
  location: { fontSize: FontSize.xs, color: Colors.textMuted },
  deleteButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  empty: { paddingVertical: Spacing.xl, textAlign: 'center', fontSize: FontSize.sm, color: Colors.textMuted },
});
