import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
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
import { SafeAreaView } from 'react-native-safe-area-context';
import BottomNavBar from '@/components/BottomNavBar';
import { WegoLogo } from '@/components/WegoLogo';
import { UserAvatar } from '@/components/UserAvatar';
import { aiApi } from '@/features/ai/api/ai.api';
import { router } from '@/lib/navigation';
import { BorderRadius, Colors, FontSize, Spacing } from '@/lib/theme';
import type { ConversationSummaryItem } from '@/lib/types/api.types';
import { toast } from '@/components/ui/Toast';

export default function ChatHistoryScreen() {
  const [conversations, setConversations] = useState<ConversationSummaryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const fetchConversations = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await aiApi.listConversations();
      setConversations(data || []);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Không thể tải lịch sử trò chuyện.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchConversations();
  }, [fetchConversations]);

  const filteredItems = useMemo(() => {
    return conversations.filter((item) => {
      const matchSearch =
        !searchQuery.trim() ||
        (item.title && item.title.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (item.lastMessage && item.lastMessage.toLowerCase().includes(searchQuery.toLowerCase()));
      return matchSearch;
    });
  }, [conversations, searchQuery]);

  const handleOpenChat = (item?: ConversationSummaryItem) => {
    if (item) {
      router.push({
        pathname: '/chat' as any,
        params: { conversationId: String(item.id) },
      });
    } else {
      router.push('/chat' as any);
    }
  };

  const handleBackToChat = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.push('/chat' as any);
    }
  };

  const handleDeleteConversation = (id: number, title?: string | null) => {
    Alert.alert(
      'Xóa cuộc trò chuyện',
      `Bạn có chắc muốn xóa cuộc trò chuyện "${title || 'này'}"?`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa',
          style: 'destructive',
          onPress: async () => {
            try {
              await aiApi.deleteConversation(id);
              setConversations((prev) => prev.filter((c) => c.id !== id));
              toast.success('Đã xóa cuộc trò chuyện.');
            } catch (err: any) {
              toast.error(err?.response?.data?.message || 'Không thể xóa cuộc trò chuyện.');
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      {/* Top Header giống hệt trang Home */}
      <View style={styles.header}>
        <WegoLogo variant="blue" size="md" />
        <View style={styles.headerRight}>
          <Pressable
            accessibilityLabel="Tạo cuộc trò chuyện mới"
            accessibilityRole="button"
            onPress={() => router.push('/chat' as any)}
            style={styles.iconBtn}
          >
            <Ionicons name="chatbox-outline" size={18} color="#1E293B" />
          </Pressable>
          <Pressable
            accessibilityLabel="Thông báo"
            accessibilityRole="button"
            onPress={() => router.push('/(main)/notifications' as never)}
            style={styles.iconBtn}
          >
            <Ionicons name="notifications-outline" size={18} color="#1E293B" />
          </Pressable>
          <Pressable
            accessibilityLabel="Hồ sơ cá nhân"
            accessibilityRole="button"
            onPress={() => router.push('/(main)/profile' as never)}
          >
            <UserAvatar size={34} style={styles.avatar} />
          </Pressable>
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

        {/* History List */}
        <View style={styles.historyList}>
          {loading ? (
            <View style={styles.stateContainer}>
              <ActivityIndicator size="small" color="#0060A9" />
              <Text style={styles.stateText}>Đang tải lịch sử...</Text>
            </View>
          ) : error ? (
            <View style={styles.stateContainer}>
              <Ionicons name="alert-circle-outline" size={32} color="#EF4444" />
              <Text style={styles.errorText}>{error}</Text>
              <Pressable style={styles.retryBtn} onPress={fetchConversations}>
                <Text style={styles.retryBtnText}>Thử lại</Text>
              </Pressable>
            </View>
          ) : filteredItems.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Ionicons
                name="chatbox-ellipses-outline"
                size={48}
                color="#CBD5E1"
              />
              <Text style={styles.emptyText}>
                {searchQuery ? 'Không tìm thấy cuộc trò chuyện nào' : 'Chưa có cuộc trò chuyện nào'}
              </Text>
              <Pressable
                style={styles.startChatBtn}
                onPress={() => router.push('/chat' as any)}
              >
                <Text style={styles.startChatBtnText}>Bắt đầu chat với AI</Text>
              </Pressable>
            </View>
          ) : (
            filteredItems.map((item) => (
              <Pressable
                key={item.id}
                style={styles.historyCard}
                onPress={() => handleOpenChat(item)}
              >
                {/* Icon avatar */}
                <View
                  style={[
                    styles.cardIconBox,
                    { backgroundColor: item.tripId ? '#EFF6FF' : '#F0FDF4' },
                  ]}
                >
                  <Ionicons
                    name={item.tripId ? 'map-outline' : 'sparkles-outline'}
                    size={20}
                    color={item.tripId ? '#2563EB' : '#16A34A'}
                  />
                </View>

                {/* Text content */}
                <View style={styles.cardContent}>
                  <View style={styles.cardHeaderRow}>
                    <Text style={styles.cardTitle} numberOfLines={1}>
                      {item.title || 'Cuộc trò chuyện với AI'}
                    </Text>
                    <Text style={styles.cardTime}>
                      {new Date(item.updatedAt).toLocaleDateString('vi-VN')}
                    </Text>
                  </View>
                  <Text style={styles.cardSubtitle} numberOfLines={2}>
                    {item.lastMessage || 'Bắt đầu lên lịch trình và khám phá cùng WeGo AI.'}
                  </Text>
                </View>

                <Pressable
                  style={styles.deleteBtn}
                  onPress={() => handleDeleteConversation(item.id, item.title)}
                  hitSlop={8}
                >
                  <Ionicons name="trash-outline" size={16} color="#94A3B8" />
                </Pressable>
              </Pressable>
            ))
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
            onPress={() => router.push('/chat' as any)}
          >
            <Text style={styles.promoBtnText}>Thử ngay</Text>
          </Pressable>
        </View>
      </ScrollView>

      {/* Nút quay lại trang chat trước đó ở dưới cùng */}
      <View style={styles.bottomBarContainer}>
        <Pressable
          style={styles.backToChatBtn}
          onPress={handleBackToChat}
        >
          <LinearGradient
            colors={['#004481', '#0060A9', '#0284C7']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.backToChatGradient}
          >
            <Ionicons name="arrow-back" size={18} color="#FFFFFF" />
            <Text style={styles.backToChatText}>Quay lại đoạn chat trước đó</Text>
            <Ionicons name="chatbubbles" size={18} color="#FFFFFF" />
          </LinearGradient>
        </Pressable>
      </View>

      {/* Bottom Navigation Bar */}
      <BottomNavBar />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#F5F9FF',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.white,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.inputBg,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.separator,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: Colors.blue400,
  },
  scrollContainer: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.full,
    paddingHorizontal: Spacing.md,
    height: 46,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: Spacing.md,
    shadowColor: '#0060A9',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: FontSize.sm,
    color: '#0F172A',
  },
  historyList: {
    gap: 10,
    marginBottom: Spacing.lg,
  },
  stateContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xxl,
    gap: 8,
  },
  stateText: {
    fontSize: FontSize.sm,
    color: '#64748B',
  },
  errorText: {
    fontSize: FontSize.sm,
    color: '#EF4444',
    textAlign: 'center',
  },
  retryBtn: {
    backgroundColor: '#0066CC',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: BorderRadius.sm,
    marginTop: 4,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: FontSize.xs,
    fontWeight: '700',
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: Spacing.xxl,
    gap: 10,
  },
  emptyText: {
    fontSize: FontSize.sm,
    color: '#94A3B8',
  },
  startChatBtn: {
    backgroundColor: '#0066CC',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: BorderRadius.md,
  },
  startChatBtnText: {
    color: '#FFFFFF',
    fontSize: FontSize.xs,
    fontWeight: '700',
  },
  historyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.md,
    padding: Spacing.sm + 2,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  cardIconBox: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardContent: {
    flex: 1,
    gap: 2,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardTitle: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: '#0F172A',
    flex: 1,
    marginRight: 6,
  },
  cardTime: {
    fontSize: 10,
    color: '#94A3B8',
  },
  cardSubtitle: {
    fontSize: FontSize.xs,
    color: '#64748B',
    lineHeight: 16,
  },
  deleteBtn: {
    padding: 6,
  },
  promoBanner: {
    backgroundColor: '#0060A9',
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    gap: 6,
  },
  promoSubtitle: {
    fontSize: 10,
    fontWeight: '800',
    color: '#93C5FD',
    letterSpacing: 1,
  },
  promoTitle: {
    fontSize: FontSize.lg,
    fontWeight: '800',
    color: '#FFFFFF',
    lineHeight: 24,
  },
  promoBtn: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    marginTop: 6,
  },
  promoBtnText: {
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: '#0060A9',
  },
  bottomBarContainer: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xs,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  backToChatBtn: {
    borderRadius: BorderRadius.full,
    overflow: 'hidden',
    shadowColor: '#0060A9',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 4,
  },
  backToChatGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: Spacing.lg,
  },
  backToChatText: {
    color: '#FFFFFF',
    fontSize: FontSize.sm,
    fontWeight: '700',
  },
});
