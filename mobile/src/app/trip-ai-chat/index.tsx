import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import { tripsApi } from '@/features/trips/api/trips.api';
import { router } from '@/lib/navigation';
import { FontSize, Spacing } from '@/lib/theme';
import type {
  ConversationMessageItem,
  TripDetailResponse,
} from '@/lib/types/api.types';
import { TRIP_EDIT_SUGGESTIONS } from './data';

interface ParsedPlace {
  placeCacheId?: string;
  aiPlaceName?: string;
  name?: string;
  aiDescription?: string;
  description?: string;
  arrivalTime?: string;
  duration?: number;
  transportation?: string;
  note?: string;
}

interface ParsedDay {
  dayNumber?: number;
  title?: string;
  places?: ParsedPlace[];
}

interface ParsedItinerary {
  days: ParsedDay[];
}

function parseItinerary(content: string): { itinerary: ParsedItinerary | null; cleanText: string } {
  if (!content) return { itinerary: null, cleanText: '' };

  let jsonStr = '';
  const fenceMatch = content.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
  if (fenceMatch) {
    jsonStr = fenceMatch[1];
  } else {
    const firstBrace = content.indexOf('{');
    const lastBrace = content.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      jsonStr = content.substring(firstBrace, lastBrace + 1);
    }
  }

  if (jsonStr) {
    try {
      const parsed = JSON.parse(jsonStr);
      if (parsed && Array.isArray(parsed.days) && parsed.days.length > 0) {
        let clean = content
          .replace(/```(?:json)?\s*[\s\S]*?\s*```/g, '')
          .trim();
        if (clean.includes(jsonStr)) {
          clean = clean.replace(jsonStr, '').trim();
        }
        return { itinerary: parsed, cleanText: clean };
      }
    } catch {
      // not JSON
    }
  }

  return { itinerary: null, cleanText: content };
}

function formatMiniTime(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/^\d{1,2}:\d{2}$/.test(trimmed)) return trimmed;
  const match = trimmed.match(/T(\d{2}):(\d{2})/);
  if (match) return `${match[1]}:${match[2]}`;
  return null;
}

