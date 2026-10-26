import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { aiApi } from '@/features/ai/api/ai.api';
import { getFriendlyErrorMessage } from '@/lib/api-client';
import { router } from '@/lib/navigation';
import { Colors, FontSize, Spacing } from '@/lib/theme';
import { useResponsiveLayout } from '@/lib/responsive-layout';
import type { ConversationMessageItem } from '@/lib/types/api.types';
import { toast } from '@/components/ui/Toast';
import { SUGGESTION_CARDS, type ChatSuggestion } from './data';
import {
  ChatBubbleContent,
  PlaceCardList,
  QuickActionChips,
  type PlaceCardItem,
  type ActionChipItem,
} from '@/features/ai/components';

const SUGGESTION_ROWS = [SUGGESTION_CARDS.slice(0, 2), SUGGESTION_CARDS.slice(2, 4)];

export default function ChatScreen() {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();
  const layout = useResponsiveLayout();
  const stackedHeader = layout.pageWidth / layout.fontScale < 280;

  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ conversationId?: string }>();
  const [conversationId, setConversationId] = useState<number | null>(
    params.conversationId ? Number(params.conversationId) : null,
  );

  const [messages, setMessages] = useState<ConversationMessageItem[]>([]);
  const [initialLoading, setInitialLoading] = useState(Boolean(params.conversationId));
  const [sending, setSending] = useState(false);
  const [streamingStatus, setStreamingStatus] = useState<string>('');
  const [failedMessage, setFailedMessage] = useState<{
    content: string;
    clientMessageId: string;
  } | null>(null);
  const lastClientMessageIdRef = useRef<string>('');
  const abortStreamRef = useRef<(() => void) | null>(null);
  const [input, setInput] = useState('');
  const [buildingTrip, setBuildingTrip] = useState(false);
  const [selectedPlaceIds, setSelectedPlaceIds] = useState<number[]>([]);
  const scrollRef = useRef<ScrollView>(null);

  // Pulse animation cho chấm xanh "Trực tuyến"
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 0.35,
          duration: 900,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 900,
          useNativeDriver: true,
        }),
      ]),
    );
    pulseLoop.start();
    return () => {
      pulseLoop.stop();
      if (abortStreamRef.current) {
        abortStreamRef.current();
      }
    };
  }, [pulseAnim]);

  const loadedConvIdRef = useRef<number | null>(
    params.conversationId ? Number(params.conversationId) : null,
  );
  const isSendingRef = useRef<boolean>(false);

  const loadConversation = useCallback(async (id: number) => {
    try {
      setInitialLoading(true);
      const conv = await aiApi.getConversation(id);
      setMessages((prev) => {
        if (conv.messages && conv.messages.length > 0) {
          return conv.messages;
        }
        return prev;
      });
    } catch (err: any) {
      toast.error(getFriendlyErrorMessage(err) || 'Không thể tải cuộc trò chuyện.');
    } finally {
      setInitialLoading(false);
    }
  }, []);

  useEffect(() => {
    const targetId = params.conversationId ? Number(params.conversationId) : null;
    if (targetId && loadedConvIdRef.current !== targetId) {
      loadedConvIdRef.current = targetId;
      setConversationId(targetId);
      loadConversation(targetId);
    } else if (targetId && messages.length === 0) {
      loadConversation(targetId);
    }
  }, [params.conversationId, loadConversation, messages.length]);

  const handleSend = useCallback(
    async (textToSend?: string, retryClientMessageId?: string) => {
      const content = (textToSend ?? input).trim();
      if (!content || sending || isSendingRef.current) return;
      isSendingRef.current = true;
      if (content.length > 1000) {
        toast.warning(
          'Nội dung tin nhắn không được vượt quá 1,000 ký tự. Vui lòng rút gọn lại.',
          'Tin nhắn quá dài',
        );
        isSendingRef.current = false;
        return;
      }

      if (!retryClientMessageId) {
        setInput('');
      }

      let currentConvId = conversationId;

      // Optimistic user message
      const tempUserMsg: ConversationMessageItem = {
        id: Date.now(),
        conversationId: currentConvId || 0,
        role: 'user',
        content,
        createdAt: new Date().toISOString(),
      };

      const clientMessageId =
        retryClientMessageId || `cmsg_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
      lastClientMessageIdRef.current = clientMessageId;

      if (!retryClientMessageId) {
        setMessages((prev) => [...prev, tempUserMsg]);
      }
      setSending(true);
      setStreamingStatus('AI đang chuẩn bị xử lý...');
      setFailedMessage(null);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);

      try {
        if (!currentConvId) {
          const created = await aiApi.createConversation(
            content.length > 30 ? `${content.substring(0, 30)}...` : content,
          );
          currentConvId = created.id;
          loadedConvIdRef.current = created.id;
          setConversationId(created.id);
        }

        const activeConvId = currentConvId;
        const tempAiId = -Date.now();
        let accumulatedContent = '';

        abortStreamRef.current = aiApi.sendMessageStream(activeConvId, content, clientMessageId, {
          onStatus: (_stage, message) => {
            setStreamingStatus(message);
          },
          onTextDelta: (delta) => {
            accumulatedContent += delta;
            setMessages((prev) => {
              const existingAi = prev.find((m) => m.id === tempAiId);
              if (existingAi) {
                return prev.map((m) =>
                  m.id === tempAiId ? { ...m, content: accumulatedContent } : m,
                );
              } else {
                const newAiMsg: ConversationMessageItem = {
                  id: tempAiId,
                  conversationId: activeConvId,
                  role: 'assistant',
                  content: accumulatedContent,
                  createdAt: new Date().toISOString(),
                };
                return [...prev, newAiMsg];
              }
            });
            setTimeout(() => scrollRef.current?.scrollToEnd({ animated: false }), 40);
          },
          onSuggestedPlaces: (places) => {
            setMessages((prev) =>
              prev.map((m) => (m.id === tempAiId ? { ...m, suggestedPlaces: places } : m)),
            );
          },
          onDone: (messageId) => {
            setMessages((prev) =>
              prev.map((m) => (m.id === tempAiId ? { ...m, id: messageId } : m)),
            );
            isSendingRef.current = false;
            setSending(false);
            setStreamingStatus('');
            setFailedMessage(null);
            abortStreamRef.current = null;
            setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
          },
          onError: (err) => {
            isSendingRef.current = false;
            toast.error(
              getFriendlyErrorMessage(err) || err?.message || 'Mất kết nối với trợ lý AI.',
              'Lỗi kết nối',
            );
            setSending(false);
            setStreamingStatus('');
            abortStreamRef.current = null;
            setFailedMessage({ content, clientMessageId });
            if (!accumulatedContent && !retryClientMessageId) {
              setMessages((prev) =>
                prev.filter((m) => m.id !== tempUserMsg.id && m.id !== tempAiId),
              );
            }
          },
        });
      } catch (err: any) {
        isSendingRef.current = false;
        toast.error(
          getFriendlyErrorMessage(err) || err?.message || 'Không thể kết nối với trợ lý AI.',
          'Lỗi gửi tin',
        );
        setMessages((prev) => prev.filter((m) => m.id !== tempUserMsg.id));
        setSending(false);
        setStreamingStatus('');
      }
    },
    [input, sending, conversationId],
  );

  const handleToggleSelectPlace = useCallback((place: PlaceCardItem) => {
    if (!place.placeCacheId) return;
    setSelectedPlaceIds((prev) =>
      prev.includes(place.placeCacheId!)
        ? prev.filter((id) => id !== place.placeCacheId)
        : [...prev, place.placeCacheId!],
    );
  }, []);

  const handlePressPlaceDetail = useCallback((place: PlaceCardItem) => {
    router.push({
      pathname: '/place-detail' as any,
      params: {
        googlePlaceId: place.googlePlaceId,
        id: place.placeCacheId ? String(place.placeCacheId) : undefined,
        name: place.name,
      },
    });
  }, []);

  const handleCreatePlanFromChat = useCallback(async () => {
    if (!conversationId) {
      toast.info('Hãy trò chuyện với AI một vài câu để có thông tin chuyến đi.');
      return;
    }

    try {
      setBuildingTrip(true);
      // Tìm tin nhắn gần nhất có id số để thỏa mãn DTO Backend
      const validMsg = [...messages].reverse().find((m) => typeof m.id === 'number' && m.id > 0);

      const draft = await aiApi.buildTripDraft(conversationId, {
        messageId: validMsg?.id,
        selectedPlaceIds: selectedPlaceIds.length > 0 ? selectedPlaceIds.map(String) : undefined,
      });

      const budgetInMillions = draft.budget
        ? Math.max(1, Math.round(Number(draft.budget) / 1000000))
        : '';

      // Chuyển thẳng sang trang tạo chuyến không qua modal popup
      router.push({
        pathname: '/(main)/trip' as any,
        params: {
          destination: draft.destination || '',
          days: String(draft.numberOfDays || 1),
          budget: String(budgetInMillions),
          numberOfPeople: String(draft.numberOfPeople || 2),
          travelCompanion: draft.travelCompanion || '',
          interests: (draft.interests || []).join(','),
          startDate: draft.startDate || '',
          selectedPlaceIds: (draft.selectedPlaceIds || []).join(','),
          suggestedPlaceNames: (draft.suggestedPlaceNames || []).join(','),
        },
      });
    } catch (err: any) {
      toast.error(
        getFriendlyErrorMessage(err) ||
          err?.message ||
          'Không đủ thông tin để tạo lịch trình từ cuộc trò chuyện này.',
        'Lỗi tạo lịch trình',
      );
    } finally {
      setBuildingTrip(false);
    }
  }, [conversationId, messages, selectedPlaceIds]);

  // Tìm tin nhắn AI gần nhất để sinh Quick Action Chips ngữ cảnh
  const latestAiMessage = useMemo(() => {
    return [...messages].reverse().find((m) => m.role !== 'user');
  }, [messages]);

  const quickActionChips: ActionChipItem[] = useMemo(() => {
    if (!latestAiMessage) return [];

    const chips: ActionChipItem[] = [];
    const hasPlaces = Boolean(
      latestAiMessage.suggestedPlaces && latestAiMessage.suggestedPlaces.length > 0,
    );

    if (hasPlaces) {
      chips.push({
        id: 'build-trip',
        label: 'Điền form lịch trình',
        iconName: 'calendar-outline',
        isPrimary: true,
        onPress: handleCreatePlanFromChat,
      });
      chips.push({
        id: 'more-places',
        label: 'Gợi ý thêm địa điểm',
        iconName: 'search-outline',
        onPress: () => handleSend('Gợi ý thêm cho mình một vài địa điểm khác nhé'),
      });
      chips.push({
        id: 'nearby-food',
        label: 'Tìm quán ăn ngon gần đó',
        iconName: 'restaurant-outline',
        onPress: () => handleSend('Có quán ăn ngon hay cafe đẹp nào gần các địa điểm này không?'),
      });
    } else if (messages.length >= 2) {
      chips.push({
        id: 'build-trip-general',
        label: 'Tiếp tục tạo lịch trình',
        iconName: 'calendar-outline',
        isPrimary: true,
        onPress: handleCreatePlanFromChat,
      });
      chips.push({
        id: 'ask-places',
        label: 'Gợi ý địa điểm cụ thể',
        iconName: 'location-outline',
        onPress: () => handleSend('Gợi ý cho mình các địa điểm cụ thể và nổi bật ở đây nhé'),
      });
      chips.push({
        id: 'optimize-budget',
        label: 'Tối ưu ngân sách chuyến đi',
        iconName: 'cash-outline',
        onPress: () => handleSend('Làm sao để tối ưu chi phí và ngân sách cho chuyến đi này?'),
      });
    }

    return chips;
  }, [latestAiMessage, messages.length, handleCreatePlanFromChat, handleSend]);

  const headerInfo = (
    <View style={[styles.headerInfo, stackedHeader && styles.headerInfoStacked]}>
      <Text style={styles.headerTitle}>WeGo AI Assistant</Text>
      <View style={styles.statusRow}>
        {/* Chấm xanh có hiệu ứng nhấp nháy pulse */}
        <Animated.View style={[styles.statusDot, { opacity: pulseAnim }]} />
        <Text style={styles.statusText}>Trực tuyến</Text>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      {/* 1. Header nâng cấp với Gradient xanh dương, bo góc dưới tạo chiều sâu */}
      <LinearGradient
        colors={['#004481', '#0060A9', '#0284C7']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.headerGradient}
      >
        <View style={styles.headerRow}>
          <Pressable style={styles.headerGlassBtn} onPress={() => router.back()} hitSlop={8}>
            <Ionicons name="arrow-back" size={22} color={themeColor('#FFFFFF')} />
          </Pressable>

          {/* Avatar La bàn dẫn đường du lịch với viền Glow nhẹ */}
          <View style={styles.avatarGlowContainer}>
            <LinearGradient
              colors={['#38BDF8', '#0284C7', '#0369A1']}
              style={styles.avatarGradient}
            >
              <Ionicons name="compass-outline" size={20} color={themeColor('#FFFFFF')} />
            </LinearGradient>
          </View>

          {!stackedHeader && headerInfo}

          <Pressable
            style={styles.headerGlassBtn}
            onPress={() => router.push('/chat-history' as any)}
            hitSlop={8}
          >
            <Ionicons name="time-outline" size={22} color={themeColor('#FFFFFF')} />
          </Pressable>
        </View>
        {stackedHeader && headerInfo}
      </LinearGradient>

      {/* 2. Main Chat Area */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
      >
        {initialLoading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={themeColor('#0060A9')} />
            <Text style={styles.loadingText}>Đang tải nội dung hội thoại...</Text>
          </View>
        ) : (
          <ScrollView
            ref={scrollRef}
            style={styles.chatScroll}
            contentContainerStyle={[
              styles.chatContent,
              { width: layout.pageWidth, paddingHorizontal: layout.gutter },
            ]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            onContentSizeChange={() => {
              if (messages.length > 0) scrollRef.current?.scrollToEnd({ animated: true });
            }}
          >
            {messages.length === 0 ? (
              <View style={styles.welcomeContainer}>
                {/* Illustration minh họa du lịch 3D/Flat tông xanh */}
                <View style={styles.illustrationHero}>
                  <LinearGradient
                    colors={[
                      themeColor('#E0F2FE', 'background'),
                      themeColor('#BAE6FD', 'background'),
                      themeColor('#7DD3FC', 'background'),
                    ]}
                    style={styles.illustrationCircle}
                  >
                    <Ionicons
                      name="airplane"
                      size={38}
                      color={themeColor('#0060A9')}
                      style={styles.planeIcon}
                    />
                    <View style={styles.miniGlobeBadge}>
                      <Ionicons name="earth" size={18} color={themeColor('#0284C7')} />
                    </View>
                    <View style={styles.miniSparkleBadge}>
                      <Ionicons name="sparkles" size={14} color={themeColor('#F59E0B')} />
                    </View>
                  </LinearGradient>
                </View>

                {/* Tiêu đề "Xin chào!" font đậm lớn + emoji vẫy tay */}
                <Text style={styles.welcomeTitle}>Xin chào! 👋</Text>
                <Text style={styles.welcomeSubtitle}>
                  Tôi là trợ lý AI du lịch WeGo. Hãy hỏi tôi về địa điểm, ẩm thực, lịch trình hoặc
                  nhờ tối ưu chi phí cho bạn.
                </Text>

                {/* Gợi ý câu hỏi dạng Lưới 2 Cột (Grid 2x2) bo góc 18px với icon riêng biệt */}
                <View style={styles.suggestionsWrapper}>
                  <Text style={styles.suggestionsHeader}>Gợi ý cho chuyến đi của bạn:</Text>

                  <View style={styles.suggestionGrid}>
                    {SUGGESTION_ROWS.map((row, rowIndex) => (
                      <View
                        key={rowIndex}
                        style={styles.suggestionRow}
                        testID={`chat-suggestion-row-${rowIndex}`}
                      >
                        {row.map((item: ChatSuggestion) => (
                          <Pressable
                            key={item.id}
                            testID={`chat-suggestion-${item.id}`}
                            accessibilityRole="button"
                            style={({ pressed }) => [
                              styles.gridCard,
                              pressed && styles.gridCardPressed,
                            ]}
                            onPress={() => handleSend(item.prompt)}
                          >
                            <View
                              style={[
                                styles.gridIconWrap,
                                { backgroundColor: themeColor(item.badgeBg, 'background') },
                              ]}
                            >
                              <Ionicons
                                name={item.icon}
                                size={20}
                                color={themeColor(item.iconColor)}
                              />
                            </View>
                            <Text style={styles.gridCardTitle}>{item.title}</Text>
                            <Text style={styles.gridCardSubtitle}>{item.subtitle}</Text>
                          </Pressable>
                        ))}
                      </View>
                    ))}
                  </View>
                </View>
              </View>
            ) : (
              messages.map((msg) => {
                const isUser = msg.role === 'user';
                const timeStr = msg.createdAt
                  ? new Date(msg.createdAt).toLocaleTimeString('vi-VN', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : '';

                if (isUser) {
                  return (
                    <View key={msg.id} style={styles.userBubbleContainer}>
                      <View style={styles.userBubble}>
                        <ChatBubbleContent content={msg.content} isUser />
                        {timeStr ? <Text style={styles.userTimeText}>{timeStr}</Text> : null}
                      </View>
                    </View>
                  );
                }

                return (
                  <View key={msg.id} style={styles.aiMessageWrapper}>
                    <View style={styles.aiMessageContainer}>
                      <View style={styles.aiMessageAvatar}>
                        <Ionicons name="compass-outline" size={14} color={themeColor('#FFFFFF')} />
                      </View>
                      <View style={styles.aiBubble}>
                        <ChatBubbleContent content={msg.content} />
                        {timeStr ? <Text style={styles.aiTimeText}>{timeStr}</Text> : null}
                      </View>
                    </View>

                    {/* Place Cards Carousel nếu AI gợi ý địa điểm (Phase 3) */}
                    {msg.suggestedPlaces && msg.suggestedPlaces.length > 0 && (
                      <View style={styles.placeCardsWrapper}>
                        <PlaceCardList
                          places={msg.suggestedPlaces}
                          selectedPlaceIds={selectedPlaceIds}
                          onToggleSelectPlace={handleToggleSelectPlace}
                          onPressPlaceDetail={handlePressPlaceDetail}
                        />
                      </View>
                    )}
                  </View>
                );
              })
            )}

            {/* Quick Action Chips cho tin nhắn mới nhất (Phase 4) */}
            {!sending && messages.length > 0 && quickActionChips.length > 0 && (
              <QuickActionChips chips={quickActionChips} />
            )}

            {sending && (
              <View style={styles.aiTypingContainer}>
                <ActivityIndicator size="small" color={themeColor('#0060A9')} />
                <Text style={styles.aiTypingText}>
                  {streamingStatus || 'WeGo AI đang suy nghĩ câu trả lời...'}
                </Text>
              </View>
            )}

            {/* Build Trip Button CTA if conversation has messages */}
            {messages.length >= 2 && (
              <View style={styles.buildTripCtaContainer}>
                <Pressable
                  style={[styles.buildTripBtn, buildingTrip && styles.buildTripBtnDisabled]}
                  onPress={handleCreatePlanFromChat}
                  disabled={buildingTrip}
                >
                  <LinearGradient
                    colors={['#16A34A', '#22C55E']}
                    style={styles.buildTripGradient}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                  >
                    <Ionicons name="calendar-outline" size={18} color={themeColor('#FFFFFF')} />
                    <View style={styles.buildTripBtnContent}>
                      <Text style={styles.buildTripBtnText}>
                        {buildingTrip ? 'Đang chuẩn bị form...' : 'Tiếp tục tạo lịch trình'}
                      </Text>
                      <Text style={styles.buildTripBtnSubtext}>
                        Điền sẵn form · Chưa trừ credit
                      </Text>
                    </View>
                  </LinearGradient>
                </Pressable>
              </View>
            )}
          </ScrollView>
        )}

        {/* Banner thử lại nếu bị mất mạng hoặc lỗi stream */}
        {failedMessage && !sending && (
          <View style={styles.retryBanner}>
            <Ionicons name="cloud-offline-outline" size={16} color={themeColor('#DC2626')} />
            <Text style={styles.retryBannerText} numberOfLines={1}>
              Mất kết nối với AI. Nhấn để tiếp tục:
            </Text>
            <Pressable
              style={styles.retryBtn}
              onPress={() => handleSend(failedMessage.content, failedMessage.clientMessageId)}
            >
              <Text style={styles.retryBtnText}>Thử lại</Text>
            </Pressable>
          </View>
        )}

        {/* 3. Thanh nhập liệu Pill-Shape với icon microphone & đính kèm ảnh */}
        <View
          style={[
            styles.inputSection,
            {
              width: layout.pageWidth,
              paddingHorizontal: layout.gutter,
              paddingBottom: Math.max(insets.bottom, 12),
            },
          ]}
        >
          <View style={styles.inputPillContainer}>
            <TextInput
              style={styles.pillTextInput}
              placeholder="Hỏi về địa điểm, tour, ẩm thực..."
              placeholderTextColor={themeColor(Colors.textMuted)}
              value={input}
              onChangeText={setInput}
              multiline
              maxLength={1000}
              editable={!sending}
            />

            <Pressable
              style={styles.inlineIconBtn}
              onPress={() =>
                toast.info(
                  'Bạn có thể nói trực tiếp qua bàn phím của điện thoại.',
                  'Nhận diện giọng nói',
                )
              }
              hitSlop={6}
            >
              <Ionicons name="mic-outline" size={21} color={themeColor('#64748B')} />
            </Pressable>
          </View>

          {/* Nút gửi dùng Gradient xanh dương với icon mũi tên trắng và Shadow nổi */}
          <Pressable
            style={[styles.sendBtn, (!input.trim() || sending) && styles.sendBtnDisabled]}
            onPress={() => handleSend()}
            disabled={!input.trim() || sending}
          >
            <LinearGradient
              colors={!input.trim() || sending ? ['#CBD5E1', '#94A3B8'] : ['#0058A8', '#0284C7']}
              style={styles.sendBtnGradient}
            >
              <Ionicons name="arrow-up" size={20} color={themeColor('#FFFFFF')} />
            </LinearGradient>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#F5F9FF', // Nền xanh rất nhạt đồng bộ tông màu WeGo
  },

  // 1. Header Gradient & Shadow
  headerGradient: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 4,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    gap: 10,
    shadowColor: '#004B87',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 6,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerGlassBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarGlowContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.4)',
    shadowColor: '#38BDF8',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 8,
    elevation: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarGradient: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerInfo: {
    minWidth: 0,
    flex: 1,
  },
  headerInfoStacked: {
    flex: 0,
    alignSelf: 'stretch',
  },
  headerTitle: {
    fontSize: FontSize.base,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#4ADE80', // Xanh lá tươi
  },
  statusText: {
    fontSize: FontSize.xs,
    color: '#E0F2FE',
    fontWeight: '600',
  },

  // 2. Chat Scroll & Content
  chatScroll: {
    flex: 1,
    backgroundColor: '#F5F9FF',
  },
  chatContent: {
    alignSelf: 'center',
    padding: Spacing.md,
    gap: 14,
    paddingBottom: Spacing.xl,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: FontSize.sm,
    color: '#64748B',
  },

  // Welcome State Area
  welcomeContainer: {
    alignItems: 'center',
    paddingVertical: Spacing.md,
    gap: 10,
  },
  illustrationHero: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 6,
  },
  illustrationCircle: {
    width: 86,
    height: 86,
    borderRadius: 43,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: '#FFFFFF',
    shadowColor: '#0284C7',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 4,
    position: 'relative',
  },
  planeIcon: {
    transform: [{ rotate: '-25deg' }],
  },
  miniGlobeBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E0F2FE',
    elevation: 2,
  },
  miniSparkleBadge: {
    position: 'absolute',
    top: -2,
    left: -2,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#FEF3C7',
    elevation: 2,
  },
  welcomeTitle: {
    fontSize: FontSize.lg + 2,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
    marginTop: 4,
  },
  welcomeSubtitle: {
    fontSize: FontSize.xs + 1,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: Spacing.md,
  },

  // 2x2 Suggestion Grid
  suggestionsWrapper: {
    width: '100%',
    marginTop: Spacing.md,
    gap: 10,
  },
  suggestionsHeader: {
    fontSize: FontSize.xs + 1,
    fontWeight: '700',
    color: '#334155',
    marginLeft: 2,
  },
  suggestionGrid: {
    gap: 10,
  },
  suggestionRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 10,
  },
  gridCard: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0060A9',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
    gap: 6,
  },
  gridCardPressed: {
    backgroundColor: '#EFF6FF',
    transform: [{ scale: 0.97 }],
  },
  gridIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  gridCardTitle: {
    fontSize: FontSize.xs + 1,
    fontWeight: '700',
    color: '#0F172A',
  },
  gridCardSubtitle: {
    fontSize: FontSize.xs - 1,
    color: '#64748B',
    lineHeight: 16,
  },

  // Chat Bubbles
  userBubbleContainer: {
    alignSelf: 'flex-end',
    maxWidth: '82%',
  },
  userBubble: {
    backgroundColor: '#0060A9',
    borderRadius: 18,
    borderBottomRightRadius: 4,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 8,
    shadowColor: '#0060A9',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 2,
    minWidth: 72,
  },
  userBubbleText: {
    color: '#FFFFFF',
    fontSize: FontSize.sm,
    lineHeight: 20,
  },
  userTimeText: {
    fontSize: 10,
    fontWeight: '500',
    color: '#DCEBFA',
    alignSelf: 'flex-end',
    marginTop: 2,
    lineHeight: 14,
  },
  aiMessageContainer: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    maxWidth: '88%',
    gap: 8,
  },
  aiMessageAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#0284C7',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  aiBubble: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderBottomLeftRadius: 4,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
    minWidth: 72,
  },
  aiBubbleText: {
    color: '#1E293B',
    fontSize: FontSize.sm,
    lineHeight: 21,
  },
  aiTimeText: {
    fontSize: 10,
    fontWeight: '500',
    color: '#94A3B8',
    alignSelf: 'flex-end',
    marginTop: 2,
    lineHeight: 14,
  },
  aiTypingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginLeft: 32,
  },
  aiTypingText: {
    fontSize: FontSize.xs,
    color: '#64748B',
  },

  // Build Trip CTA
  buildTripCtaContainer: {
    marginVertical: Spacing.sm,
    alignItems: 'center',
  },
  buildTripBtn: {
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: '#16A34A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  buildTripGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
    gap: 8,
  },
  buildTripBtnDisabled: {
    opacity: 0.6,
  },
  buildTripBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: FontSize.xs + 1,
  },
  buildTripBtnContent: {
    alignItems: 'flex-start',
  },
  buildTripBtnSubtext: {
    color: '#DCFCE7',
    fontSize: 10,
    fontWeight: '500',
    marginTop: 1,
  },
  aiMessageWrapper: {
    marginBottom: Spacing.sm,
  },
  placeCardsWrapper: {
    marginLeft: 32,
    marginTop: 4,
  },

  // 3. Input Section Pill Shape
  inputSection: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.xs + 4,
    borderTopWidth: 1,
    borderTopColor: '#EBF2FA',
    gap: 10,
  },
  inputPillContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 26,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'ios' ? 4 : 2,
  },
  inlineIconBtn: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
  pillTextInput: {
    flex: 1,
    maxHeight: 100,
    minHeight: 38,
    paddingHorizontal: 8,
    fontSize: FontSize.sm,
    color: '#0F172A',
  },
  sendBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    overflow: 'hidden',
    shadowColor: '#0060A9',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 4,
  },
  sendBtnGradient: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    shadowOpacity: 0,
    elevation: 0,
  },
  retryBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF2F2',
    borderTopWidth: 1,
    borderTopColor: '#FEE2E2',
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 8,
  },
  retryBannerText: {
    flex: 1,
    fontSize: 12,
    color: '#991B1B',
    fontWeight: '500',
  },
  retryBtn: {
    backgroundColor: '#DC2626',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 8,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
});
