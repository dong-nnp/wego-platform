/* eslint-disable react-hooks/purity */
import { Ionicons } from '@expo/vector-icons';
import { router } from '@/lib/navigation';
import { useRef, useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ChatMessage,
  INITIAL_CHAT_MESSAGES,
  RestaurantCard,
  SUGGESTIONS,
} from './data';

export default function ChatScreen() {
  const [messages, setMessages] = useState<ChatMessage[]>(INITIAL_CHAT_MESSAGES);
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

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      text: msg,
      time: timeStr,
    };

    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);

    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);

    // Simulate AI response
    await new Promise((r) => setTimeout(r, 1000));

    const aiMsg: ChatMessage = {
      id: (Date.now() + 1).toString(),
      role: 'assistant',
      text: `Tôi đã ghi nhận yêu cầu của bạn về "${msg}". Dưới đây là các gợi ý tối ưu nhất cho hành trình:`,
      time: new Date().toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      tip: 'Tip: Bạn có thể lưu lại các địa điểm yêu thích để tự động tích hợp vào lịch trình du lịch!',
      hasActions: true,
    };

    setMessages((prev) => [...prev, aiMsg]);
    setLoading(false);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 150);
  };

  const handleCreatePlan = () => {
    Alert.alert(
      'Tạo kế hoạch',
      'Đã tạo kế hoạch du lịch mới từ gợi ý của AI! Bạn có thể xem trong mục Kế hoạch.',
      [{ text: 'Đồng ý' }]
    );
  };

  const handleShare = async () => {
    try {
      await Share.share({
        message:
          'Gợi ý quán ăn Đà Lạt từ WEGO AI:\n1. Lẩu Bắp Hoa (~150k - 200k/người)\n2. Tiệm Gà Nướng Rừng (~120k - 180k/người)\n3. Bánh Căn Lệ (~40k - 60k/người)',
      });
    } catch {
      // ignore
    }
  };

  const handleViewMap = () => {
    Alert.alert('Bản đồ', 'Đang mở vị trí các địa điểm gợi ý trên bản đồ...');
  };

  const handleCardPress = (_card: RestaurantCard) => {
    router.push('/restaurant-detail');
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      {/* Top Navigation Header */}
      <View style={styles.header}>
        <Pressable
          style={styles.headerBtn}
          onPress={() => router.back()}
          hitSlop={8}
        >
          <Ionicons name="arrow-back" size={24} color="#0F172A" />
        </Pressable>

        <View style={styles.headerAvatar}>
          <Ionicons name="sparkles" size={18} color="#FFFFFF" />
        </View>

        <View style={styles.headerInfo}>
          <Text style={styles.headerTitle}>WEGO AI</Text>
          <View style={styles.statusRow}>
            <View style={styles.statusDot} />
            <Text style={styles.statusText}>Trực tuyến</Text>
          </View>
        </View>

        <Pressable
          style={styles.headerBtn}
          onPress={() => router.push('/chat-history' as any)}
          hitSlop={8}
        >
          <Ionicons name="time-outline" size={23} color="#0066CC" />
        </Pressable>
      </View>

      {/* Main Chat Area */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
      >
        <ScrollView
          ref={scrollRef}
          style={styles.chatScroll}
          contentContainerStyle={styles.chatContent}
          showsVerticalScrollIndicator={false}
          onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
        >
          {messages.map((msg) => {
            if (msg.role === 'user') {
              return (
                <View key={msg.id} style={styles.userBubbleContainer}>
                  <View style={styles.userBubble}>
                    <Text style={styles.userBubbleText}>{msg.text}</Text>
                    <Text style={styles.userTimeText}>{msg.time}</Text>
                  </View>
                </View>
              );
            }

            // Assistant Role Message
            return (
              <View key={msg.id} style={styles.aiMessageContainer}>
                {/* Intro Text Bubble */}
                <View style={styles.aiBubble}>
                  <Text style={styles.aiBubbleText}>
                    {msg.text}
                    {msg.highlightText && (
                      <Text style={styles.highlightText}>
                        {msg.highlightText}
                      </Text>
                    )}
                    {msg.id === 'msg-2' && (
                      <Text>
                        {' '}
                        tại Đà Lạt, bạn hoàn toàn có thể thưởng thức một bữa tiệc
                        ẩm thực "cực phẩm". Dưới đây là 3 gợi ý tốt nhất từ AI
                        dành cho bạn:
                      </Text>
                    )}
                  </Text>
                </View>

                {/* Recommendation Cards Carousel */}
                {msg.cards && msg.cards.length > 0 && (
                  <View style={styles.carouselContainer}>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.carouselContent}
                    >
                      {msg.cards.map((card) => (
                        <View key={card.id} style={styles.card}>
                          {/* Card Image */}
                          <View style={styles.cardImageWrapper}>
                            <Image
                              source={{ uri: card.image }}
                              style={styles.cardImage}
                              resizeMode="cover"
                            />
                            {/* Rating Badge */}
                            <View style={styles.ratingBadge}>
                              <Ionicons name="star" size={12} color="#EAB308" />
                              <Text style={styles.ratingText}>{card.rating}</Text>
                            </View>
                          </View>

                          {/* Card Details */}
                          <View style={styles.cardBody}>
                            {/* Title & Category Badge */}
                            <View style={styles.cardTitleRow}>
                              <Text style={styles.cardTitle} numberOfLines={1}>
                                {card.name}
                              </Text>
                              <View style={styles.cardBadge}>
                                <Text style={styles.cardBadgeText}>
                                  {card.badge}
                                </Text>
                              </View>
                            </View>

                            {/* Description */}
                            <Text
                              style={styles.cardDescription}
                              numberOfLines={2}
                            >
                              {card.description}
                            </Text>

                            {/* Price */}
                            <View style={styles.priceRow}>
                              <Ionicons
                                name="cash-outline"
                                size={16}
                                color="#0066CC"
                              />
                              <Text style={styles.priceText}>{card.price}</Text>
                            </View>

                            {/* Details Button */}
                            <Pressable
                              style={styles.cardButton}
                              onPress={() => handleCardPress(card)}
                            >
                              <Text style={styles.cardButtonText}>
                                Xem chi tiết
                              </Text>
                            </Pressable>
                          </View>
                        </View>
                      ))}
                    </ScrollView>
                  </View>
                )}

                {/* AI Tip Box */}
                {msg.tip && (
                  <View style={styles.tipBox}>
                    <Text style={styles.tipText}>{msg.tip}</Text>
                  </View>
                )}

                {/* Action Buttons */}
                {msg.hasActions && (
                  <View style={styles.actionButtonsContainer}>
                    {/* Primary Button */}
                    <Pressable
                      style={styles.primaryActionButton}
                      onPress={handleCreatePlan}
                    >
                      <Ionicons name="sparkles" size={18} color="#FFFFFF" />
                      <Text style={styles.primaryActionButtonText}>
                        Tạo kế hoạch từ lựa chọn này
                      </Text>
                    </Pressable>

                    {/* Secondary Action Row */}
                    <View style={styles.secondaryActionsRow}>
                      <Pressable
                        style={styles.secondaryActionButton}
                        onPress={handleShare}
                      >
                        <Ionicons
                          name="share-social-outline"
                          size={17}
                          color="#0066CC"
                        />
                        <Text style={styles.secondaryActionButtonText}>
                          Chia sẻ
                        </Text>
                      </Pressable>

                      <Pressable
                        style={styles.secondaryActionButton}
                        onPress={handleViewMap}
                      >
                        <Ionicons
                          name="map-outline"
                          size={17}
                          color="#0066CC"
                        />
                        <Text style={styles.secondaryActionButtonText}>
                          Xem bản đồ
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                )}
              </View>
            );
          })}

          {/* Typing Indicator */}
          {loading && (
            <View style={styles.aiMessageContainer}>
              <View style={[styles.aiBubble, styles.loadingBubble]}>
                <View style={styles.typingDotContainer}>
                  <View style={[styles.typingDot, styles.dot1]} />
                  <View style={[styles.typingDot, styles.dot2]} />
                  <View style={[styles.typingDot, styles.dot3]} />
                </View>
              </View>
            </View>
          )}
        </ScrollView>

        {/* Suggestion Chips */}
        {messages.length <= 2 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.suggestionsBar}
            contentContainerStyle={styles.suggestionsContent}
          >
            {SUGGESTIONS.map((s) => (
              <Pressable
                key={s}
                style={styles.suggestionChip}
                onPress={() => handleSend(s)}
              >
                <Text style={styles.suggestionText}>{s}</Text>
              </Pressable>
            ))}
          </ScrollView>
        )}

        {/* Bottom Input Area */}
        <View style={styles.bottomBar}>
          <View style={styles.inputContainer}>
            <TextInput
              style={styles.input}
              value={input}
              onChangeText={setInput}
              placeholder="Hỏi AI thêm về chuyến ..."
              placeholderTextColor="#94A3B8"
              onSubmitEditing={() => handleSend()}
              returnKeyType="send"
            />
            <Pressable
              style={styles.inputIconBtn}
              onPress={() =>
                Alert.alert('Thêm ảnh', 'Chọn ảnh để gửi cho trợ lý AI phân tích.')
              }
              hitSlop={6}
            >
              <Ionicons name="image-outline" size={22} color="#0066CC" />
            </Pressable>
          </View>

          <Pressable
            style={[styles.sendButton, !input.trim() && styles.sendButtonDisabled]}
            onPress={() => handleSend()}
            disabled={!input.trim() || loading}
          >
            <Ionicons name="send" size={17} color="#FFFFFF" style={{ marginLeft: 2 }} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  // Top Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerBtn: {
    padding: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#0066CC',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
    marginRight: 10,
  },
  headerInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#22C55E',
    marginRight: 5,
  },
  statusText: {
    fontSize: 12,
    color: '#64748B',
  },

  // Chat Body
  chatScroll: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  chatContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 20,
    gap: 16,
  },

  // User Message
  userBubbleContainer: {
    alignSelf: 'flex-end',
    maxWidth: '82%',
  },
  userBubble: {
    backgroundColor: '#0066CC',
    borderRadius: 18,
    borderBottomRightRadius: 4,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  userBubbleText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    lineHeight: 21,
    fontWeight: '400',
  },
  userTimeText: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 10,
    alignSelf: 'flex-end',
    marginTop: 4,
  },

  // Assistant Message
  aiMessageContainer: {
    width: '100%',
    gap: 12,
  },
  aiBubble: {
    backgroundColor: '#EEF4FC',
    borderRadius: 18,
    borderTopLeftRadius: 4,
    paddingHorizontal: 16,
    paddingVertical: 14,
    alignSelf: 'flex-start',
    maxWidth: '92%',
  },
  aiBubbleText: {
    color: '#1E293B',
    fontSize: 14.5,
    lineHeight: 22,
  },
  highlightText: {
    color: '#0066CC',
    fontWeight: '700',
  },

  // Recommendations Carousel
  carouselContainer: {
    marginHorizontal: -16,
    marginVertical: 2,
  },
  carouselContent: {
    paddingHorizontal: 16,
    gap: 12,
  },
  card: {
    width: 235,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  cardImageWrapper: {
    position: 'relative',
    width: '100%',
    height: 135,
    backgroundColor: '#F1F5F9',
  },
  cardImage: {
    width: '100%',
    height: '100%',
  },
  ratingBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  ratingText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1E293B',
  },
  cardBody: {
    padding: 12,
    gap: 6,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0066CC',
    flex: 1,
  },
  cardBadge: {
    backgroundColor: '#E0F2FE',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  cardBadgeText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#0284C7',
  },
  cardDescription: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 17,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  priceText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0066CC',
  },
  cardButton: {
    backgroundColor: '#DCEEFF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  cardButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0066CC',
  },

  // Tip Box
  tipBox: {
    backgroundColor: '#EEF4FC',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    alignSelf: 'flex-start',
    width: '100%',
  },
  tipText: {
    fontSize: 13.5,
    fontStyle: 'italic',
    color: '#334155',
    lineHeight: 20,
  },

  // Action Buttons
  actionButtonsContainer: {
    width: '100%',
    gap: 10,
    marginTop: 4,
  },
  primaryActionButton: {
    backgroundColor: '#0066CC',
    borderRadius: 12,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryActionButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  secondaryActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  secondaryActionButton: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#0066CC',
    borderRadius: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  secondaryActionButtonText: {
    color: '#0066CC',
    fontSize: 13.5,
    fontWeight: '600',
  },

  // Suggestions
  suggestionsBar: {
    maxHeight: 40,
    marginBottom: 8,
  },
  suggestionsContent: {
    paddingHorizontal: 16,
    gap: 8,
  },
  suggestionChip: {
    backgroundColor: '#EEF4FC',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#CAD8EF',
  },
  suggestionText: {
    fontSize: 12.5,
    color: '#0066CC',
    fontWeight: '500',
  },

  // Typing dots
  loadingBubble: {
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  typingDotContainer: {
    flexDirection: 'row',
    gap: 5,
    alignItems: 'center',
  },
  typingDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#0066CC',
  },
  dot1: { opacity: 0.4 },
  dot2: { opacity: 0.7 },
  dot3: { opacity: 1 },

  // Bottom Input Bar
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 14 : 12,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 10,
  },
  inputContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: 25,
    paddingHorizontal: 16,
    paddingVertical: Platform.OS === 'ios' ? 8 : 4,
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: '#0F172A',
    paddingVertical: 4,
  },
  inputIconBtn: {
    padding: 4,
    marginLeft: 6,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#0066CC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonDisabled: {
    backgroundColor: '#94A3B8',
    opacity: 0.7,
  },
});