function ItineraryPreviewCard({
  itinerary,
  onViewDetail,
}: {
  itinerary: ParsedItinerary;
  onViewDetail: () => void;
}) {
  const [expandedDay, setExpandedDay] = useState<number | null>(
    itinerary.days[0]?.dayNumber ?? 1
  );

  return (
    <View style={styles.itineraryCard}>
      <LinearGradient
        colors={['#0052B4', '#0070E0']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.itineraryCardHeader}
      >
        <View style={styles.itineraryHeaderIcon}>
          <Ionicons name="sparkles" size={15} color="#FFFFFF" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.itineraryCardTitle}>Lịch trình đã được cập nhật</Text>
          <Text style={styles.itineraryCardSubtitle}>
            {itinerary.days.length} ngày khám phá • Tự động lưu
          </Text>
        </View>
      </LinearGradient>

      <View style={styles.itineraryDaysList}>
        {itinerary.days.map((day, dIdx) => {
          const dayNum = day.dayNumber ?? dIdx + 1;
          const isExpanded = expandedDay === dayNum || itinerary.days.length === 1;
          const placesCount = day.places?.length ?? 0;

          return (
            <View key={dIdx} style={styles.itineraryDayBlock}>
              <Pressable
                style={styles.itineraryDayHeader}
                onPress={() => setExpandedDay(isExpanded ? null : dayNum)}
              >
                <View style={styles.itineraryDayBadge}>
                  <Text style={styles.itineraryDayBadgeText}>Ngày {dayNum}</Text>
                </View>
                <Text style={styles.itineraryDayTitle} numberOfLines={1}>
                  {day.title || `Khám phá ngày ${dayNum}`}
                </Text>
                <Text style={styles.itineraryPlacesCount}>{placesCount} điểm</Text>
                <Ionicons
                  name={isExpanded ? 'chevron-up' : 'chevron-down'}
                  size={15}
                  color="#64748B"
                />
              </Pressable>

              {isExpanded && day.places && day.places.length > 0 && (
                <View style={styles.itineraryPlacesList}>
                  {day.places.map((place, pIdx) => {
                    const placeName = place.aiPlaceName || place.name || 'Địa điểm';
                    const timeStr = formatMiniTime(place.arrivalTime);
                    return (
                      <View key={pIdx} style={styles.itineraryPlaceItem}>
                        <View style={styles.itineraryPlaceBullet}>
                          <Ionicons name="location" size={12} color="#0052B4" />
                        </View>
                        <View style={{ flex: 1 }}>
                          <View style={styles.itineraryPlaceNameRow}>
                            <Text style={styles.itineraryPlaceName} numberOfLines={1}>
                              {placeName}
                            </Text>
                            {timeStr ? (
                              <Text style={styles.itineraryPlaceTime}>{timeStr}</Text>
                            ) : null}
                          </View>
                          {place.duration ? (
                            <Text style={styles.itineraryPlaceDuration}>
                              ⏱ {place.duration} phút
                            </Text>
                          ) : null}
                          {place.note ? (
                            <Text style={styles.itineraryPlaceNote} numberOfLines={2}>
                              💡 {place.note}
                            </Text>
                          ) : null}
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          );
        })}
      </View>

      <Pressable style={styles.viewDetailBtn} onPress={onViewDetail}>
        <Text style={styles.viewDetailBtnText}>Xem trên lịch trình chi tiết</Text>
        <Ionicons name="arrow-forward" size={14} color="#0052B4" />
      </Pressable>
    </View>
  );
}

export default function TripAiChatScreen() {
  const params = useLocalSearchParams<{
    tripId?: string;
    destination?: string;
  }>();

  const tripId = params.tripId ? Number(params.tripId) : null;
  const destination = params.destination || 'Chuyến đi';

  const insets = useSafeAreaInsets();
  const [trip, setTrip] = useState<TripDetailResponse | null>(null);
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ConversationMessageItem[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [input, setInput] = useState('');
  const [converting, setConverting] = useState(false);
  const [undoing, setUndoing] = useState(false);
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
      ])
    );
    pulseLoop.start();
    return () => pulseLoop.stop();
  }, [pulseAnim]);

  const initChat = useCallback(async () => {
    if (!tripId) {
      setInitialLoading(false);
      return;
    }

    try {
      setInitialLoading(true);
      // Fetch trip detail to get edit count and limits
      const tripData = await tripsApi.getTripDetail(tripId);
      setTrip(tripData);

      // Create or get conversation for this trip
      const conv = await aiApi.createConversation(
        `Chỉnh sửa lịch trình: ${tripData.title}`,
        tripId
      );
      setConversationId(conv.id);

      // Load conversation messages
      const fullConv = await aiApi.getConversation(conv.id);
      setMessages(fullConv.messages || []);
    } catch (err: any) {
      Alert.alert(
        'Lỗi khởi tạo',
        err?.response?.data?.message || 'Không thể tải phòng trò chuyện AI.'
      );
    } finally {
      setInitialLoading(false);
    }
  }, [tripId]);

  useEffect(() => {
    initChat();
  }, [initChat]);

  const handleSend = async (textToSend?: string) => {
    const content = (textToSend ?? input).trim();
    if (!content || sending || !conversationId) return;
    setInput('');

    // Check edit limit
    if (trip && trip.usedAIEditCount >= trip.freeAIEditLimit) {
      Alert.alert(
        'Hết lượt chỉnh sửa miễn phí',
        'Bạn đã dùng hết lượt chỉnh sửa AI miễn phí. Bạn có muốn đổi 1 credit để nhận thêm 3 lượt sửa?',
        [
          { text: 'Để sau', style: 'cancel' },
          { text: 'Đổi ngay', onPress: handleConvertCredit },
        ]
      );
      return;
    }

    const tempUserMsg: ConversationMessageItem = {
      id: Date.now(),
      conversationId,
      role: 'user',
      content,
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, tempUserMsg]);
    setSending(true);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);

    try {
      const aiResponse = await aiApi.sendMessage(conversationId, content);

      setMessages((prev) => {
        const filtered = prev.filter((m) => m.id !== tempUserMsg.id);
        return [...filtered, tempUserMsg, aiResponse];
      });

      // Refresh trip detail to update edit counter
      if (tripId) {
        tripsApi.getTripDetail(tripId).then(setTrip).catch(() => { });
      }
    } catch (err: any) {
      Alert.alert(
        'Lỗi phản hồi',
        err?.response?.data?.message || 'AI chưa thể hoàn thành yêu cầu. Vui lòng thử lại.'
      );
      setMessages((prev) => prev.filter((m) => m.id !== tempUserMsg.id));
    } finally {
      setSending(false);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 150);
    }
  };

  const handleConvertCredit = async () => {
    if (!tripId) return;
    try {
      setConverting(true);
      const res = await tripsApi.convertCreditToEdits(tripId);
      Alert.alert('Thành công', res.message || 'Đã thêm lượt chỉnh sửa AI thành công!');
      const updatedTrip = await tripsApi.getTripDetail(tripId);
      setTrip(updatedTrip);
    } catch (err: any) {
      Alert.alert('Lỗi', err?.response?.data?.message || 'Không đủ credit để quy đổi.');
    } finally {
      setConverting(false);
    }
  };

  const handleUndoEdit = (messageId: number) => {
    if (!tripId) return;

    Alert.alert(
      'Hoàn tác chỉnh sửa',
      'Bạn có muốn khôi phục lại lịch trình trước lần sửa đổi này?',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Hoàn tác',
          style: 'destructive',
          onPress: async () => {
            try {
              setUndoing(true);
              await tripsApi.undoEdit(tripId, messageId);
              const updatedTrip = await tripsApi.getTripDetail(tripId);
              setTrip(updatedTrip);
              if (conversationId) {
                const fullConv = await aiApi.getConversation(conversationId);
                setMessages(fullConv.messages || []);
              }
              Alert.alert('Thành công', 'Đã khôi phục lại lịch trình trước đó!');
            } catch (err: any) {
              Alert.alert('Lỗi', err?.response?.data?.message || 'Không thể hoàn tác lịch trình.');
            } finally {
              setUndoing(false);
            }
          },
        },
      ]
    );
  };

  const remainingEdits = trip
    ? Math.max(0, trip.freeAIEditLimit - trip.usedAIEditCount)
    : 0;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      {/* 1. Header Gradient xanh dương, bo góc dưới tạo chiều sâu */}
      <LinearGradient
        colors={['#004481', '#0060A9', '#0284C7']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.headerGradient}
      >
        <Pressable
          style={styles.headerGlassBtn}
          onPress={() => router.back()}
          hitSlop={8}
        >
          <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
        </Pressable>

        {/* 3D Illustration Avatar Bot với viền Glow nhẹ */}
        <View style={styles.avatarGlowContainer}>
          <LinearGradient
            colors={['#38BDF8', '#0284C7', '#0369A1']}
            style={styles.avatarGradient}
          >
            <Ionicons name="sparkles" size={18} color="#FFFFFF" />
          </LinearGradient>
        </View>

        <View style={styles.headerInfo}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {destination}
          </Text>
          <View style={styles.statusRow}>
            <Animated.View style={[styles.statusDot, { opacity: pulseAnim }]} />
            <Text style={styles.statusText}>Trợ lý AI trực tuyến</Text>
          </View>
        </View>
      </LinearGradient>

      {/* AI Edit limit banner */}
      {trip && (
        <View style={styles.limitBanner}>
          <View style={styles.limitInfo}>
            <Ionicons name="sparkles-outline" size={14} color="#0060A9" />
            <Text style={styles.limitText}>
              Lượt sửa AI còn lại:{' '}
              <Text style={styles.limitHighlight}>
                {remainingEdits} / {trip.freeAIEditLimit}
              </Text>
            </Text>
          </View>
          {remainingEdits === 0 && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Pressable
                style={styles.convertBtn}
                onPress={handleConvertCredit}
                disabled={converting}
              >
                <Text style={styles.convertBtnText}>
                  {converting ? 'Đang đổi...' : 'Đổi 1 Credit'}
                </Text>
              </Pressable>
              <Pressable
                style={styles.buyPkgBtn}
                onPress={() => router.push('/pricing' as never)}
              >
                <Text style={styles.buyPkgBtnText}>Mua thêm</Text>
              </Pressable>
            </View>
          )}
        </View>
      )}

      {/* Chat Area */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
      >
        {initialLoading ? (
          <View style={styles.centerContainer}>
            <ActivityIndicator size="large" color="#0060A9" />
            <Text style={styles.loadingText}>Đang kết nối với trợ lý AI...</Text>
          </View>
        ) : (
          <ScrollView
            ref={scrollRef}
            style={styles.chatScroll}
            contentContainerStyle={styles.chatContent}
            showsVerticalScrollIndicator={false}
            onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
          >
            {messages.length === 0 ? (
              <View style={styles.emptyContainer}>
                <View style={styles.emptyIconBox}>
                  <Ionicons name="sparkles" size={28} color="#0060A9" />
                </View>
                <Text style={styles.emptyTitle}>Sửa đổi lịch trình cùng AI</Text>
                <Text style={styles.emptySubtitle}>
                  Bạn có thể yêu cầu AI thay đổi quán ăn, thêm địa điểm check-in, đổi thứ tự di chuyển hoặc tối ưu lại ngân sách.
                </Text>

                <View style={styles.suggestionsContainer}>
                  <Text style={styles.suggestionsTitle}>Yêu cầu mẫu:</Text>
                  {TRIP_EDIT_SUGGESTIONS.map((sug) => (
                    <Pressable
                      key={sug.id}
                      style={styles.suggestionChip}
                      onPress={() => handleSend(sug.label)}
                    >
                      <Ionicons name={sug.icon} size={15} color="#0060A9" />
                      <Text style={styles.suggestionChipText}>{sug.label}</Text>
                    </Pressable>
                  ))}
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
                        <Text style={styles.userBubbleText}>{msg.content}</Text>
                        {timeStr ? <Text style={styles.userTimeText}>{timeStr}</Text> : null}
                      </View>
                    </View>
                  );
                }

                const { itinerary, cleanText } = parseItinerary(msg.content);
                const hasSnapshot =
                  msg.itinerarySnapshot !== null && msg.itinerarySnapshot !== undefined;

                return (
                  <View key={msg.id} style={styles.aiBubbleContainer}>
                    <View style={styles.aiBubble}>
                      {cleanText ? (
                        <Text style={styles.aiBubbleText}>{cleanText}</Text>
                      ) : null}

                      {itinerary ? (
                        <ItineraryPreviewCard
                          itinerary={itinerary}
                          onViewDetail={() => router.back()}
                        />
                      ) : null}

                      {hasSnapshot && (
                        <Pressable
                          style={styles.undoBtn}
                          onPress={() => handleUndoEdit(msg.id)}
                          disabled={undoing}
                        >
                          <Ionicons name="arrow-undo" size={13} color="#DC2626" />
                          <Text style={styles.undoBtnText}>
                            {undoing ? 'Đang khôi phục...' : 'Hoàn tác chỉnh sửa này'}
                          </Text>
                        </Pressable>
                      )}

                      {timeStr ? <Text style={styles.aiTimeText}>{timeStr}</Text> : null}
                    </View>
                  </View>
                );
              })
            )}

            {sending && (
              <View style={styles.typingContainer}>
                <ActivityIndicator size="small" color="#0060A9" />
                <Text style={styles.typingText}>AI đang phân tích và tối ưu lịch trình...</Text>
              </View>
            )}
          </ScrollView>
        )}

        {/* Thanh nhập liệu Pill-Shape */}
        <View
          style={[
            styles.inputSection,
            { paddingBottom: Math.max(insets.bottom, 12) },
          ]}
        >
          <View style={styles.inputPillContainer}>
            <TextInput
              style={styles.pillTextInput}
              placeholder="Yêu cầu sửa lịch trình (vd: thêm cafe view đẹp)..."
              placeholderTextColor="#94A3B8"
              value={input}
              onChangeText={setInput}
              multiline
              editable={!sending && !initialLoading}
            />

            <Pressable
              style={styles.inlineIconBtn}
              onPress={() =>
                Alert.alert('Nhận diện giọng nói', 'Bạn có thể nói trực tiếp qua bàn phím của điện thoại.')
              }
              hitSlop={6}
            >
              <Ionicons name="mic-outline" size={21} color="#64748B" />
            </Pressable>
          </View>

          {/* Nút gửi dùng Gradient xanh dương với icon mũi tên trắng và Shadow nổi */}
          <Pressable
            style={[
              styles.sendBtn,
              (!input.trim() || sending) && styles.sendBtnDisabled,
            ]}
            onPress={() => handleSend()}
            disabled={!input.trim() || sending}
          >
            <LinearGradient
              colors={
                !input.trim() || sending
                  ? ['#CBD5E1', '#94A3B8']
                  : ['#0058A8', '#0284C7']
              }
              style={styles.sendBtnGradient}
            >
              <Ionicons name="arrow-up" size={20} color="#FFFFFF" />
            </LinearGradient>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#F5F9FF',
  },
  headerGradient: {
    flexDirection: 'row',
    alignItems: 'center',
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
  headerGlassBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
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
    flex: 1,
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
    backgroundColor: '#4ADE80',
  },
  statusText: {
    fontSize: FontSize.xs,
    color: '#E0F2FE',
    fontWeight: '600',
  },
  limitBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F0F9FF',
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#BAE6FD',
  },
  limitInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  limitText: {
    fontSize: FontSize.xs,
    color: '#0369A1',
  },
  limitHighlight: {
    fontWeight: '800',
    color: '#0060A9',
  },
  convertBtn: {
    backgroundColor: '#0060A9',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  convertBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  buyPkgBtn: {
    backgroundColor: '#F59E0B',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  buyPkgBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loadingText: {
    fontSize: FontSize.sm,
    color: '#64748B',
  },
  chatScroll: {
    flex: 1,
    backgroundColor: '#F5F9FF',
  },
  chatContent: {
    padding: Spacing.md,
    gap: 12,
    paddingBottom: Spacing.xl,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: Spacing.xl,
    gap: 8,
  },
  emptyIconBox: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: FontSize.md,
    fontWeight: '800',
    color: '#0F172A',
  },
  emptySubtitle: {
    fontSize: FontSize.xs + 1,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
    paddingHorizontal: Spacing.md,
  },
  suggestionsContainer: {
    width: '100%',
    marginTop: Spacing.lg,
    gap: 8,
  },
  suggestionsTitle: {
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: '#475569',
  },
  suggestionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
    shadowColor: '#0060A9',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  suggestionChipText: {
    fontSize: FontSize.xs + 1,
    color: '#0060A9',
    fontWeight: '600',
    flex: 1,
  },
  userBubbleContainer: {
    alignSelf: 'flex-end',
    maxWidth: '82%',
  },
  userBubble: {
    backgroundColor: '#0060A9',
    borderRadius: 18,
    borderBottomRightRadius: 4,
    paddingHorizontal: 14,
    paddingVertical: 10,
    shadowColor: '#0060A9',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 2,
  },
  userBubbleText: {
    color: '#FFFFFF',
    fontSize: FontSize.sm,
    lineHeight: 20,
  },
  userTimeText: {
    fontSize: 9,
    color: 'rgba(255,255,255,0.7)',
    alignSelf: 'flex-end',
    marginTop: 4,
  },
  aiBubbleContainer: {
    alignSelf: 'flex-start',
    maxWidth: '85%',
  },
  aiBubble: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderBottomLeftRadius: 4,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  aiBubbleText: {
    color: '#1E293B',
    fontSize: FontSize.sm,
    lineHeight: 21,
  },
  aiTimeText: {
    fontSize: 9,
    color: '#94A3B8',
    alignSelf: 'flex-end',
    marginTop: 4,
  },
  typingContainer: {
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
  },
  typingText: {
    fontSize: FontSize.xs,
    color: '#64748B',
  },
  inputSection: {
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
    width: 44,
    height: 44,
    borderRadius: 22,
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
  itineraryCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    overflow: 'hidden',
    marginTop: 8,
    marginBottom: 4,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  itineraryCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  itineraryHeaderIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itineraryCardTitle: {
    fontSize: FontSize.xs + 1,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  itineraryCardSubtitle: {
    fontSize: FontSize.xs - 2,
    color: 'rgba(255,255,255,0.85)',
    marginTop: 1,
  },
  itineraryDaysList: {
    padding: 8,
    gap: 6,
  },
  itineraryDayBlock: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    overflow: 'hidden',
  },
  itineraryDayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 6,
  },
  itineraryDayBadge: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  itineraryDayBadgeText: {
    fontSize: FontSize.xs - 1,
    fontWeight: '700',
    color: '#0052B4',
  },
  itineraryDayTitle: {
    flex: 1,
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: '#0F172A',
  },
  itineraryPlacesCount: {
    fontSize: FontSize.xs - 2,
    color: '#64748B',
  },
  itineraryPlacesList: {
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 6,
  },
  itineraryPlaceItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  itineraryPlaceBullet: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  itineraryPlaceNameRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  itineraryPlaceName: {
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: '#1E293B',
    flex: 1,
  },
  itineraryPlaceTime: {
    fontSize: FontSize.xs - 2,
    color: '#0052B4',
    fontWeight: '600',
    marginLeft: 4,
  },
  itineraryPlaceDuration: {
    fontSize: FontSize.xs - 2,
    color: '#64748B',
    marginTop: 1,
  },
  itineraryPlaceNote: {
    fontSize: FontSize.xs - 2,
    color: '#64748B',
    fontStyle: 'italic',
    marginTop: 1,
  },
  viewDetailBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    backgroundColor: '#EFF6FF',
    borderTopWidth: 1,
    borderTopColor: '#DBEAFE',
    gap: 4,
  },
  viewDetailBtnText: {
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: '#0052B4',
  },
  undoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginTop: 8,
    gap: 4,
  },
  undoBtnText: {
    fontSize: FontSize.xs - 1,
    fontWeight: '600',
    color: '#DC2626',
  },
});
