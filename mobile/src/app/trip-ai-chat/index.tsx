/* eslint-disable react-hooks/purity */
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from '@/lib/navigation';
import { BorderRadius, FontSize, Shadow, Spacing } from '@/lib/theme';
import {
  INITIAL_TRIP_CHAT_MESSAGES,
  TRIP_EDIT_SUGGESTIONS,
  TripChatMessage,
} from './data';

export default function TripAiChatScreen() {
  const params = useLocalSearchParams<{
    destination?: string;
    peopleCount?: string;
    days?: string;
    budget?: string;
  }>();

  const destination = params.destination || 'Đà Lạt';
  const peopleCount = params.peopleCount || '2';
  const days = params.days || '1';
  const budget = params.budget || '~1.200.000đ';

  const [messages, setMessages] = useState<TripChatMessage[]>([
    {
      ...INITIAL_TRIP_CHAT_MESSAGES[0],
      tripSummary: {
        destination,
        days,
        people: peopleCount,
        budget,
        highlights: [
          {
            time: '08:00',
            title: `Buổi sáng: Ăn sáng và cà phê ngắm cảnh ${destination}`,
            type: 'morning',
          },
          {
            time: '11:30',
            title: 'Buổi chiều: Leo núi & trải nghiệm ẩm thực địa phương',
            type: 'afternoon',
          },
          {
            time: '07:30 (N2)',
            title: 'Di chuyển bằng xe bus du lịch tiết kiệm 60%',
            type: 'transit',
          },
        ],
      },
    },
  ]);

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<ScrollView>(null);

  const handleSend = async (text?: string) => {
    const msg = text ?? input.trim();
    if (!msg) return;
    setInput('');

    const now = new Date();
    const timeStr = now.toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const userMsg: TripChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      text: msg,
      time: timeStr,
    };

    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);

    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);

    // Simulate intelligent AI trip editing
    await new Promise((r) => setTimeout(r, 1200));

    const aiMsg: TripChatMessage = {
      id: (Date.now() + 1).toString(),
      role: 'assistant',
      text: `Tôi đã cập nhật lịch trình khám phá ${destination} theo yêu cầu: "${msg}".`,
      quickUpdates: [
        `Đã bổ sung địa điểm phù hợp vào khung giờ lý tưởng.`,
        `Tự động cân đối lộ trình di chuyển thuận tiện nhất.`,
        `Dự toán chi phí mới không phát sinh vượt mức ${budget}.`,
      ],
      time: new Date().toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      tip: 'Bạn có thể bấm "Áp dụng vào lịch trình" để cập nhật ngay vào bản kế hoạch của mình.',
      hasConfirmAction: true,
    };

    setMessages((prev) => [...prev, aiMsg]);
    setLoading(false);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 150);
  };

  const handleApplyToPlan = () => {
    Alert.alert(
      'Cập nhật thành công',
      `Lịch trình ${destination} đã được cập nhật những chỉnh sửa mới nhất từ AI!`,
      [
        {
          text: 'Xem lại lịch trình',
          onPress: () => router.back(),
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      {/* 1. Header */}
      <View style={styles.header}>
        <Pressable
          style={styles.backBtn}
          onPress={() => router.back()}
          hitSlop={8}
        >
          <Ionicons name="arrow-back" size={22} color="#0058A8" />
        </Pressable>

        <View style={styles.headerCenter}>
          <View style={styles.aiAvatarWrapper}>
            <LinearGradient
              colors={['#0060A9', '#38BDF8']}
              style={styles.aiAvatarGradient}
            >
              <Ionicons name="sparkles" size={16} color="#FFFFFF" />
            </LinearGradient>
            <View style={styles.onlineDot} />
          </View>

          <View style={styles.headerTitleCol}>
            <Text style={styles.headerTitle}>Chỉnh sửa bằng AI</Text>
            <Text style={styles.headerSubtitle}>
              Kế hoạch {destination} • {days} ngày
            </Text>
          </View>
        </View>

        <Pressable
          style={styles.actionBtn}
          onPress={() => {
            Alert.alert('Tùy chọn', 'Làm mới cuộc trò chuyện hoặc lưu nháp.', [
              {
                text: 'Làm mới',
                onPress: () =>
                  setMessages([INITIAL_TRIP_CHAT_MESSAGES[0]]),
              },
              { text: 'Đóng', style: 'cancel' },
            ]);
          }}
          hitSlop={8}
        >
          <Ionicons name="ellipsis-vertical" size={20} color="#0058A8" />
        </Pressable>
      </View>

      {/* 2. Messages List */}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          ref={scrollRef}
          style={styles.messageScroll}
          contentContainerStyle={styles.messageListContent}
          showsVerticalScrollIndicator={false}
        >
          {messages.map((item) => (
            <View
              key={item.id}
              style={[
                styles.messageRow,
                item.role === 'user'
                  ? styles.userMessageRow
                  : styles.aiMessageRow,
              ]}
            >
              {item.role === 'assistant' && (
                <View style={styles.assistantAvatarSmall}>
                  <Ionicons name="sparkles" size={12} color="#FFFFFF" />
                </View>
              )}

              <View
                style={[
                  styles.messageBubble,
                  item.role === 'user'
                    ? styles.userBubble
                    : styles.aiBubble,
                ]}
              >
                {item.text && (
                  <Text
                    style={[
                      styles.messageText,
                      item.role === 'user'
                        ? styles.userMessageText
                        : styles.aiMessageText,
                    ]}
                  >
                    {item.text}
                  </Text>
                )}

                {/* Newly Created Trip Summary Card */}
                {item.tripSummary && (
                  <View style={styles.tripSummaryCard}>
                    <View style={styles.summaryTopRow}>
                      <View style={styles.summaryBadge}>
                        <Ionicons name="map-outline" size={13} color="#1E293B" />
                        <Text style={styles.summaryBadgeText}>
                          {item.tripSummary.destination}
                        </Text>
                      </View>
                      <Text style={styles.summaryParamText}>
                        {item.tripSummary.days} ngày • {item.tripSummary.people} người
                      </Text>
                    </View>

                    <Text style={styles.summaryBudgetText}>
                      Dự toán:{' '}
                      <Text style={styles.summaryBudgetHighlight}>
                        {item.tripSummary.budget}
                      </Text>
                    </Text>

                    {/* Timeline Preview */}
                    <View style={styles.highlightsContainer}>
                      {item.tripSummary.highlights.map((h, i) => (
                        <View key={i} style={styles.highlightRow}>
                          <View style={styles.highlightTimeBadge}>
                            <Ionicons name="time-outline" size={11} color="#1E293B" />
                            <Text style={styles.highlightTimeText}>
                              {h.time}
                            </Text>
                          </View>
                          <Text style={styles.highlightTitleText} numberOfLines={2}>
                            {h.title}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </View>
                )}

                {/* Quick updates summary list with monochrome checkmark icons */}
                {item.quickUpdates && (
                  <View style={styles.updatesBox}>
                    {item.quickUpdates.map((update, idx) => (
                      <View key={idx} style={styles.updateRow}>
                        <Ionicons
                          name="checkmark-circle-outline"
                          size={15}
                          color="#1E293B"
                        />
                        <Text style={styles.updateItemText}>{update}</Text>
                      </View>
                    ))}
                  </View>
                )}

                {/* Tip box with monochrome info icon */}
                {item.tip && (
                  <View style={styles.chatTipBox}>
                    <Ionicons
                      name="information-circle-outline"
                      size={15}
                      color="#1E293B"
                    />
                    <Text style={styles.chatTipText}>{item.tip}</Text>
                  </View>
                )}

                {/* Action button inside message */}
                {item.hasConfirmAction && (
                  <Pressable
                    style={styles.applyBtn}
                    onPress={handleApplyToPlan}
                  >
                    <Ionicons name="checkmark-done-outline" size={16} color="#FFFFFF" />
                    <Text style={styles.applyBtnText}>
                      Áp dụng vào lịch trình
                    </Text>
                  </Pressable>
                )}

                <Text
                  style={[
                    styles.timeText,
                    item.role === 'user' ? styles.userTime : styles.aiTime,
                  ]}
                >
                  {item.time}
                </Text>
              </View>
            </View>
          ))}

          {loading && (
            <View style={[styles.messageRow, styles.aiMessageRow]}>
              <View style={styles.assistantAvatarSmall}>
                <Ionicons name="sparkles" size={12} color="#FFFFFF" />
              </View>
              <View style={[styles.messageBubble, styles.aiBubble, styles.loadingBubble]}>
                <Ionicons name="sync-outline" size={15} color="#1E293B" />
                <Text style={styles.loadingBubbleText}>
                  WeGo AI đang phân tích và tinh chỉnh lịch trình...
                </Text>
              </View>
            </View>
          )}
        </ScrollView>

        {/* 3. Suggestions Chips with monochrome icons */}
        <View style={styles.suggestionsContainer}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.suggestionsScroll}
          >
            {TRIP_EDIT_SUGGESTIONS.map((sug) => (
              <Pressable
                key={sug.id}
                style={styles.suggestionChip}
                onPress={() => handleSend(sug.label)}
              >
                <Ionicons name={sug.icon} size={14} color="#1E293B" />
                <Text style={styles.suggestionText}>{sug.label}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        {/* 4. Chat Input Bar */}
        <View style={styles.inputContainer}>
          <TextInput
            style={styles.input}
            placeholder="Nhập yêu cầu chỉnh sửa (VD: đổi quán ăn, thêm view đẹp)..."
            placeholderTextColor="#94A3B8"
            value={input}
            onChangeText={setInput}
            onSubmitEditing={() => handleSend()}
            returnKeyType="send"
          />

          <Pressable
            style={[styles.sendBtn, !input.trim() && styles.sendBtnDisabled]}
            onPress={() => handleSend()}
            disabled={!input.trim()}
          >
            <Ionicons name="arrow-up" size={20} color="#FFFFFF" />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    marginLeft: 4,
  },
  aiAvatarWrapper: {
    position: 'relative',
  },
  aiAvatarGradient: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  onlineDot: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#16A34A',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  headerTitleCol: {
    gap: 2,
  },
  headerTitle: {
    fontSize: FontSize.base,
    fontWeight: '800',
    color: '#0058A8',
  },
  headerSubtitle: {
    fontSize: FontSize.xs,
    color: '#64748B',
    fontWeight: '500',
  },
  actionBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  messageScroll: {
    flex: 1,
  },
  messageListContent: {
    padding: Spacing.md,
    gap: 14,
    paddingBottom: Spacing.lg,
  },
  messageRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  userMessageRow: {
    justifyContent: 'flex-end',
  },
  aiMessageRow: {
    justifyContent: 'flex-start',
  },
  assistantAvatarSmall: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#0060A9',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  messageBubble: {
    maxWidth: '85%',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  userBubble: {
    backgroundColor: '#0060A9',
    borderBottomRightRadius: 4,
  },
  aiBubble: {
    backgroundColor: '#FFFFFF',
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  messageText: {
    fontSize: FontSize.sm + 0.5,
    lineHeight: 21,
  },
  userMessageText: {
    color: '#FFFFFF',
    fontWeight: '500',
  },
  aiMessageText: {
    color: '#1E293B',
  },
  timeText: {
    fontSize: 10.5,
    marginTop: 2,
    alignSelf: 'flex-end',
  },
  userTime: {
    color: '#BFDBFE',
  },
  aiTime: {
    color: '#94A3B8',
  },

  // Trip Summary Card inside Bubble
  tripSummaryCard: {
    backgroundColor: '#F0F6FF',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    gap: 8,
  },
  summaryTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DBEAFE',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  summaryBadgeText: {
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: '#0052B4',
  },
  summaryParamText: {
    fontSize: FontSize.xs,
    color: '#64748B',
    fontWeight: '600',
  },
  summaryBudgetText: {
    fontSize: FontSize.xs + 1,
    color: '#334155',
  },
  summaryBudgetHighlight: {
    fontWeight: '800',
    color: '#0058A8',
  },
  highlightsContainer: {
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: '#DBEAFE',
    paddingTop: 8,
    marginTop: 2,
  },
  highlightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  highlightTimeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#DBEAFE',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
  },
  highlightTimeText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#00467F',
  },
  highlightTitleText: {
    fontSize: FontSize.xs,
    color: '#1E293B',
    flex: 1,
    fontWeight: '500',
  },

  // Updates box
  updatesBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    gap: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  updateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  updateItemText: {
    fontSize: FontSize.xs,
    color: '#334155',
    lineHeight: 18,
    flex: 1,
  },
  chatTipBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: '#EFF6FF',
    borderRadius: 8,
    padding: 8,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  chatTipText: {
    fontSize: 11.5,
    color: '#1E40AF',
    lineHeight: 16,
    flex: 1,
  },
  applyBtn: {
    backgroundColor: '#0060A9',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 10,
    paddingVertical: 10,
    marginTop: 2,
  },
  applyBtnText: {
    color: '#FFFFFF',
    fontSize: FontSize.xs + 1,
    fontWeight: '700',
  },
  loadingBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
  },
  loadingBubbleText: {
    fontSize: FontSize.xs + 0.5,
    color: '#0060A9',
    fontWeight: '500',
  },

  // Suggestions
  suggestionsContainer: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingVertical: 8,
  },
  suggestionsScroll: {
    paddingHorizontal: Spacing.md,
    gap: 8,
  },
  suggestionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  suggestionText: {
    fontSize: FontSize.xs,
    color: '#334155',
    fontWeight: '500',
  },

  // Input
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    gap: 8,
  },
  input: {
    flex: 1,
    height: 44,
    backgroundColor: '#F1F5F9',
    borderRadius: 22,
    paddingHorizontal: 16,
    fontSize: FontSize.sm,
    color: '#0F172A',
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#0060A9',
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadow.button,
  },
  sendBtnDisabled: {
    backgroundColor: '#CBD5E1',
    shadowOpacity: 0,
    elevation: 0,
  },
});
