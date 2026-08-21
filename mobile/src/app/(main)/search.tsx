import { useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BorderRadius, Colors, FontSize, Shadow, Spacing } from '@/lib/theme';

const INITIAL_HISTORY = [
  'Phú Quốc 4 ngày 3 đêm',
  'Khách sạn view biển Vũng Tàu',
  'Tour trekking Hà Giang',
];

const SUGGESTIONS = [
  { label: 'Đà Lạt', trend: true },
  { label: 'Cắm trại', trend: false },
  { label: 'Hải sản', trend: false },
  { label: 'Cà phê view đẹp', trend: false },
  { label: 'Staycation', trend: false },
  { label: 'Phố cổ Hội An', trend: false },
];

const POPULAR_PLACES = [
  {
    id: '1',
    name: 'Đà Lạt',
    searchCount: '1.2k+ lượt tìm kiếm',
    image: 'https://images.unsplash.com/photo-1583258292688-d0213df4a3a8?w=500&auto=format&fit=crop',
    isLarge: true,
  },
  {
    id: '2',
    name: 'Phú Quốc',
    searchCount: '980+ lượt tìm kiếm',
    image: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=500&auto=format&fit=crop',
    isLarge: false,
  },
  {
    id: '3',
    name: 'Hội An',
    searchCount: '850+ lượt tìm kiếm',
    image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=500&auto=format&fit=crop',
    isLarge: false,
  },
];

