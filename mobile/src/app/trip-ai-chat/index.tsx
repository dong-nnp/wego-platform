import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Image,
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
import { placesApi } from '@/features/places/api/places.api';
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

const DEFAULT_PLACE_IMAGE =
  'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=500&auto=format&fit=crop';

const FOOD_PHOTOS = [
  'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=500&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1544025162-d76694265947?w=500&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1565299585323-38d6b0865b47?w=500&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=500&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=500&auto=format&fit=crop',
];

export interface ParsedSuggestionCard {
  id: string;
  title: string;
  googlePlaceId?: string;
  placeCacheId?: number;
  badge?: string;
  mealType?: string;
  time?: string;
  replaceTarget?: string;
  description: string;
  price?: string;
  rating?: number;
  imageUrl?: string;
  address?: string;
  applyPrompt: string;
}

function parseItineraryAndSuggestions(
  content: string,
  suggestedPlaces?: Array<{
    placeCacheId?: number;
    googlePlaceId: string;
    name: string;
    rating?: number;
    photoUrl?: string;
    formattedAddress?: string;
  }> | null,
): {
  itinerary: ParsedItinerary | null;
  introText: string;
  outroText: string;
  suggestions: ParsedSuggestionCard[];
} {
  if (!content) {
    return { itinerary: null, introText: '', outroText: '', suggestions: [] };
  }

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

  let itinerary: ParsedItinerary | null = null;
  let remainingText = content;

  if (jsonStr) {
    try {
      const parsed = JSON.parse(jsonStr);
      if (parsed && Array.isArray(parsed.days) && parsed.days.length > 0) {
        itinerary = parsed;
        remainingText = content
          .replace(/```(?:json)?\s*[\s\S]*?\s*```/g, '')
          .replace(jsonStr, '')
          .trim();
      }
    } catch {
      // not valid json
    }
  }

  const suggestions: ParsedSuggestionCard[] = [];
  let introText = remainingText;
  let outroText = '';

  // 1. Parse :::place-card ... ::: blocks
  const placeCardRegex = /:::place-card\s*([\s\S]*?):::/gi;
  const placeCardMatches = Array.from(remainingText.matchAll(placeCardRegex));

  if (placeCardMatches.length > 0) {
    const firstMatchIdx = placeCardMatches[0].index ?? 0;
    const lastMatch = placeCardMatches[placeCardMatches.length - 1];
    const lastMatchEndIdx = (lastMatch.index ?? 0) + lastMatch[0].length;

    introText = remainingText.substring(0, firstMatchIdx).trim();
    outroText = remainingText.substring(lastMatchEndIdx).trim();

    placeCardMatches.forEach((m, idx) => {
      const body = m[1];
      const getField = (keys: string[]) => {
        for (const k of keys) {
          const r = new RegExp(`(?:^|\\n)\\s*${k}\\s*:\\s*([^\\n]+)`, 'i');
          const fMatch = body.match(r);
          if (fMatch) return fMatch[1].trim();
        }
        return '';
      };

      const title = getField(['name', 'tên', 'quán', 'địa điểm', 'title']) || `Gợi ý ${idx + 1}`;
      const meal = getField(['meal', 'bữa']);
      const time = getField(['time', 'thời gian', 'giờ']);
      const replaceTarget = getField(['replace', 'thay thế', 'thay cho', 'thay']);
      const description = getField(['desc', 'đặc sắc', 'lý do', 'mô tả', 'description']);
      const price = getField(['price', 'giá', 'mức giá']);

      let badge = 'GỢI Ý';
      if (meal) {
        badge = meal.toUpperCase();
        if (!badge.startsWith('BỮA') && !badge.includes('CAFE')) {
          badge = `BỮA ${badge}`;
        }
      } else if (time.toLowerCase().includes('sáng')) {
        badge = 'BỮA SÁNG';
      } else if (time.toLowerCase().includes('trưa')) {
        badge = 'BỮA TRƯA';
      } else if (time.toLowerCase().includes('tối')) {
        badge = 'BỮA TỐI';
      }

      const mealStr = meal ? `bữa ${meal.toLowerCase()}` : (badge && badge !== 'GỢI Ý' && badge !== 'PHỔ BIẾN' ? badge.toLowerCase() : '');
      const replaceStr = replaceTarget ? `thay thế cho ${replaceTarget}` : '';
      const timeStr = time ? `lúc ${time}` : '';
      const applyParts = [
        `Áp dụng quán ${title}`,
        replaceStr,
        mealStr ? `vào ${mealStr}` : '',
        timeStr,
        `vào lịch trình`
      ].filter(Boolean);

      suggestions.push({
        id: `sug-card-${idx}`,
        title,
        badge,
        mealType: meal,
        time,
        replaceTarget,
        description: description || 'Địa điểm ẩm thực hấp dẫn gợi ý cho bạn.',
        price,
        rating: 4.8,
        imageUrl: FOOD_PHOTOS[idx % FOOD_PHOTOS.length],
        applyPrompt: applyParts.join(' '),
      });
    });
  }

  // 2. Parse Markdown Table if present and no place-cards
  if (suggestions.length === 0) {
    const lines = remainingText.split('\n');
    const tableLines: string[] = [];
    let tableStartIndex = -1;
    let tableEndIndex = -1;

    lines.forEach((line, lineIdx) => {
      const trimmed = line.trim();
      if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
        if (tableStartIndex === -1) tableStartIndex = lineIdx;
        tableEndIndex = lineIdx;
        tableLines.push(trimmed);
      }
    });

    if (tableLines.length >= 3) {
      introText = lines.slice(0, tableStartIndex).join('\n').trim();
      outroText = lines.slice(tableEndIndex + 1).join('\n').trim();

      const dataRows = tableLines.slice(2);
      dataRows.forEach((row, idx) => {
        const cells = row
          .split('|')
          .map((c) => c.trim())
          .filter((c, i, arr) => (i > 0 && i < arr.length - 1) || c !== '');

        if (cells.length >= 2) {
          let currentDay = '';
          let placeRaw = '';
          let timeRaw = '';
          let reasonRaw = '';

          if (cells.length >= 4) {
            currentDay = cells[0].replace(/\*\*/g, '').trim();
            placeRaw = cells[1].trim();
            timeRaw = cells[2].trim();
            reasonRaw = cells[3].trim();
          } else if (cells.length === 3) {
            placeRaw = cells[0].trim();
            timeRaw = cells[1].trim();
            reasonRaw = cells[2].trim();
          } else {
            placeRaw = cells[0].trim();
            reasonRaw = cells[1].trim();
          }

          let title = placeRaw.replace(/\*\*/g, '').trim();
          let mealType = '';
          const mealMatch = title.match(/\((bữa[^)]+|sáng|trưa|tối|chiều|cafe)\)/i);
          if (mealMatch) {
            mealType = mealMatch[1].trim();
            title = title.replace(mealMatch[0], '').trim();
          }

          let time = '';
          let replaceTarget = '';
          if (timeRaw) {
            const timeMatch = timeRaw.match(/\d{1,2}:\d{2}\s*[-–]\s*\d{1,2}:\d{2}/);
            if (timeMatch) time = timeMatch[0];

            const replaceMatch = timeRaw.match(/(?:thay thế|thay cho|thay)\s+([^)]+)/i);
            if (replaceMatch) {
              replaceTarget = replaceMatch[1].replace(/\*\*/g, '').trim();
            }
          }

          const badge = mealType
            ? mealType.toUpperCase()
            : currentDay
            ? currentDay.toUpperCase()
            : 'GỢI Ý';

          suggestions.push({
            id: `sug-table-${idx}`,
            title: title || `Địa điểm ${idx + 1}`,
            badge,
            mealType,
            time,
            replaceTarget,
            description: reasonRaw.replace(/\*\*/g, '') || 'Địa điểm hấp dẫn cho chuyến đi của bạn.',
            rating: 4.7 + ((idx % 3) * 0.1),
            imageUrl: FOOD_PHOTOS[idx % FOOD_PHOTOS.length],
            applyPrompt: time
              ? `Áp dụng ${title} vào lịch trình lúc ${time}`
              : `Áp dụng ${title} vào lịch trình`,
          });
        }
      });
    }
  }

  // 3. Parse Bullet List suggestions (e.g. **1. Bún Cá Cay** or ### 1. ...)
  if (suggestions.length === 0) {
    const bulletSectionRegex = /(?:^|\n)(?:###|\*\*)\s*(?:\d+[\.\)]\s*)?([^\n*#]+)(?:\*\*|#*)\s*\n([\s\S]*?)(?=(?:\n(?:###|\*\*)\s*(?:\d+[\.\)]\s*)?[^\n*#]+(?:\*\*|#*)|\n\s*Bạn muốn|\n\s*Vui lòng|$))/gi;
    const matches: Array<{ title: string; body: string; fullMatch: string; index: number }> = [];
    let bMatch;
    while ((bMatch = bulletSectionRegex.exec(remainingText)) !== null) {
      const rawTitle = bMatch[1].trim();
      const rawBody = bMatch[2].trim();
      const isCardLike = /vị trí|thay thế|đặc sắc|mức giá|giá|món ăn|địa chỉ/i.test(rawBody);
      if (rawTitle && !rawTitle.toLowerCase().includes('gợi ý') && isCardLike) {
        matches.push({
          title: rawTitle,
          body: rawBody,
          fullMatch: bMatch[0],
          index: bMatch.index,
        });
      }
    }

    if (matches.length > 0) {
      const firstIdx = matches[0].index;
      const lastMatch = matches[matches.length - 1];
      const lastEndIdx = lastMatch.index + lastMatch.fullMatch.length;

      introText = remainingText.substring(0, firstIdx).trim();
      outroText = remainingText.substring(lastEndIdx).trim();

      matches.forEach((item, sIdx) => {
        let title = item.title;
        let timeInTitle = '';
        const titleTimeMatch = title.match(/\(([^)]+)\)/);
        if (titleTimeMatch) {
          timeInTitle = titleTimeMatch[1].trim();
          title = title.replace(titleTimeMatch[0], '').trim();
        }

        let time = timeInTitle;
        let replaceTarget = '';
        let description = '';
        let price = '';
        let badge = 'PHỔ BIẾN';

        const timeM = item.body.match(/(?:Thời gian|Vị trí đề xuất|Vị trí|Giờ)[:\s*]+([^\n]+)/i);
        if (timeM) time = timeM[1].replace(/\*\*/g, '').trim();

        const replaceM = item.body.match(/(?:Thay thế cho|Thay thế|Thay)[:\s*]+([^\n]+)/i);
        if (replaceM) replaceTarget = replaceM[1].replace(/\*\*/g, '').trim();

        const descM = item.body.match(/(?:Đặc sắc & Lý do|Điểm đặc sắc|Lý do|Mô tả)[:\s*]+([^\n]+)/i);
        if (descM) description = descM[1].replace(/\*\*/g, '').trim();

        const priceM = item.body.match(/(?:Mức giá tham khảo|Giá|Chi phí)[:\s*]+([^\n]+(?:\n\s*~?[0-9\s,\.kK]+(?:\s*[-–]\s*[0-9\s,\.kK]+)?(?:\s*(?:VND|VNĐ|đ|\/người))?)?)/i);
        if (priceM) {
          price = priceM[1].replace(/\*\*/g, '').replace(/\n/g, ' ').trim();
        }

        if (time.toLowerCase().includes('sáng')) badge = 'BỮA SÁNG';
        else if (time.toLowerCase().includes('trưa')) badge = 'BỮA TRƯA';
        else if (time.toLowerCase().includes('tối')) badge = 'BỮA TỐI';
        else if (time.toLowerCase().includes('cafe')) badge = 'CAFE';

        const replaceStr = replaceTarget ? `thay thế cho ${replaceTarget}` : '';
        const timeStr = time ? `lúc ${time}` : '';
        const badgeStr = badge && badge !== 'PHỔ BIẾN' ? `vào ${badge.toLowerCase()}` : '';
        const applyParts = [
          `Áp dụng quán ${title || item.title}`,
          replaceStr,
          badgeStr,
          timeStr,
          `vào lịch trình`
        ].filter(Boolean);

        suggestions.push({
          id: `sug-bullet-${sIdx}`,
          title: title || item.title,
          badge,
          time,
          replaceTarget,
          description: description || item.body.split('\n')[0].replace(/^[-\s*]+/, '') || '',
          price,
          rating: 4.8,
          imageUrl: FOOD_PHOTOS[sIdx % FOOD_PHOTOS.length],
          applyPrompt: applyParts.join(' '),
        });
      });
    }
  }

  // 4. Grounding with suggestedPlaces (real Google Places from backend)
  if (suggestedPlaces && Array.isArray(suggestedPlaces)) {
    for (const sug of suggestions) {
      const matched = suggestedPlaces.find((sp) => {
        if (!sp.name) return false;
        const n1 = sp.name.toLowerCase();
        const n2 = sug.title.toLowerCase();
        return n1.includes(n2) || n2.includes(n1);
      });
      if (matched) {
        sug.googlePlaceId = matched.googlePlaceId;
        sug.placeCacheId = matched.placeCacheId;
        if (matched.photoUrl) sug.imageUrl = matched.photoUrl;
        if (matched.rating) sug.rating = matched.rating;
        if (matched.formattedAddress) sug.address = matched.formattedAddress;
      }
    }
  }

  // Clean introText from lone markdown header symbols e.g. ###
  introText = introText.replace(/^#{1,4}\s*/g, '').trim();
  outroText = outroText.replace(/^#{1,4}\s*/g, '').trim();

  return {
    itinerary,
    introText,
    outroText,
    suggestions,
  };
}

function SuggestionCard({
  item,
  isSelected,
  onToggleSelect,
  onViewDetail,
  disabled,
}: {
  item: ParsedSuggestionCard;
  isSelected: boolean;
  onToggleSelect: (item: ParsedSuggestionCard) => void;
  onViewDetail: (item: ParsedSuggestionCard) => void;
  disabled: boolean;
}) {
  return (
    <View style={[styles.suggestionCard, isSelected && styles.suggestionCardActive]}>
      <Pressable
        onPress={() => onToggleSelect(item)}
        style={({ pressed }) => [pressed && { opacity: 0.9 }]}
      >
        <Image
          source={{ uri: item.imageUrl || DEFAULT_PLACE_IMAGE }}
          style={styles.suggestionImage}
        />
        <View style={styles.suggestionRatingBadge}>
          <Ionicons name="star" size={11} color="#EAB308" />
          <Text style={styles.suggestionRatingText}>{item.rating?.toFixed(1) || '4.8'}</Text>
        </View>
        <View style={styles.suggestionDetailChip}>
          <Text style={styles.suggestionDetailChipText}>Xem chi tiết</Text>
          <Ionicons name="chevron-forward" size={11} color="#FFFFFF" />
        </View>
      </Pressable>

      <View style={styles.suggestionBody}>
        <Pressable onPress={() => onToggleSelect(item)}>
          <View style={styles.suggestionTitleRow}>
            <Text style={styles.suggestionTitle} numberOfLines={1}>
              {item.title}
            </Text>
            {item.badge ? (
              <View style={styles.suggestionBadge}>
                <Text style={styles.suggestionBadgeText}>{item.badge}</Text>
              </View>
            ) : null}
          </View>
        </Pressable>

        {item.time || item.replaceTarget ? (
          <View style={styles.suggestionMetaRow}>
            {item.time ? (
              <View style={styles.suggestionMetaChip}>
                <Ionicons name="time-outline" size={11} color="#0284C7" />
                <Text style={styles.suggestionMetaChipText} numberOfLines={1}>{item.time}</Text>
              </View>
            ) : null}
            {item.replaceTarget ? (
              <View style={[styles.suggestionMetaChip, { backgroundColor: '#FEF3C7' }]}>
                <Ionicons name="swap-horizontal" size={11} color="#B45309" />
                <Text style={[styles.suggestionMetaChipText, { color: '#B45309' }]} numberOfLines={1}>
                  Thay: {item.replaceTarget}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}

        <Text style={styles.suggestionDescription} numberOfLines={2}>
          {item.description}
        </Text>

        {item.price ? (
          <View style={styles.suggestionPriceRow}>
            <Ionicons name="cash-outline" size={12} color="#059669" />
            <Text style={styles.suggestionPriceText}>{item.price}</Text>
          </View>
        ) : null}

        <View style={styles.suggestionActionsRow}>
          <Pressable
            style={styles.suggestionDetailBtn}
            onPress={() => onViewDetail(item)}
          >
            <Ionicons name="information-circle-outline" size={13} color="#0052B4" />
            <Text style={styles.suggestionDetailBtnText}>Chi tiết</Text>
          </Pressable>

          <Pressable
            style={[
              styles.suggestionSelectBtn,
              isSelected && styles.suggestionSelectBtnActive,
              disabled && { opacity: 0.6 },
            ]}
            onPress={() => onToggleSelect(item)}
            disabled={disabled}
          >
            <Ionicons
              name={isSelected ? 'checkmark-circle' : 'radio-button-off'}
              size={14}
              color={isSelected ? '#FFFFFF' : '#0060A9'}
            />
            <Text
              style={[
                styles.suggestionSelectBtnText,
                isSelected && styles.suggestionSelectBtnTextActive,
              ]}
            >
              {isSelected ? 'Đã chọn' : 'Chọn'}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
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
  const [selectedCards, setSelectedCards] = useState<Record<string, ParsedSuggestionCard>>({});
  const [applyingBatch, setApplyingBatch] = useState(false);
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

  const handleViewPlaceDetail = async (item: ParsedSuggestionCard) => {
    if (item.googlePlaceId) {
      router.push({
        pathname: '/place-detail',
        params: { googlePlaceId: item.googlePlaceId, name: item.title },
      });
      return;
    }

    try {
      const dest = destination || trip?.title?.replace(/^Chuyến đi\s*/i, '') || 'Đà Lạt';
      const results = await placesApi.searchPlaces(`${item.title} ${dest}`, 1);
      if (results && results.length > 0 && results[0].googlePlaceId) {
        router.push({
          pathname: '/place-detail',
          params: { googlePlaceId: results[0].googlePlaceId, name: results[0].name },
        });
        return;
      }
    } catch {
      // ignore
    }

    Alert.alert('Thông báo', `Không tìm thấy chi tiết địa điểm "${item.title}" trên Google Maps.`);
  };

  const handleResetConversation = () => {
    if (!tripId || sending) return;
    Alert.alert(
      'Bắt đầu đoạn chat mới',
      'Bạn có muốn xóa đoạn chat hiện tại và bắt đầu hội thoại mới với AI cho chuyến đi này?',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Bắt đầu mới',
          onPress: async () => {
            try {
              setInitialLoading(true);
              const tripData = await tripsApi.getTripDetail(tripId);
              setTrip(tripData);
              const conv = await aiApi.createConversation(
                `Chỉnh sửa lịch trình: ${tripData.title}`,
                tripId,
                true
              );
              setConversationId(conv.id);
              setMessages([]);
            } catch (err: any) {
              Alert.alert('Lỗi', 'Không thể khởi tạo đoạn chat mới.');
            } finally {
              setInitialLoading(false);
            }
          },
        },
      ]
    );
  };

  const handleToggleSelectCard = (item: ParsedSuggestionCard) => {
    setSelectedCards((prev) => {
      const next = { ...prev };
      if (next[item.id]) {
        delete next[item.id];
      } else {
        // Nếu cùng 1 slot (cùng replaceTarget hoặc cùng time/meal), bỏ chọn thẻ cũ
        for (const [k, v] of Object.entries(next)) {
          const sameReplace =
            item.replaceTarget &&
            v.replaceTarget &&
            item.replaceTarget.toLowerCase() === v.replaceTarget.toLowerCase();
          const sameTimeMeal =
            item.time &&
            v.time &&
            item.time.toLowerCase() === v.time.toLowerCase() &&
            item.mealType &&
            v.mealType &&
            item.mealType.toLowerCase() === v.mealType.toLowerCase();

          if (sameReplace || sameTimeMeal) {
            delete next[k];
          }
        }
        next[item.id] = item;
      }
      return next;
    });
  };

  const handleApplyBatchSuggestions = async () => {
    const items = Object.values(selectedCards);
    if (!tripId || items.length === 0 || applyingBatch) return;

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

    try {
      setApplyingBatch(true);
      const res = await aiApi.applyBatchSuggestions(tripId, {
        conversationId: conversationId ?? undefined,
        suggestions: items.map((s) => ({
          title: s.title,
          placeCacheId: s.placeCacheId,
          googlePlaceId: s.googlePlaceId,
          replaceTarget: s.replaceTarget,
          meal: s.mealType || s.badge,
          time: s.time,
          description: s.description,
          price: s.price,
        })),
      });

      if (res.trip) {
        setTrip(res.trip);
      }
      if (res.message) {
        setMessages((prev) => [...prev, res.message!]);
      }
      setSelectedCards({});
      Alert.alert('Thành công', `Đã áp dụng thành công ${res.appliedCount} thay đổi vào lịch trình!`);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 150);
    } catch (err: any) {
      Alert.alert('Lỗi áp dụng', err?.response?.data?.message || 'Không thể áp dụng các thay đổi.');
    } finally {
      setApplyingBatch(false);
    }
  };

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

        <Pressable
          style={styles.headerGlassBtn}
          onPress={handleResetConversation}
          hitSlop={8}
        >
          <Ionicons name="refresh-outline" size={20} color="#FFFFFF" />
        </Pressable>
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

                const { itinerary, introText, outroText, suggestions } =
                  parseItineraryAndSuggestions(msg.content, msg.suggestedPlaces);
                const hasSnapshot =
                  msg.itinerarySnapshot !== null && msg.itinerarySnapshot !== undefined;

                const hasSuggestions = suggestions.length > 0;

                return (
                  <View
                    key={msg.id}
                    style={[
                      styles.aiBubbleContainer,
                      hasSuggestions && { maxWidth: '100%', width: '100%' },
                    ]}
                  >
                    {/* 1. Lời dẫn giới thiệu (nếu có) */}
                    {introText ? (
                      <View style={[styles.aiBubble, hasSuggestions && { alignSelf: 'flex-start', maxWidth: '85%' }]}>
                        <Text style={styles.aiBubbleText}>{introText}</Text>
                        {!hasSuggestions && !outroText && !itinerary && timeStr ? (
                          <Text style={styles.aiTimeText}>{timeStr}</Text>
                        ) : null}
                      </View>
                    ) : null}

                    {/* 2. Dải thẻ gợi ý (carousel tràn viền ngang) */}
                    {hasSuggestions && (
                      <View style={{ width: '100%', marginVertical: 6 }}>
                        <ScrollView
                          horizontal
                          showsHorizontalScrollIndicator={false}
                          contentContainerStyle={styles.suggestionScroll}
                        >
                          {suggestions.map((item) => (
                            <SuggestionCard
                              key={item.id}
                              item={item}
                              isSelected={!!selectedCards[item.id]}
                              onToggleSelect={handleToggleSelectCard}
                              onViewDetail={(sug) => handleViewPlaceDetail(sug)}
                              disabled={sending || applyingBatch}
                            />
                          ))}
                        </ScrollView>
                      </View>
                    )}

                    {/* 3. Lời kết / câu hỏi thêm */}
                    {outroText ? (
                      <View style={[styles.aiBubble, hasSuggestions && { alignSelf: 'flex-start', maxWidth: '85%', marginTop: 4 }]}>
                        <Text style={styles.aiBubbleText}>{outroText}</Text>
                        {!itinerary && timeStr ? (
                          <Text style={styles.aiTimeText}>{timeStr}</Text>
                        ) : null}
                      </View>
                    ) : null}

                    {/* 4. Preview lịch trình (nếu có) */}
                    {itinerary ? (
                      <ItineraryPreviewCard
                        itinerary={itinerary}
                        onViewDetail={() => router.back()}
                      />
                    ) : null}

                    {/* 5. Nút hoàn tác */}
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

                    {/* Nếu không có gì được parse nhưng là tin nhắn AI thuần túy */}
                    {!introText && !hasSuggestions && !outroText && !itinerary && (
                      <View style={styles.aiBubble}>
                        <Text style={styles.aiBubbleText}>{msg.content}</Text>
                        {timeStr ? <Text style={styles.aiTimeText}>{timeStr}</Text> : null}
                      </View>
                    )}

                    {/* Hiển thị timestamp ở dưới nếu có suggestions và chưa render timestamp */}
                    {hasSuggestions && timeStr && (
                      <Text style={[styles.aiTimeText, { alignSelf: 'flex-start', marginLeft: 4, marginTop: 2 }]}>
                        {timeStr}
                      </Text>
                    )}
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

        {/* Sticky Batch Selection Bar */}
        {Object.keys(selectedCards).length > 0 && (
          <View style={styles.batchSelectionBar}>
            <View style={styles.batchSelectionInfo}>
              <View style={styles.batchSelectionBadge}>
                <Ionicons name="checkmark-circle" size={15} color="#0052B4" />
                <Text style={styles.batchSelectionCountText}>
                  Đã chọn {Object.keys(selectedCards).length} thay đổi
                </Text>
              </View>
              <Text style={styles.batchSelectionHintText} numberOfLines={1}>
                Chỉ tính đúng 1 lượt sửa
              </Text>
            </View>

            <View style={styles.batchSelectionActions}>
              <Pressable
                style={styles.batchClearBtn}
                onPress={() => setSelectedCards({})}
                disabled={applyingBatch}
              >
                <Text style={styles.batchClearBtnText}>Bỏ chọn</Text>
              </Pressable>

              <Pressable
                style={[styles.batchApplyBtn, applyingBatch && { opacity: 0.7 }]}
                onPress={handleApplyBatchSuggestions}
                disabled={applyingBatch}
              >
                {applyingBatch ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="sparkles" size={14} color="#FFFFFF" />
                    <Text style={styles.batchApplyBtnText}>Áp dụng thay đổi</Text>
                  </>
                )}
              </Pressable>
            </View>
          </View>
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
  suggestionScroll: {
    paddingVertical: 4,
    paddingHorizontal: 2,
    gap: 12,
    alignItems: 'flex-start',
  },
  suggestionCard: {
    width: 255,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
    marginBottom: 4,
    alignSelf: 'flex-start',
  },
  suggestionImage: {
    width: '100%',
    height: 115,
    backgroundColor: '#E2E8F0',
  },
  suggestionRatingBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderRadius: 12,
    paddingHorizontal: 7,
    paddingVertical: 3,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 2,
    elevation: 2,
  },
  suggestionRatingText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0F172A',
  },
  suggestionBody: {
    padding: Spacing.sm + 2,
    gap: 6,
  },
  suggestionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  suggestionTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  suggestionBadge: {
    backgroundColor: '#EFF6FF',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  suggestionBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#0284C7',
  },
  suggestionMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  suggestionMetaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    gap: 4,
  },
  suggestionMetaChipText: {
    fontSize: 11,
    color: '#475569',
    fontWeight: '500',
  },
  suggestionDescription: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 16,
  },
  suggestionPriceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  suggestionPriceText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#059669',
  },
  suggestionDetailChip: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 3,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  suggestionDetailChipText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  suggestionActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
  },
  suggestionDetailBtn: {
    flex: 1,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BAE6FD',
    borderRadius: 10,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  suggestionDetailBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0052B4',
  },
  suggestionCardActive: {
    borderColor: '#0060A9',
    borderWidth: 2,
    shadowColor: '#0060A9',
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 4,
  },
  suggestionSelectBtn: {
    flex: 1.2,
    backgroundColor: '#EFF6FF',
    borderWidth: 1.5,
    borderColor: '#0060A9',
    borderRadius: 10,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  suggestionSelectBtnActive: {
    backgroundColor: '#0060A9',
    borderColor: '#0060A9',
  },
  suggestionSelectBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0060A9',
  },
  suggestionSelectBtnTextActive: {
    color: '#FFFFFF',
  },
  batchSelectionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingHorizontal: 16,
    paddingVertical: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 6,
  },
  batchSelectionInfo: {
    flexDirection: 'column',
    gap: 2,
  },
  batchSelectionBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  batchSelectionCountText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0052B4',
  },
  batchSelectionHintText: {
    fontSize: 11,
    color: '#64748B',
  },
  batchSelectionActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  batchClearBtn: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
  },
  batchClearBtnText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
  batchApplyBtn: {
    backgroundColor: '#0060A9',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    shadowColor: '#0060A9',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  batchApplyBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
