import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { placesApi } from '@/features/places/api/places.api';
import { SmartImage } from '@/components/SmartImage';
import { router } from '@/lib/navigation';
import { Colors, FontSize, Spacing } from '@/lib/theme';
import type { FavoritePlaceItem } from '@/lib/types/api.types';

export function SavedPlacesList() {
  const [favorites, setFavorites] = useState<FavoritePlaceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const fetchFavorites = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await placesApi.getMyFavorites(1, 50);
      setFavorites(res.data || []);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Không thể tải địa điểm đã lưu.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchFavorites();
  }, [fetchFavorites]);

  const handleDeleteFavorite = (item: FavoritePlaceItem) => {
    Alert.alert(
      'Bỏ lưu địa điểm',
      `Bạn có chắc muốn bỏ lưu "${item.placeCache.name}" khỏi danh sách yêu thích?`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Bỏ lưu',
          style: 'destructive',
          onPress: async () => {
            try {
              await placesApi.toggleFavorite(item.placeCache.googlePlaceId);
              setFavorites((prev) => prev.filter((f) => f.id !== item.id));
            } catch (err: any) {
              Alert.alert('Lỗi', err?.response?.data?.message || 'Không thể thao tác.');
            }
          },
        },
      ]
    );
  };

  const filteredPlaces = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) return favorites;
    return favorites.filter((fav) =>
      `${fav.placeCache.name} ${fav.placeCache.formattedAddress || ''}`
        .toLowerCase()
        .includes(normalizedQuery)
    );
  }, [favorites, query]);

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
          placeholder="Tìm kiếm địa điểm đã lưu..."
          placeholderTextColor={Colors.textMuted}
          returnKeyType="search"
          style={styles.searchInput}
          value={query}
        />
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            Danh sách yêu thích ({favorites.length})
          </Text>
        </View>

        {loading ? (
          <View style={styles.centerContainer}>
            <ActivityIndicator size="small" color="#0060A9" />
            <Text style={styles.loadingText}>Đang tải địa điểm...</Text>
          </View>
        ) : error ? (
          <View style={styles.centerContainer}>
            <Ionicons name="alert-circle-outline" size={32} color="#EF4444" />
            <Text style={styles.errorText}>{error}</Text>
            <Pressable style={styles.retryBtn} onPress={fetchFavorites}>
              <Text style={styles.retryBtnText}>Thử lại</Text>
            </Pressable>
          </View>
        ) : filteredPlaces.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Ionicons name="bookmark-outline" size={48} color="#CBD5E1" />
            <Text style={styles.emptyTitle}>
              {query ? 'Không tìm thấy địa điểm nào' : 'Chưa có địa điểm nào được lưu'}
            </Text>
            <Text style={styles.emptySubtitle}>
              Khám phá và lưu lại các điểm đến yêu thích để dễ dàng lên kế hoạch.
            </Text>
            <Pressable
              style={styles.exploreBtn}
              onPress={() => router.push('/(main)/search' as any)}
            >
              <Text style={styles.exploreBtnText}>Khám phá địa điểm</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.placeList}>
            {filteredPlaces.map((fav) => {
              const rawPhotoUrl =
                fav.placeCache.photos && fav.placeCache.photos.length > 0
                  ? fav.placeCache.photos[0].photoUrl
                  : null;

              return (
                <Pressable
                  key={fav.id}
                  style={styles.placeCard}
                  onPress={() =>
                    router.push({
                      pathname: '/place-detail' as any,
                      params: {
                        id: fav.placeCache.googlePlaceId,
                        name: fav.placeCache.name,
                      },
                    })
                  }
                >
                  <SmartImage
                    source={rawPhotoUrl ? { uri: rawPhotoUrl } : null}
                    categoryInfo={{
                      name: fav.placeCache.name,
                      primaryType: fav.placeCache.primaryType,
                    }}
                    style={styles.placeImage}
                    resizeMode="cover"
                    showIllustrationBadge={true}
                    badgePosition="top-left"
                  />
                  <View style={styles.placeBody}>
                    <View style={styles.placeCopy}>
                      {fav.placeCache.primaryType ? (
                        <Text style={styles.category}>{fav.placeCache.primaryType}</Text>
                      ) : null}
                      <Text style={styles.placeTitle} numberOfLines={1}>
                        {fav.placeCache.name}
                      </Text>
                      {fav.placeCache.formattedAddress ? (
                        <View style={styles.locationRow}>
                          <Ionicons
                            name="location-outline"
                            size={14}
                            color={Colors.textMuted}
                          />
                          <Text style={styles.location} numberOfLines={1}>
                            {fav.placeCache.formattedAddress}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Pressable
                      accessibilityLabel={`Bỏ lưu ${fav.placeCache.name}`}
                      accessibilityRole="button"
                      hitSlop={8}
                      style={styles.deleteButton}
                      onPress={() => handleDeleteFavorite(fav)}
                    >
                      <Ionicons name="trash-outline" size={19} color={Colors.error} />
                    </Pressable>
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: '#F8FAFC' },
  content: { padding: Spacing.md, gap: Spacing.md, paddingBottom: Spacing.xxl },
  title: { fontSize: FontSize.lg, fontWeight: '800', color: '#0F172A' },
  description: { fontSize: FontSize.xs + 1, color: '#64748B', marginTop: 2 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: Spacing.sm + 2,
    height: 42,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: FontSize.sm, color: '#0F172A' },
  section: { gap: Spacing.sm },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: FontSize.md, fontWeight: '700', color: '#0F172A' },
  placeList: { gap: 10 },
  placeCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  placeImage: { width: 100, height: 90, backgroundColor: '#F1F5F9' },
  placeBody: {
    flex: 1,
    flexDirection: 'row',
    padding: Spacing.sm,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  placeCopy: { flex: 1, gap: 2, marginRight: 8 },
  category: { fontSize: 10, fontWeight: '700', color: '#0060A9', textTransform: 'uppercase' },
  placeTitle: { fontSize: FontSize.sm + 0.5, fontWeight: '700', color: '#0F172A' },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  location: { fontSize: FontSize.xs, color: '#64748B', flex: 1 },
  deleteButton: { padding: 8 },
  centerContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xl,
    gap: 8,
  },
  loadingText: { fontSize: FontSize.sm, color: '#64748B' },
  errorText: { fontSize: FontSize.sm, color: '#EF4444' },
  retryBtn: {
    backgroundColor: '#0060A9',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 8,
    marginTop: 4,
  },
  retryBtnText: { color: '#FFFFFF', fontSize: FontSize.xs, fontWeight: '700' },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xxl,
    gap: 8,
  },
  emptyTitle: { fontSize: FontSize.md, fontWeight: '700', color: '#0F172A' },
  emptySubtitle: {
    fontSize: FontSize.xs + 1,
    color: '#64748B',
    textAlign: 'center',
    paddingHorizontal: Spacing.lg,
  },
  exploreBtn: {
    backgroundColor: '#0060A9',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    marginTop: 6,
  },
  exploreBtnText: { color: '#FFFFFF', fontSize: FontSize.xs + 1, fontWeight: '700' },
});