export default function SearchScreen() {
  const [searchQuery, setSearchQuery] = useState('Đà Lạt');
  const [history, setHistory] = useState(INITIAL_HISTORY);

  const removeHistoryItem = (index: number) => {
    setHistory((prev) => prev.filter((_, i) => i !== index));
  };

  const clearAllHistory = () => {
    setHistory([]);
  };

  return (
    <SafeAreaView style={styles.safe}>
      {/* Search Header */}
      <View style={styles.header}>
        <View style={styles.searchBar}>
          <Text style={styles.searchIcon}>🔍</Text>
          <TextInput
            style={styles.input}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Tìm địa điểm, quán ăn..."
            placeholderTextColor={Colors.blue200}
          />
          {searchQuery.length > 0 && (
            <Pressable onPress={() => setSearchQuery('')} style={styles.clearBtn}>
              <Text style={styles.clearIcon}>✕</Text>
            </Pressable>
          )}
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {/* Filters */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll} contentContainerStyle={styles.filterContainer}>
          <Pressable style={[styles.filterChip, styles.filterChipActive]}>
            <Text style={[styles.filterText, styles.filterTextActive]}>⚙️ Lọc</Text>
          </Pressable>
          <Pressable style={styles.filterChip}>
            <Text style={styles.filterText}>Địa điểm</Text>
          </Pressable>
          <Pressable style={styles.filterChip}>
            <Text style={styles.filterText}>Giá cả</Text>
          </Pressable>
          <Pressable style={styles.filterChip}>
            <Text style={styles.filterText}>Đánh giá</Text>
          </Pressable>
        </ScrollView>

        {/* Search History */}
        {history.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Lịch sử tìm kiếm</Text>
              <Pressable onPress={clearAllHistory}>
                <Text style={styles.clearAllText}>Xóa tất cả</Text>
              </Pressable>
            </View>
            <View style={styles.historyList}>
              {history.map((item, index) => (
                <View key={item} style={styles.historyItem}>
                  <View style={styles.historyLeft}>
                    <Text style={styles.historyIcon}>🕒</Text>
                    <Text style={styles.historyText} numberOfLines={1}>{item}</Text>
                  </View>
                  <Pressable onPress={() => removeHistoryItem(index)} style={styles.historyDelete}>
                    <Text style={styles.historyDeleteText}>✕</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Suggestions */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Gợi ý cho bạn</Text>
          <View style={styles.suggestionGrid}>
            {SUGGESTIONS.map((item) => (
              <Pressable
                key={item.label}
                style={[
                  styles.suggestionChip,
                  item.trend && styles.suggestionChipActive,
                ]}
                onPress={() => setSearchQuery(item.label)}
              >
                <Text
                  style={[
                    styles.suggestionLabel,
                    item.trend && styles.suggestionLabelActive,
                  ]}
                >
                  {item.trend ? `📈 ${item.label}` : item.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Popular Destinations */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Điểm đến phổ biến</Text>
          <View style={styles.gridContainer}>
            {/* Left Tall Card */}
            <View style={styles.leftCol}>
              {POPULAR_PLACES.filter(p => p.isLarge).map((place) => (
                <Pressable key={place.id} style={styles.largeCard}>
                  <Image source={{ uri: place.image }} style={styles.largeCardImage} />
                  <View style={styles.cardGradientOverlay} />
                  <View style={styles.cardInfo}>
                    <Text style={styles.cardName}>{place.name}</Text>
                    <Text style={styles.cardSubtitle}>{place.searchCount}</Text>
                  </View>
                </Pressable>
              ))}
            </View>

            {/* Right column with 2 small cards */}
            <View style={styles.rightCol}>
              {POPULAR_PLACES.filter(p => !p.isLarge).map((place) => (
                <Pressable key={place.id} style={styles.smallCard}>
                  <Image source={{ uri: place.image }} style={styles.smallCardImage} />
                  <View style={styles.cardGradientOverlay} />
                  <View style={styles.cardInfo}>
                    <Text style={styles.cardName}>{place.name}</Text>
                  </View>
                </Pressable>
              ))}
            </View>
          </View>
        </View>

        <View style={{ height: Spacing.xl }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  header: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: Colors.separator,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.inputBg,
    borderRadius: BorderRadius.full,
    paddingHorizontal: Spacing.md,
    height: 48,
    borderWidth: 1.5,
    borderColor: Colors.inputBorder,
  },
  searchIcon: { fontSize: 16, marginRight: Spacing.xs, opacity: 0.6 },
  input: {
    flex: 1,
    fontSize: FontSize.base,
    color: Colors.textPrimary,
    paddingVertical: 0,
  },
  clearBtn: {
    padding: Spacing.xs,
  },
  clearIcon: {
    fontSize: 14,
    color: Colors.textMuted,
    fontWeight: '700',
  },
  scrollContent: {
    paddingTop: Spacing.sm,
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
    backgroundColor: Colors.blue500,
    borderColor: Colors.blue500,
  },
  filterText: {
    fontSize: FontSize.sm,
    color: Colors.textPrimary,
    fontWeight: '500',
  },
  filterTextActive: {
    color: Colors.white,
  },
  section: {
    paddingHorizontal: Spacing.lg,
    marginTop: Spacing.md,
    gap: Spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: FontSize.md,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  clearAllText: {
    fontSize: FontSize.sm,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  historyList: {
    gap: Spacing.xs,
  },
  historyItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Colors.white,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.md,
    ...Shadow.card,
  },
  historyLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
  },
  historyIcon: {
    fontSize: 16,
    color: Colors.textMuted,
  },
  historyText: {
    fontSize: FontSize.base,
    color: Colors.textPrimary,
    fontWeight: '500',
    flex: 1,
  },
  historyDelete: {
    padding: Spacing.xs,
  },
  historyDeleteText: {
    fontSize: 14,
    color: Colors.blue200,
    fontWeight: '700',
  },
  suggestionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  suggestionChip: {
    backgroundColor: Colors.white,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: Colors.blue100,
    ...Shadow.card,
  },
  suggestionChipActive: {
    backgroundColor: Colors.blue50,
    borderColor: Colors.blue200,
  },
  suggestionLabel: {
    fontSize: FontSize.sm,
    color: Colors.textPrimary,
    fontWeight: '500',
  },
  suggestionLabelActive: {
    color: Colors.blue500,
    fontWeight: '700',
  },
  gridContainer: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  leftCol: {
    flex: 1,
  },
  rightCol: {
    flex: 1,
    gap: Spacing.md,
  },
  largeCard: {
    height: 256,
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    position: 'relative',
    ...Shadow.card,
  },
  largeCardImage: {
    width: '100%',
    height: '100%',
  },
  smallCard: {
    height: 120,
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    position: 'relative',
    ...Shadow.card,
  },
  smallCardImage: {
    width: '100%',
    height: '100%',
  },
  cardGradientOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 27, 43, 0.45)', // dark overlay
  },
  cardInfo: {
    position: 'absolute',
    bottom: Spacing.md,
    left: Spacing.md,
    right: Spacing.md,
  },
  cardName: {
    fontSize: FontSize.md,
    fontWeight: '700',
    color: Colors.white,
  },
  cardSubtitle: {
    fontSize: FontSize.xs,
    color: 'rgba(255, 255, 255, 0.8)',
    marginTop: 2,
  },
});
