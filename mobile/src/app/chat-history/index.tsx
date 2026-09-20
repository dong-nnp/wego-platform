import { Ionicons } from '@expo/vector-icons';
import { router } from '@/lib/navigation';
import { useMemo, useState } from 'react';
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
import { WegoLogo } from '@/components/WegoLogo';
import {
  CHAT_HISTORY_ITEMS,
  ChatHistoryItem,
  FILTER_CATEGORIES,
} from './data';

export default function ChatHistoryScreen() {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredItems = useMemo(() => {
    return CHAT_HISTORY_ITEMS.filter((item) => {
      const matchCat =
        selectedCategory === 'all' || item.category === selectedCategory;
      const matchSearch =
        !searchQuery.trim() ||
        item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.lastMessage.toLowerCase().includes(searchQuery.toLowerCase());
      return matchCat && matchSearch;
    });
  }, [selectedCategory, searchQuery]);

  const handleOpenChat = (_item?: ChatHistoryItem) => {
    router.push('/chat');
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      {/* Top Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Pressable
            style={styles.backBtn}
            onPress={() => router.back()}
            hitSlop={8}
          >
            <Ionicons name="arrow-back" size={22} color="#0F172A" />
          </Pressable>
          <WegoLogo variant="blue" size="md" />
        </View>

        <View style={styles.headerRight}>
          <Pressable
            style={styles.headerIconBtn}
            onPress={() => router.push('/chat')}
          >
            <Ionicons name="chatbubble-outline" size={20} color="#0066CC" />
          </Pressable>

          <Pressable
            accessibilityLabel="Thông báo"
            accessibilityRole="button"
            onPress={() => router.push('/(main)/notifications' as never)}
            style={styles.headerIconBtn}
          >
            <Ionicons name="notifications-outline" size={20} color="#0066CC" />
          </Pressable>

          <Image
            source={{
              uri: 'https://images.unsplash.com/photo-1543466835-00a7907e9de1?w=100&auto=format&fit=crop',
            }}
            style={styles.headerAvatar}
          />
        </View>
      </View>

      {/* Main Content Scroll */}
      <ScrollView
        style={styles.scrollContainer}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Search Bar */}
        <View style={styles.searchBar}>
          <Ionicons
            name="search-outline"
            size={18}
            color="#94A3B8"
            style={styles.searchIcon}
          />
          <TextInput
            style={styles.searchInput}
            placeholder="Tìm kiếm cuộc trò chuyện..."
            placeholderTextColor="#94A3B8"
            value={searchQuery}
            onChangeText={setSearchQuery}
            clearButtonMode="while-editing"
          />
        </View>

        {/* Filter Categories Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filterScroll}
          contentContainerStyle={styles.filterContainer}
        >
          {FILTER_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat.value;
            return (
              <Pressable
                key={cat.id}
                style={[
                  styles.filterChip,
                  active && styles.filterChipActive,
                ]}
                onPress={() => setSelectedCategory(cat.value)}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    active && styles.filterChipTextActive,
                  ]}
                >
                  {cat.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* History List */}
        <View style={styles.historyList}>
          {filteredItems.map((item) => (
            <Pressable
              key={item.id}
              style={styles.historyCard}
              onPress={() => handleOpenChat(item)}
            >
              {/* Icon avatar */}
              <View
                style={[
                  styles.cardIconBox,
                  { backgroundColor: item.iconBg },
                ]}
              >
                <Ionicons
                  name={item.icon}
                  size={20}
                  color={item.iconColor}
                />
              </View>

              {/* Text content */}
              <View style={styles.cardContent}>
                <View style={styles.cardHeaderRow}>
                  <Text style={styles.cardTitle} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={styles.cardTime}>{item.time}</Text>
                </View>
                <Text style={styles.cardSubtitle} numberOfLines={2}>
                  {item.lastMessage}
                </Text>
              </View>
            </Pressable>
          ))}

          {filteredItems.length === 0 && (
            <View style={styles.emptyContainer}>
              <Ionicons
                name="chatbox-ellipses-outline"
                size={48}
                color="#CBD5E1"
              />
              <Text style={styles.emptyText}>
                Không tìm thấy cuộc trò chuyện nào
              </Text>
            </View>
          )}
        </View>

        {/* AI Promo Banner */}
        <View style={styles.promoBanner}>
          <Text style={styles.promoSubtitle}>TRẢI NGHIỆM AI MỚI</Text>
          <Text style={styles.promoTitle}>
            Lên kế hoạch với{'\n'}AI thế hệ mới
          </Text>
          <Pressable
            style={styles.promoBtn}
            onPress={() => router.push('/chat')}
          >
            <Text style={styles.promoBtnText}>Thử ngay</Text>
          </Pressable>
        </View>
      </ScrollView>

      {/* Bottom Navigation Bar */}
      <View style={styles.bottomNav}>
        <Pressable
          style={styles.navItem}
          onPress={() => router.push('/(main)/home')}
        >
          <Ionicons name="compass-outline" size={22} color="#64748B" />
          <Text style={styles.navLabel}>Khám phá</Text>
        </Pressable>

        <Pressable
          style={styles.navItem}
          onPress={() => router.push('/(main)/search')}
        >
          <Ionicons name="search-outline" size={22} color="#64748B" />
          <Text style={styles.navLabel}>Tìm kiếm</Text>
        </Pressable>

        <Pressable
          style={styles.navItem}
          onPress={() => router.push('/(main)/trip')}
        >
          <Ionicons name="map-outline" size={22} color="#64748B" />
          <Text style={styles.navLabel}>Chuyến đi</Text>
        </Pressable>

        <Pressable
          style={styles.navItem}
          onPress={() => router.push('/(main)/community')}
        >
          <Ionicons name="people-outline" size={22} color="#64748B" />
          <Text style={styles.navLabel}>Cộng đồng</Text>
        </Pressable>

        <Pressable
          style={styles.navItem}
          onPress={() => router.push('/(main)/profile')}
        >
          <Ionicons name="person-outline" size={22} color="#64748B" />
          <Text style={styles.navLabel}>Cá nhân</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  // Top Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  backBtn: {
    padding: 4,
    marginRight: 2,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#0066CC',
  },

  // Main Scroll
  scrollContainer: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 24,
    gap: 16,
  },

  // Search Bar
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingVertical: 10,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#0F172A',
    padding: 0,
  },

  // Filter Chips
  filterScroll: {
    marginHorizontal: -16,
  },
  filterContainer: {
    paddingHorizontal: 16,
    gap: 8,
  },
  filterChip: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  filterChipActive: {
    backgroundColor: '#60A5FA',
    borderColor: '#60A5FA',
  },
  filterChipText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#64748B',
  },
  filterChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },

  // History List
  historyList: {
    gap: 12,
  },
  historyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    gap: 12,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  cardIconBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardContent: {
    flex: 1,
    gap: 4,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    flex: 1,
    marginRight: 8,
  },
  cardTime: {
    fontSize: 11.5,
    color: '#94A3B8',
    fontWeight: '400',
  },
  cardSubtitle: {
    fontSize: 12.5,
    color: '#64748B',
    lineHeight: 18,
  },

  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    gap: 10,
  },
  emptyText: {
    fontSize: 14,
    color: '#94A3B8',
  },

  // Promo Banner
  promoBanner: {
    backgroundColor: '#0060A9',
    borderRadius: 20,
    padding: 20,
    marginTop: 6,
    shadowColor: '#0060A9',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 6,
  },
  promoSubtitle: {
    color: '#93C5FD',
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 1,
  },
  promoTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
    lineHeight: 28,
    marginVertical: 10,
  },
  promoBtn: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingHorizontal: 20,
    paddingVertical: 10,
    alignSelf: 'flex-start',
    marginTop: 4,
  },
  promoBtnText: {
    color: '#0060A9',
    fontSize: 14,
    fontWeight: '700',
  },

  // Bottom Nav
  bottomNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingVertical: 10,
  },
  navItem: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    width: 64,
  },
  navLabel: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
  },
});
