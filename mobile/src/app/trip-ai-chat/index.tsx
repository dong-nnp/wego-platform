import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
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
import { tripsApi } from '@/features/trips/api/trips.api';
import { placesApi } from '@/features/places/api/places.api';
import { SmartImage } from '@/components/SmartImage';
import { toast } from '@/components/ui/Toast';
import { ChatBubbleContent, DayPlanOptionCard, DayPlanDetailModal } from '@/features/ai/components';
import { ConfirmModal, type ConfirmVariant } from '@/components/ui/ConfirmModal';
import { router } from '@/lib/navigation';
import { getFriendlyErrorMessage } from '@/lib/api-client';
import { Colors, FontSize, Spacing } from '@/lib/theme';
import type {
  ConversationMessageItem,
  DayPlanOption,
  TripDetailResponse,
} from '@/lib/types/api.types';
import { TRIP_EDIT_SUGGESTIONS } from './data';

function generateUUID(): string {
  if (typeof crypto !== 'undefined' && (crypto as any).randomUUID) {
    return (crypto as any).randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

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

export interface ParsedSuggestionCard {
  id: string;
  title: string;
  dayNumber?: number;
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
    dayNumber?: number;
    mealType?: string;
    time?: string;
    replaceTarget?: string;
    description?: string;
  }> | null,
  hasDayPlanOptions?: boolean,
  userPrompt?: string,
): {
  itinerary: ParsedItinerary | null;
  introText: string;
  outroText: string;
  suggestions: ParsedSuggestionCard[];
} {
  const hasBackendPlaces = Array.isArray(suggestedPlaces) && suggestedPlaces.length > 0;
  if (!content && !hasBackendPlaces) {
    return { itinerary: null, introText: '', outroText: '', suggestions: [] };
  }

  const safeContent = content || '';

  if (hasDayPlanOptions) {
    let cleanIntro = safeContent;
    cleanIntro = cleanIntro.replace(/```(?:json)?\s*[\s\S]*?```/g, '');
    const firstBrace = cleanIntro.indexOf('{');
    const lastBrace = cleanIntro.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      const jsonSub = cleanIntro.substring(firstBrace, lastBrace + 1);
      if (
        jsonSub.includes('dayPlanOptions') ||
        jsonSub.includes('days') ||
        jsonSub.includes('places') ||
        jsonSub.includes('optionNumber')
      ) {
        cleanIntro = (
          cleanIntro.substring(0, firstBrace) + cleanIntro.substring(lastBrace + 1)
        ).trim();
      }
    }
    return {
      itinerary: null,
      introText:
        cleanIntro.trim() ||
        'Dưới đây là một số phương án thay thế, bạn có thể lựa chọn hoặc điều chỉnh thêm:',
      outroText: '',
      suggestions: [],
    };
  }

  let jsonStr = '';
  const fenceMatch = safeContent.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
  if (fenceMatch) {
    jsonStr = fenceMatch[1];
  } else {
    const firstBrace = safeContent.indexOf('{');
    const lastBrace = safeContent.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      jsonStr = safeContent.substring(firstBrace, lastBrace + 1);
    }
  }

  let itinerary: ParsedItinerary | null = null;
  let remainingText = safeContent;

  if (jsonStr) {
    try {
      const parsed = JSON.parse(jsonStr);
      if (parsed && Array.isArray(parsed.days) && parsed.days.length > 0) {
        parsed.days.forEach((day: any) => {
          if ((!day.places || !day.places.length) && Array.isArray(day.activities)) {
            day.places = day.activities.map((a: any) => ({
              aiPlaceName: a.placeName || a.name || a.title,
              name: a.placeName || a.name || a.title,
              arrivalTime: a.startTime || a.arrivalTime,
              duration: a.duration,
              description: a.description,
            }));
          }
        });
        itinerary = parsed;
        remainingText = content
          .replace(/```(?:json)?\s*[\s\S]*?\s*```/g, '')
          .replace(jsonStr, '')
          .trim();
      } else if (parsed && Array.isArray(parsed.dayPlanOptions)) {
        remainingText = content
          .replace(/```(?:json)?\s*[\s\S]*?```/g, '')
          .replace(jsonStr, '')
          .trim();
      }
    } catch {
      if (jsonStr.includes('dayPlanOptions') || jsonStr.includes('days')) {
        remainingText = content
          .replace(/```(?:json)?\s*[\s\S]*?```/g, '')
          .replace(jsonStr, '')
          .trim();
      }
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

      const rawTitle = getField(['name', 'tên', 'quán', 'địa điểm', 'title']) || `Gợi ý ${idx + 1}`;
      const meal = getField(['meal', 'bữa']);
      const time = getField(['time', 'thời gian', 'giờ']);
      const replaceTargetRaw = getField(['replace', 'thay thế', 'thay cho', 'thay']);
      let description = getField(['desc', 'đặc sắc', 'lý do', 'mô tả', 'description']);
      const price = getField(['price', 'giá', 'mức giá']);

      // 1. Tách title thật khỏi slogan/mô tả kéo theo (ví dụ: "Nhà Hàng Sunrise – Bữa sáng sang trọng")
      let title = rawTitle;
      const dashMatch = rawTitle.match(/^([^\-–—]+)[\-–—]\s*(.+)$/);
      if (dashMatch) {
        title = dashMatch[1].trim();
        if (!description) {
          description = dashMatch[2].trim();
        }
      }

      // 2. Tìm dayNumber từ field day, time, replaceTarget hoặc header gần nhất trước thẻ
      const dayField = getField(['day', 'ngày']);
      let dayNumber: number | undefined;
      if (dayField && /^\d+$/.test(dayField)) {
        dayNumber = parseInt(dayField, 10);
      } else {
        const dayMatch = (dayField + ' ' + time + ' ' + replaceTargetRaw).match(
          /(?:ngày|day)\s*(\d+)/i,
        );
        if (dayMatch) {
          dayNumber = parseInt(dayMatch[1], 10);
        }
      }

      if (!dayNumber && m.index !== undefined) {
        const textBefore = remainingText.substring(0, m.index);
        const headerMatches = Array.from(textBefore.matchAll(/(?:ngày|day)\s*(\d+)/gi));
        if (headerMatches.length > 0) {
          const lastHeaderMatch = headerMatches[headerMatches.length - 1];
          dayNumber = parseInt(lastHeaderMatch[1], 10);
        }
      }

      // 3. Làm sạch replaceTarget: bỏ "(Ngày X)"
      const replaceTarget = replaceTargetRaw.replace(/\s*\([^)]*ngày[^)]*\)/i, '').trim();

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

      if (dayNumber) {
        badge = `NGÀY ${dayNumber}${badge !== 'GỢI Ý' ? ` • ${badge}` : ''}`;
      }

      const mealStr = meal
        ? `bữa ${meal.toLowerCase()}`
        : badge && !badge.includes('GỢI Ý') && !badge.includes('PHỔ BIẾN')
          ? badge.toLowerCase()
          : '';
      const replaceStr = replaceTarget ? `thay thế cho ${replaceTarget}` : '';
      const timeStr = time ? `lúc ${time}` : '';
      const applyParts = [
        `Áp dụng quán ${title}`,
        replaceStr,
        mealStr ? `vào ${mealStr}` : '',
        timeStr,
        `vào lịch trình`,
      ].filter(Boolean);

      const matchedPlace = suggestedPlaces?.find(
        (sp) =>
          sp.name.toLowerCase().includes(title.toLowerCase()) ||
          title.toLowerCase().includes(sp.name.toLowerCase()),
      );

      suggestions.push({
        id: `sug-card-${idx}`,
        title,
        dayNumber,
        googlePlaceId: matchedPlace?.googlePlaceId,
        placeCacheId: matchedPlace?.placeCacheId,
        badge,
        mealType: meal,
        time,
        replaceTarget,
        description: description || 'Địa điểm hấp dẫn gợi ý cho chuyến đi.',
        price,
        rating: matchedPlace?.rating || 4.8,
        imageUrl: matchedPlace?.photoUrl,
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
      outroText = lines
        .slice(tableEndIndex + 1)
        .join('\n')
        .trim();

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

          const dayMatch = (currentDay + ' ' + timeRaw).match(/(?:ngày|day)\s*(\d+)/i);
          const dayNumber = dayMatch ? parseInt(dayMatch[1], 10) : undefined;

          const badge = mealType
            ? mealType.toUpperCase()
            : currentDay
              ? currentDay.toUpperCase()
              : 'GỢI Ý';

          const matchedPlace = suggestedPlaces?.find(
            (sp) =>
              sp.name.toLowerCase().includes(title.toLowerCase()) ||
              title.toLowerCase().includes(sp.name.toLowerCase()),
          );

          suggestions.push({
            id: `sug-table-${idx}`,
            title: title || `Địa điểm ${idx + 1}`,
            dayNumber,
            googlePlaceId: matchedPlace?.googlePlaceId,
            placeCacheId: matchedPlace?.placeCacheId,
            badge,
            mealType,
            time,
            replaceTarget,
            description:
              reasonRaw.replace(/\*\*/g, '') || 'Địa điểm hấp dẫn cho chuyến đi của bạn.',
            rating: matchedPlace?.rating || 4.7 + (idx % 3) * 0.1,
            imageUrl: matchedPlace?.photoUrl,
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
    const bulletSectionRegex =
      /(?:^|\n)(?:###|\*\*)\s*(?:\d+[\.\)]\s*)?([^\n*#]+)(?:\*\*|#*)\s*\n([\s\S]*?)(?=(?:\n(?:###|\*\*)\s*(?:\d+[\.\)]\s*)?[^\n*#]+(?:\*\*|#*)|\n\s*Bạn muốn|\n\s*Vui lòng|$))/gi;
    const matches: Array<{ title: string; body: string; fullMatch: string; index: number }> = [];
    let bMatch;
    while ((bMatch = bulletSectionRegex.exec(remainingText)) !== null) {
      const rawTitle = bMatch[1].trim();
      const rawBody = bMatch[2].trim();
      const isCardLike = /vị trí|thay thế|đặc sắc|mức giá|giá|món ăn|địa chỉ/i.test(rawBody);
      const isScheduleOrOption = /lịch trình|phương án|kế hoạch|option/i.test(rawTitle);
      if (
        rawTitle &&
        !rawTitle.toLowerCase().includes('gợi ý') &&
        isCardLike &&
        !isScheduleOrOption
      ) {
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
        let rawTitle = item.title;
        let timeInTitle = '';
        const titleTimeMatch = rawTitle.match(/\(([^)]+)\)/);
        if (titleTimeMatch) {
          timeInTitle = titleTimeMatch[1].trim();
          rawTitle = rawTitle.replace(titleTimeMatch[0], '').trim();
        }

        let time = timeInTitle;
        let replaceTargetRaw = '';
        let description = '';
        let price = '';
        let badge = 'PHỔ BIẾN';

        const timeM = item.body.match(/(?:Thời gian|Vị trí đề xuất|Vị trí|Giờ)[:\s*]+([^\n]+)/i);
        if (timeM) time = timeM[1].replace(/\*\*/g, '').trim();

        const replaceM = item.body.match(/(?:Thay thế cho|Thay thế|Thay)[:\s*]+([^\n]+)/i);
        if (replaceM) replaceTargetRaw = replaceM[1].replace(/\*\*/g, '').trim();

        const descM = item.body.match(
          /(?:Đặc sắc & Lý do|Điểm đặc sắc|Lý do|Mô tả)[:\s*]+([^\n]+)/i,
        );
        if (descM) description = descM[1].replace(/\*\*/g, '').trim();

        const priceM = item.body.match(
          /(?:Mức giá tham khảo|Giá|Chi phí)[:\s*]+([^\n]+(?:\n\s*~?[0-9\s,\.kK]+(?:\s*[-–]\s*[0-9\s,\.kK]+)?(?:\s*(?:VND|VNĐ|đ|\/người))?)?)/i,
        );
        if (priceM) {
          price = priceM[1].replace(/\*\*/g, '').replace(/\n/g, ' ').trim();
        }

        // Tách title sạch khỏi slogan
        let title = rawTitle;
        const dashMatch = rawTitle.match(/^([^\-–—]+)[\-–—]\s*(.+)$/);
        if (dashMatch) {
          title = dashMatch[1].trim();
          if (!description) description = dashMatch[2].trim();
        }

        // Tìm dayNumber
        let dayNumber: number | undefined;
        const dayMatch = (time + ' ' + replaceTargetRaw).match(/(?:ngày|day)\s*(\d+)/i);
        if (dayMatch) {
          dayNumber = parseInt(dayMatch[1], 10);
        }

        const replaceTarget = replaceTargetRaw.replace(/\s*\([^)]*ngày[^)]*\)/i, '').trim();

        if (time.toLowerCase().includes('sáng')) badge = 'BỮA SÁNG';
        else if (time.toLowerCase().includes('trưa')) badge = 'BỮA TRƯA';
        else if (time.toLowerCase().includes('tối')) badge = 'BỮA TỐI';
        else if (time.toLowerCase().includes('cafe')) badge = 'CAFE';

        if (dayNumber) {
          badge = `NGÀY ${dayNumber}${badge !== 'PHỔ BIẾN' ? ` • ${badge}` : ''}`;
        }

        const replaceStr = replaceTarget ? `thay thế cho ${replaceTarget}` : '';
        const timeStr = time ? `lúc ${time}` : '';
        const badgeStr = badge && !badge.includes('PHỔ BIẾN') ? `vào ${badge.toLowerCase()}` : '';
        const applyParts = [
          `Áp dụng quán ${title}`,
          replaceStr,
          badgeStr,
          timeStr,
          `vào lịch trình`,
        ].filter(Boolean);

        const finalTitle = title;
        const matchedPlace = suggestedPlaces?.find(
          (sp) =>
            sp.name.toLowerCase().includes(finalTitle.toLowerCase()) ||
            finalTitle.toLowerCase().includes(sp.name.toLowerCase()),
        );

        suggestions.push({
          id: `sug-bullet-${sIdx}`,
          title: finalTitle,
          dayNumber,
          googlePlaceId: matchedPlace?.googlePlaceId,
          placeCacheId: matchedPlace?.placeCacheId,
          badge,
          time,
          replaceTarget,
          description: description || item.body.split('\n')[0].replace(/^[-\s*]+/, '') || '',
          price,
          rating: matchedPlace?.rating || 4.8,
          imageUrl: matchedPlace?.photoUrl,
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

  // 5. Fallback nếu không parse được thẻ từ văn bản nhưng backend có trả suggestedPlaces
  if (
    suggestions.length === 0 &&
    suggestedPlaces &&
    Array.isArray(suggestedPlaces) &&
    suggestedPlaces.length > 0
  ) {
    // Trích xuất thông tin ngày và bữa ăn từ ngữ cảnh kết hợp giữa lời dẫn và câu hỏi của người dùng
    const contextText = `${safeContent} ${userPrompt || ''}`;
    const detectedDays = Array.from(contextText.matchAll(/(?:ngày|day)\s*(\d+)/gi)).map((m) =>
      parseInt(m[1], 10),
    );
    const uniqueDays = Array.from(new Set(detectedDays));
    const isMultiDay = uniqueDays.length > 1;
    const itemsPerDay = isMultiDay ? Math.ceil(suggestedPlaces.length / uniqueDays.length) : 0;

    let detectedMeal = '';
    if (/(?:bữa\s*)?sáng|bua\s*sang|ăn\s*sáng|an\s*sang|breakfast/i.test(contextText)) {
      detectedMeal = 'BỮA SÁNG';
    } else if (/(?:bữa\s*)?trưa|bua\s*trua|ăn\s*trưa|an\s*trua|lunch/i.test(contextText)) {
      detectedMeal = 'BỮA TRƯA';
    } else if (/(?:bữa\s*)?tối|bua\s*toi|ăn\s*tối|an\s*toi|dinner/i.test(contextText)) {
      detectedMeal = 'BỮA TỐI';
    } else if (/cafe|cà phê|ca phe/i.test(contextText)) {
      detectedMeal = 'CAFE';
    } else if (/đặc sản|dac san/i.test(contextText)) {
      detectedMeal = 'ĐẶC SẢN';
    }

    let mealDesc = 'quán ăn';
    if (detectedMeal === 'BỮA SÁNG') mealDesc = 'quán ăn sáng';
    else if (detectedMeal === 'BỮA TRƯA') mealDesc = 'quán ăn trưa';
    else if (detectedMeal === 'BỮA TỐI') mealDesc = 'quán ăn tối';
    else if (detectedMeal === 'CAFE') mealDesc = 'quán cà phê';
    else if (detectedMeal === 'ĐẶC SẢN') mealDesc = 'món ngon đặc sản';

    suggestedPlaces.forEach((sp: any, idx) => {
      let dayNum = sp.dayNumber;
      if (!dayNum && isMultiDay) {
        const dayIdx = Math.min(Math.floor(idx / itemsPerDay), uniqueDays.length - 1);
        dayNum = uniqueDays[dayIdx];
      } else if (!dayNum && uniqueDays.length === 1) {
        dayNum = uniqueDays[0];
      }

      const meal = sp.mealType || detectedMeal || '';
      let badge = 'GỢI Ý';
      if (dayNum && meal) {
        badge = `NGÀY ${dayNum} • ${meal.toUpperCase()}`;
      } else if (dayNum) {
        badge = `NGÀY ${dayNum}`;
      } else if (meal) {
        badge = meal.toUpperCase();
      }

      suggestions.push({
        id: `sug-backend-${idx}`,
        title: sp.name,
        googlePlaceId: sp.googlePlaceId,
        placeCacheId: sp.placeCacheId,
        dayNumber: dayNum,
        mealType: meal,
        badge,
        description:
          sp.description || sp.formattedAddress || 'Địa điểm hấp dẫn được gợi ý cho chuyến đi.',
        rating: sp.rating || 4.8,
        imageUrl: sp.photoUrl,
        applyPrompt: `Áp dụng quán ${sp.name} vào lịch trình`,
      });
    });

    if (
      !introText ||
      introText === '---' ||
      introText === '***' ||
      /^[\s\-\*\_]{3,}$/.test(introText) ||
      introText.includes('quán ăn đặc sản')
    ) {
      if (isMultiDay) {
        introText = `Dưới đây là các ${mealDesc} gợi ý cho ${uniqueDays.map((d) => `Ngày ${d}`).join(' và ')} của bạn:`;
      } else if (uniqueDays.length === 1) {
        introText = `Dưới đây là các ${mealDesc} gợi ý cho Ngày ${uniqueDays[0]} của bạn:`;
      } else {
        introText = `Dưới đây là các ${mealDesc} gợi ý cho lịch trình của bạn:`;
      }
    }
  }

  // Clean introText & outroText from lone markdown header symbols or horizontal rules (---, ***)
  introText = introText
    .replace(/^#{1,4}\s*/g, '')
    .replace(/^[\s\-\*\_]{3,}\s*$/gm, '')
    .trim();
  outroText = outroText
    .replace(/^#{1,4}\s*/g, '')
    .replace(/^[\s\-\*\_]{3,}\s*$/gm, '')
    .trim();

  if (introText === '---' || introText === '***' || /^[\s\-\*\_]{3,}$/.test(introText)) {
    introText =
      suggestions.length > 0 ? 'Dưới đây là các gợi ý địa điểm phù hợp cho yêu cầu của bạn:' : '';
  }
  if (outroText === '---' || outroText === '***' || /^[\s\-\*\_]{3,}$/.test(outroText)) {
    outroText = '';
  }

  return {
    itinerary,
    introText,
    outroText,
    suggestions,
  };
}

interface SuggestionGroup {
  key: string;
  dayNumber?: number;
  label: string;
  iconName: keyof typeof Ionicons.glyphMap;
  items: ParsedSuggestionCard[];
}

function groupSuggestions(suggestions: ParsedSuggestionCard[]): SuggestionGroup[] {
  if (suggestions.length === 0) return [];

  const groupMap = new Map<string, SuggestionGroup>();

  for (const item of suggestions) {
    let mealLabel = '';
    if (item.mealType) {
      mealLabel = item.mealType.toUpperCase();
      if (!mealLabel.startsWith('BỮA') && !mealLabel.includes('CAFE')) {
        mealLabel = `BỮA ${mealLabel}`;
      }
    } else if (item.badge && item.badge.includes('•')) {
      const parts = item.badge.split('•').map((p) => p.trim());
      mealLabel = parts[1] || '';
    } else if (item.badge && !item.badge.includes('GỢI Ý') && !item.badge.includes('PHỔ BIẾN')) {
      mealLabel = item.badge;
    }

    let key = 'general';
    let label = 'GỢI Ý ĐỀ XUẤT';
    let iconName: keyof typeof Ionicons.glyphMap = 'sparkles';

    if (item.dayNumber) {
      key = `day-${item.dayNumber}-${mealLabel || 'all'}`;
      label = `NGÀY ${item.dayNumber}${mealLabel ? ` • ${mealLabel}` : ''}`;
      iconName = mealLabel.includes('SÁNG')
        ? 'sunny-outline'
        : mealLabel.includes('TRƯA')
          ? 'partly-sunny-outline'
          : mealLabel.includes('TỐI')
            ? 'moon-outline'
            : mealLabel.includes('CAFE')
              ? 'cafe-outline'
              : 'calendar-outline';
    } else if (mealLabel) {
      key = `meal-${mealLabel}`;
      label = mealLabel;
      iconName = mealLabel.includes('SÁNG')
        ? 'sunny-outline'
        : mealLabel.includes('TRƯA')
          ? 'partly-sunny-outline'
          : mealLabel.includes('TỐI')
            ? 'moon-outline'
            : 'restaurant-outline';
    }

    if (!groupMap.has(key)) {
      groupMap.set(key, {
        key,
        dayNumber: item.dayNumber,
        label,
        iconName,
        items: [],
      });
    }

    groupMap.get(key)!.items.push(item);
  }

  return Array.from(groupMap.values());
}

function SuggestionCard({
  item,
  isSelected,
  onToggleSelect,
  onViewDetail,
  disabled,
  compactBadge,
  isApplied,
  isExpired,
}: {
  item: ParsedSuggestionCard;
  isSelected: boolean;
  onToggleSelect: (item: ParsedSuggestionCard) => void;
  onViewDetail: (item: ParsedSuggestionCard) => void;
  disabled: boolean;
  compactBadge?: boolean;
  isApplied?: boolean;
  isExpired?: boolean;
}) {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  const displayBadge =
    compactBadge && item.badge ? item.badge.replace(/^NGÀY\s*\d+\s*•\s*/i, '').trim() : item.badge;

  const isDisabled = disabled || isApplied || isExpired;

  return (
    <View
      style={[
        styles.suggestionCard,
        isSelected && styles.suggestionCardActive,
        isApplied && {
          borderColor: themeColor('#A7F3D0', 'border'),
          backgroundColor: themeColor('#F0FDF4', 'background'),
        },
        isExpired && { opacity: 0.65 },
      ]}
    >
      <Pressable
        onPress={() => (!isDisabled ? onToggleSelect(item) : onViewDetail(item))}
        style={({ pressed }) => [pressed && { opacity: 0.9 }]}
      >
        <SmartImage
          source={item.imageUrl ? { uri: item.imageUrl } : null}
          categoryInfo={{
            name: item.title,
            mealType: item.mealType,
            badge: item.badge,
          }}
          style={styles.suggestionImage}
          resizeMode="cover"
          showIllustrationBadge={true}
          badgePosition="top-left"
        />
        <View style={styles.suggestionRatingBadge}>
          <Ionicons name="star" size={11} color={themeColor('#EAB308')} />
          <Text style={styles.suggestionRatingText}>{item.rating?.toFixed(1) || '4.8'}</Text>
        </View>
        <View style={styles.suggestionDetailChip}>
          <Text style={styles.suggestionDetailChipText}>Xem chi tiết</Text>
          <Ionicons name="chevron-forward" size={11} color={themeColor('#FFFFFF')} />
        </View>
      </Pressable>

      <View style={styles.suggestionBody}>
        <Pressable onPress={() => !isDisabled && onToggleSelect(item)}>
          <View style={styles.suggestionTitleRow}>
            <Text
              style={[styles.suggestionTitle, isExpired && { color: themeColor('#64748B') }]}
              numberOfLines={1}
            >
              {item.title}
            </Text>
            {isApplied ? (
              <View
                style={[
                  styles.suggestionBadge,
                  {
                    backgroundColor: themeColor('#ECFDF5', 'background'),
                    borderColor: themeColor('#A7F3D0', 'border'),
                    borderWidth: 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.suggestionBadgeText,
                    { color: themeColor('#059669'), fontWeight: '700' },
                  ]}
                >
                  ĐÃ ÁP DỤNG
                </Text>
              </View>
            ) : displayBadge ? (
              <View style={styles.suggestionBadge}>
                <Text style={styles.suggestionBadgeText}>{displayBadge}</Text>
              </View>
            ) : null}
          </View>
        </Pressable>

        {item.time || item.replaceTarget ? (
          <View style={styles.suggestionMetaRow}>
            {item.time ? (
              <View style={styles.suggestionMetaChip}>
                <Ionicons name="time-outline" size={11} color={themeColor('#0284C7')} />
                <Text style={styles.suggestionMetaChipText} numberOfLines={1}>
                  {item.time}
                </Text>
              </View>
            ) : null}
            {item.replaceTarget ? (
              <View
                style={[
                  styles.suggestionMetaChip,
                  { backgroundColor: themeColor('#FEF3C7', 'background') },
                ]}
              >
                <Ionicons name="swap-horizontal" size={11} color={themeColor('#B45309')} />
                <Text
                  style={[styles.suggestionMetaChipText, { color: themeColor('#B45309') }]}
                  numberOfLines={1}
                >
                  Thay: {item.replaceTarget}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}

        <Text
          style={[styles.suggestionDescription, isExpired && { color: themeColor('#94A3B8') }]}
          numberOfLines={2}
        >
          {item.description}
        </Text>

        {item.price ? (
          <View style={styles.suggestionPriceRow}>
            <Ionicons name="cash-outline" size={12} color={themeColor('#059669')} />
            <Text style={styles.suggestionPriceText}>{item.price}</Text>
          </View>
        ) : null}

        <View style={styles.suggestionActionsRow}>
          <Pressable style={styles.suggestionDetailBtn} onPress={() => onViewDetail(item)}>
            <Ionicons name="information-circle-outline" size={13} color={themeColor('#0052B4')} />
            <Text style={styles.suggestionDetailBtnText}>Chi tiết</Text>
          </Pressable>

          {isApplied ? (
            <View
              style={[
                styles.suggestionSelectBtn,
                {
                  backgroundColor: themeColor('#ECFDF5', 'background'),
                  borderColor: themeColor('#A7F3D0', 'border'),
                  borderWidth: 1,
                },
              ]}
            >
              <Ionicons name="checkmark-circle" size={14} color={themeColor('#059669')} />
              <Text
                style={[
                  styles.suggestionSelectBtnText,
                  { color: themeColor('#059669'), fontWeight: '700' },
                ]}
              >
                Đã áp dụng
              </Text>
            </View>
          ) : isExpired ? (
            <View
              style={[
                styles.suggestionSelectBtn,
                {
                  backgroundColor: themeColor('#F1F5F9', 'background'),
                  borderColor: themeColor('#E2E8F0', 'border'),
                  borderWidth: 1,
                },
              ]}
            >
              <Ionicons name="ban-outline" size={14} color={themeColor('#94A3B8')} />
              <Text style={[styles.suggestionSelectBtnText, { color: themeColor('#94A3B8') }]}>
                Hết hiệu lực
              </Text>
            </View>
          ) : (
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
                color={themeColor(isSelected ? '#FFFFFF' : '#0060A9')}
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
          )}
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
  isApplied = false,
  onApply,
  isApplying = false,
  onViewDetail,
}: {
  itinerary: ParsedItinerary;
  isApplied?: boolean;
  onApply?: () => void;
  isApplying?: boolean;
  onViewDetail: () => void;
}) {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  const [expandedDay, setExpandedDay] = useState<number | null>(itinerary.days[0]?.dayNumber ?? 1);

  return (
    <View style={styles.itineraryCard}>
      <LinearGradient
        colors={isApplied ? ['#059669', '#10B981'] : ['#004481', '#0070E0']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.itineraryCardHeader}
      >
        <View style={styles.itineraryHeaderIcon}>
          <Ionicons
            name={isApplied ? 'checkmark-done-circle' : 'sparkles'}
            size={16}
            color={themeColor('#FFFFFF')}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.itineraryCardTitle}>
            {isApplied ? 'Lịch trình đã được cập nhật' : 'Đề xuất tối ưu lịch trình'}
          </Text>
          <Text style={styles.itineraryCardSubtitle}>
            {itinerary.days.length} ngày khám phá •{' '}
            {isApplied ? 'Đã lưu vào chuyến đi' : 'Xem trước (Chưa áp dụng)'}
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
                <View
                  style={[
                    styles.itineraryDayBadge,
                    isApplied && { backgroundColor: themeColor('#059669', 'background') },
                  ]}
                >
                  <Text style={styles.itineraryDayBadgeText}>Ngày {dayNum}</Text>
                </View>
                <Text style={styles.itineraryDayTitle} numberOfLines={1}>
                  {day.title || `Khám phá ngày ${dayNum}`}
                </Text>
                <Text style={styles.itineraryPlacesCount}>{placesCount} điểm</Text>
                <Ionicons
                  name={isExpanded ? 'chevron-up' : 'chevron-down'}
                  size={15}
                  color={themeColor('#64748B')}
                />
              </Pressable>

              {isExpanded &&
                day.places &&
                day.places.length > 0 &&
                (() => {
                  let cursorMinutes = 8 * 60;
                  if ((day as any).dayStartTime) {
                    const m = String((day as any).dayStartTime).match(/T?(\d{1,2}):(\d{2})/);
                    if (m) cursorMinutes = parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
                  }

                  const rawTimes = day.places.map((p) =>
                    formatMiniTime(p.arrivalTime || (p as any).startTime),
                  );
                  const validTimes = rawTimes.filter(Boolean);
                  const allIdentical =
                    validTimes.length > 1 && validTimes.every((t) => t === validTimes[0]);

                  const displayTimes = day.places.map((place, idx) => {
                    const raw = rawTimes[idx];
                    const duration =
                      typeof place.duration === 'number' && place.duration > 0
                        ? place.duration
                        : 60;
                    if (raw && !allIdentical) {
                      const match = raw.match(/(\d{1,2}):(\d{2})/);
                      if (match) {
                        const placeMins = parseInt(match[1], 10) * 60 + parseInt(match[2], 10);
                        if (placeMins >= cursorMinutes || idx === 0) {
                          cursorMinutes = placeMins + duration + 20;
                          return raw;
                        }
                      }
                    }
                    const hh = String(Math.floor(cursorMinutes / 60) % 24).padStart(2, '0');
                    const mm = String(cursorMinutes % 60).padStart(2, '0');
                    cursorMinutes += duration + 20;
                    return `${hh}:${mm}`;
                  });

                  return (
                    <View style={styles.itineraryPlacesList}>
                      {day.places.map((place, pIdx) => {
                        const placeName =
                          place.aiPlaceName ||
                          place.name ||
                          (place as any).placeName ||
                          (place as any).title ||
                          'Địa điểm';
                        const timeStr = displayTimes[pIdx];
                        return (
                          <View key={pIdx} style={styles.itineraryPlaceItem}>
                            <View
                              style={[
                                styles.itineraryPlaceBullet,
                                isApplied && {
                                  backgroundColor: themeColor('#ECFDF5', 'background'),
                                },
                              ]}
                            >
                              <Ionicons
                                name="location"
                                size={12}
                                color={themeColor(isApplied ? '#059669' : '#0052B4')}
                              />
                            </View>
                            <View style={{ flex: 1 }}>
                              <View style={styles.itineraryPlaceNameRow}>
                                <Text style={styles.itineraryPlaceName} numberOfLines={1}>
                                  {placeName}
                                </Text>
                                {timeStr ? (
                                  <Text
                                    style={[
                                      styles.itineraryPlaceTime,
                                      isApplied && {
                                        color: themeColor('#059669'),
                                        backgroundColor: themeColor('#ECFDF5', 'background'),
                                      },
                                    ]}
                                  >
                                    {timeStr}
                                  </Text>
                                ) : null}
                              </View>
                              {place.duration ? (
                                <Text style={styles.itineraryPlaceDuration}>
                                  ⏱ {place.duration} phút
                                </Text>
                              ) : null}
                              {place.note || (place as any).description ? (
                                <Text style={styles.itineraryPlaceNote} numberOfLines={2}>
                                  💡 {place.note || (place as any).description}
                                </Text>
                              ) : null}
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  );
                })()}
            </View>
          );
        })}
      </View>

      {!isApplied && onApply ? (
        <View style={styles.itineraryActionContainer}>
          <Pressable
            style={[styles.itineraryApplyBtn, isApplying && { opacity: 0.7 }]}
            onPress={onApply}
            disabled={isApplying}
          >
            <LinearGradient
              colors={['#0052B4', '#0070E0']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.itineraryApplyBtnGradient}
            >
              {isApplying ? (
                <ActivityIndicator size="small" color={themeColor('#FFFFFF')} />
              ) : (
                <Ionicons name="checkmark-circle" size={17} color={themeColor('#FFFFFF')} />
              )}
              <Text style={styles.itineraryApplyBtnText}>
                {isApplying ? 'Đang áp dụng vào chuyến đi...' : 'Áp dụng đề xuất này'}
              </Text>
            </LinearGradient>
          </Pressable>
          <Text style={styles.itineraryApplyHint}>
            ⚡ Trừ 1 lượt sửa • Bạn có thể hoàn tác bất kỳ lúc nào
          </Text>
        </View>
      ) : (
        <Pressable style={styles.viewDetailBtn} onPress={onViewDetail}>
          <Text style={styles.viewDetailBtnText}>Xem trên lịch trình chi tiết</Text>
          <Ionicons name="arrow-forward" size={14} color={themeColor('#0052B4')} />
        </Pressable>
      )}
    </View>
  );
}

function getMessageActionStatus(
  msg: ConversationMessageItem,
  msgIdx: number,
  allMessages: ConversationMessageItem[],
  appliedDayPlans: Record<number, string>,
  appliedBatchMessages: Record<number, boolean>,
  appliedProposalMessages: Record<number, boolean>,
) {
  // Check if any confirmation message with itinerarySnapshot exists AFTER this message
  const newerSnapshotExists = allMessages
    .slice(msgIdx + 1)
    .some((m) => m.itinerarySnapshot !== null && m.itinerarySnapshot !== undefined);

  // Check if a newer AI message proposing actions exists after this message
  const newerAiWithActionsExists = allMessages.slice(msgIdx + 1).some((m) => {
    const isAi = m.role === 'assistant';
    const hasOptions = Array.isArray(m.dayPlanOptions) && m.dayPlanOptions.length > 0;
    const hasCards = m.content && m.content.includes(':::place-card');
    const hasProp = !!m.itineraryProposal;
    return isAi && (hasOptions || hasCards || hasProp);
  });

  // Did this specific message have a day plan applied?
  let appliedDayPlanOptionId = appliedDayPlans[msg.id];
  if (!appliedDayPlanOptionId && newerSnapshotExists) {
    const nextMsg = allMessages.slice(msgIdx + 1).find((m) => m.itinerarySnapshot);
    if (nextMsg && nextMsg.content) {
      const match = nextMsg.content.match(/phương án \*\*"([^"]+)"\*\*/i);
      if (match) {
        appliedDayPlanOptionId = match[1];
      }
    }
  }

  const isDayPlanAppliedInThisMsg = !!appliedDayPlanOptionId;
  const isBatchAppliedInThisMsg =
    !!appliedBatchMessages[msg.id] || (newerSnapshotExists && !isDayPlanAppliedInThisMsg);
  const isProposalAppliedInThisMsg =
    !!appliedProposalMessages[msg.id] ||
    (newerSnapshotExists && !isDayPlanAppliedInThisMsg && !isBatchAppliedInThisMsg);

  // If this message or any action after it was applied, or a newer AI action message exists:
  const isSuperseded = newerSnapshotExists || newerAiWithActionsExists;

  return {
    appliedDayPlanOptionId,
    isDayPlanAppliedInThisMsg,
    isBatchAppliedInThisMsg,
    isProposalAppliedInThisMsg,
    isSuperseded,
  };
}

export default function TripAiChatScreen() {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  const params = useLocalSearchParams<{
    tripId?: string;
    destination?: string;
    initialPrompt?: string;
  }>();

  const tripId = params.tripId ? Number(params.tripId) : null;
  const destination = params.destination || 'Chuyến đi';

  const insets = useSafeAreaInsets();
  const [trip, setTrip] = useState<TripDetailResponse | null>(null);
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ConversationMessageItem[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [streamingStatus, setStreamingStatus] = useState<string>('');
  const [failedMessage, setFailedMessage] = useState<{
    content: string;
    clientMessageId: string;
  } | null>(null);
  const lastClientMessageIdRef = useRef<string>('');
  const abortStreamRef = useRef<(() => void) | null>(null);
  const isSendingRef = useRef<boolean>(false);
  const [input, setInput] = useState(params.initialPrompt || '');
  const [converting, setConverting] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const [selectedCards, setSelectedCards] = useState<Record<string, ParsedSuggestionCard>>({});
  const [applyingBatch, setApplyingBatch] = useState(false);
  const [applyingDayPlan, setApplyingDayPlan] = useState(false);
  const [applyingProposalId, setApplyingProposalId] = useState<number | null>(null);
  const [appliedDayPlans, setAppliedDayPlans] = useState<Record<number, string>>({});
  const [appliedBatchMessages, setAppliedBatchMessages] = useState<Record<number, boolean>>({});
  const [appliedProposalMessages, setAppliedProposalMessages] = useState<Record<number, boolean>>(
    {},
  );
  const [viewingDayPlanOption, setViewingDayPlanOption] = useState<{
    option: DayPlanOption;
    messageId: number;
  } | null>(null);
  const [confirmModal, setConfirmModal] = useState<{
    visible: boolean;
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    variant?: ConfirmVariant;
    icon?: keyof typeof Ionicons.glyphMap;
    onConfirm: () => void | Promise<void>;
  } | null>(null);
  const [confirmModalLoading, setConfirmModalLoading] = useState(false);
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
        tripId,
      );
      setConversationId(conv.id);

      // Load conversation messages
      const fullConv = await aiApi.getConversation(conv.id);
      setMessages(fullConv.messages || []);
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message || 'Không thể tải phòng trò chuyện AI.',
        'Lỗi khởi tạo',
      );
    } finally {
      setInitialLoading(false);
    }
  }, [tripId]);

  useEffect(() => {
    initChat();
  }, [initChat]);

  const handleSend = async (textToSend?: string, retryClientMessageId?: string) => {
    const content = (textToSend ?? input).trim();
    if (!content || sending || isSendingRef.current || !conversationId) return;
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

    const clientMessageId =
      retryClientMessageId || `cmsg_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    lastClientMessageIdRef.current = clientMessageId;

    const tempUserMsg: ConversationMessageItem = {
      id: Date.now(),
      conversationId,
      role: 'user',
      content,
      createdAt: new Date().toISOString(),
    };

    const tempAiId = -Date.now();
    let accumulatedContent = '';

    const tempAiMsg: ConversationMessageItem = {
      id: tempAiId,
      conversationId,
      role: 'assistant',
      content: '',
      createdAt: new Date().toISOString(),
    };

    if (!retryClientMessageId) {
      setMessages((prev) => [...prev, tempUserMsg, tempAiMsg]);
    } else {
      setMessages((prev) => [...prev, tempAiMsg]);
    }
    setSending(true);
    setStreamingStatus('AI đang chuẩn bị xử lý...');
    setFailedMessage(null);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);

    abortStreamRef.current = aiApi.sendMessageStream(conversationId, content, clientMessageId, {
      onStatus: (_stage, message) => {
        setStreamingStatus(message);
      },
      onTextDelta: (delta) => {
        accumulatedContent += delta;
        setMessages((prev) =>
          prev.map((m) => (m.id === tempAiId ? { ...m, content: accumulatedContent } : m)),
        );
        setTimeout(() => scrollRef.current?.scrollToEnd({ animated: false }), 40);
      },
      onItineraryCard: (proposal) => {
        setMessages((prev) =>
          prev.map((m) => (m.id === tempAiId ? { ...m, itineraryProposal: proposal } : m)),
        );
      },
      onDayPlanOptions: (options) => {
        setMessages((prev) =>
          prev.map((m) => (m.id === tempAiId ? { ...m, dayPlanOptions: options } : m)),
        );
      },
      onSuggestedPlaces: (places) => {
        setMessages((prev) =>
          prev.map((m) => (m.id === tempAiId ? { ...m, suggestedPlaces: places } : m)),
        );
      },
      onDone: (messageId) => {
        setMessages((prev) => prev.map((m) => (m.id === tempAiId ? { ...m, id: messageId } : m)));
        isSendingRef.current = false;
        setSending(false);
        setStreamingStatus('');
        setFailedMessage(null);
        abortStreamRef.current = null;
        if (tripId) {
          tripsApi
            .getTripDetail(tripId)
            .then(setTrip)
            .catch(() => {});
        }
        setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
      },
      onError: (err) => {
        isSendingRef.current = false;
        toast.error(
          err?.message || 'Mất kết nối với AI. Nhấn Thử lại để nhận kết quả.',
          'Lỗi kết nối',
        );
        setSending(false);
        setStreamingStatus('');
        abortStreamRef.current = null;
        setFailedMessage({ content, clientMessageId });
        if (!accumulatedContent && !retryClientMessageId) {
          setMessages((prev) => prev.filter((m) => m.id !== tempUserMsg.id && m.id !== tempAiId));
        }
      },
    });
  };

  const handleConvertCredit = async () => {
    if (!tripId) return;
    try {
      setConverting(true);
      const res = await tripsApi.convertCreditToEdits(tripId);
      toast.success(res.message || 'Đã thêm lượt chỉnh sửa AI thành công!');
      const updatedTrip = await tripsApi.getTripDetail(tripId);
      setTrip(updatedTrip);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Không đủ credit để quy đổi.');
    } finally {
      setConverting(false);
    }
  };

  const handleUndoEdit = (messageId: number) => {
    if (!tripId) return;

    setConfirmModal({
      visible: true,
      title: 'Hoàn tác chỉnh sửa',
      message: 'Bạn có muốn khôi phục lại lịch trình trước lần sửa đổi này?',
      confirmText: 'Hoàn tác',
      cancelText: 'Hủy',
      variant: 'danger',
      icon: 'arrow-undo-outline',
      onConfirm: async () => {
        try {
          setUndoing(true);
          await tripsApi.undoEdit(tripId, messageId);
          const updatedTrip = await tripsApi.getTripDetail(tripId);
          setTrip(updatedTrip);
          if (conversationId) {
            const fullConv = await aiApi.getConversation(conversationId);
            setMessages(fullConv.messages || []);
          }
          toast.success('Đã khôi phục lại lịch trình trước đó!');
        } catch (err: any) {
          toast.error(err?.response?.data?.message || 'Không thể hoàn tác lịch trình.');
        } finally {
          setUndoing(false);
        }
      },
    });
  };

  const remainingEdits = trip ? Math.max(0, trip.freeAIEditLimit - trip.usedAIEditCount) : 0;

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

    toast.warning(`Không tìm thấy chi tiết địa điểm "${item.title}" trên Google Maps.`);
  };

  const handleResetConversation = () => {
    if (!tripId || sending) return;
    setConfirmModal({
      visible: true,
      title: 'Bắt đầu đoạn chat mới',
      message:
        'Bạn có muốn xóa đoạn chat hiện tại và bắt đầu hội thoại mới với AI cho chuyến đi này?',
      confirmText: 'Bắt đầu mới',
      cancelText: 'Hủy',
      variant: 'primary',
      icon: 'refresh-outline',
      onConfirm: async () => {
        try {
          setInitialLoading(true);
          const tripData = await tripsApi.getTripDetail(tripId);
          setTrip(tripData);
          const conv = await aiApi.createConversation(
            `Chỉnh sửa lịch trình: ${tripData.title}`,
            tripId,
            true,
          );
          setConversationId(conv.id);
          setMessages([]);
        } catch {
          toast.error('Không thể khởi tạo đoạn chat mới.');
        } finally {
          setInitialLoading(false);
        }
      },
    });
  };

  const handleToggleSelectCard = (item: ParsedSuggestionCard) => {
    setSelectedCards((prev) => {
      const next = { ...prev };
      if (next[item.id]) {
        delete next[item.id];
      } else {
        // Chỉ bỏ chọn thẻ cũ nếu trùng CÙNG 1 NGÀY và CÙNG 1 BỮA / SLOT
        for (const [k, v] of Object.entries(next)) {
          const isSameDay =
            (item.dayNumber && v.dayNumber && item.dayNumber === v.dayNumber) ||
            (!item.dayNumber && !v.dayNumber);

          const sameReplace =
            isSameDay &&
            item.replaceTarget &&
            v.replaceTarget &&
            item.replaceTarget.toLowerCase() === v.replaceTarget.toLowerCase();

          const sameTimeMeal =
            isSameDay &&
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
      setConfirmModal({
        visible: true,
        title: 'Hết lượt chỉnh sửa miễn phí',
        message:
          'Bạn đã dùng hết lượt chỉnh sửa AI miễn phí. Bạn có muốn đổi 1 credit để nhận thêm 3 lượt sửa?',
        confirmText: 'Đổi ngay',
        cancelText: 'Để sau',
        variant: 'primary',
        icon: 'sparkles-outline',
        onConfirm: handleConvertCredit,
      });
      return;
    }

    try {
      setApplyingBatch(true);
      const res = await aiApi.applyBatchSuggestions(tripId, {
        conversationId: conversationId ?? undefined,
        suggestions: items.map((s) => ({
          title: s.title,
          dayNumber: s.dayNumber,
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
      setAppliedBatchMessages((prev) => {
        const next = { ...prev };
        messages.forEach((m) => {
          if (m.role === 'assistant') {
            next[m.id] = true;
          }
        });
        return next;
      });
      toast.success(`Đã áp dụng thành công ${res.appliedCount} thay đổi vào lịch trình!`);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 150);
    } catch (err: any) {
      toast.error(
        getFriendlyErrorMessage(err) ||
          err?.response?.data?.message ||
          err?.message ||
          'Không thể áp dụng các thay đổi.',
        'Lỗi áp dụng',
      );
    } finally {
      setApplyingBatch(false);
    }
  };

  const handleApplyDayPlan = (option: DayPlanOption, messageId: number) => {
    if (!tripId || applyingDayPlan) return;

    if (trip && trip.usedAIEditCount >= trip.freeAIEditLimit) {
      setConfirmModal({
        visible: true,
        title: 'Hết lượt chỉnh sửa miễn phí',
        message:
          'Bạn đã dùng hết lượt chỉnh sửa AI miễn phí. Bạn có muốn đổi 1 credit để nhận thêm 3 lượt sửa?',
        confirmText: 'Đổi ngay',
        cancelText: 'Để sau',
        variant: 'primary',
        icon: 'sparkles-outline',
        onConfirm: handleConvertCredit,
      });
      return;
    }

    setConfirmModal({
      visible: true,
      title: 'Áp dụng phương án lịch trình',
      message: `Bạn có chắc chắn muốn thay thế toàn bộ lịch trình Ngày ${option.dayNumber} bằng phương án "${option.title}"?\n\nThao tác này sẽ trừ 1 lượt chỉnh sửa AI.`,
      confirmText: 'Áp dụng',
      cancelText: 'Hủy',
      variant: 'primary',
      icon: 'checkmark-circle-outline',
      onConfirm: async () => {
        try {
          setApplyingDayPlan(true);
          const requestId = generateUUID();
          const res = await aiApi.applyDayPlan(tripId, {
            requestId,
            messageId,
            optionId: option.optionId,
          });

          if (res.trip) {
            setTrip(res.trip);
          }
          if (res.message) {
            setMessages((prev) => [...prev, res.message!]);
          }
          setAppliedDayPlans((prev) => ({
            ...prev,
            [messageId]: option.optionId || option.title,
          }));
          setViewingDayPlanOption(null);
          toast.success(
            `Đã áp dụng phương án "${option.title}" cho Ngày ${option.dayNumber}! Bạn có thể nhấn Hoàn tác trong đoạn chat nếu muốn quay lại.`,
          );
          setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 150);
        } catch (err: any) {
          toast.error(
            getFriendlyErrorMessage(err) ||
              err?.response?.data?.message ||
              err?.message ||
              'Có lỗi xảy ra khi áp dụng phương án.',
            'Không thể áp dụng',
          );
        } finally {
          setApplyingDayPlan(false);
        }
      },
    });
  };

  const handleApplyItineraryProposal = (messageId: number) => {
    if (!tripId || applyingProposalId !== null) return;

    if (trip && trip.usedAIEditCount >= trip.freeAIEditLimit) {
      setConfirmModal({
        visible: true,
        title: 'Hết lượt chỉnh sửa miễn phí',
        message:
          'Bạn đã dùng hết lượt chỉnh sửa AI miễn phí. Bạn có muốn đổi 1 credit để nhận thêm 3 lượt sửa?',
        confirmText: 'Đổi ngay',
        cancelText: 'Để sau',
        variant: 'primary',
        icon: 'sparkles-outline',
        onConfirm: handleConvertCredit,
      });
      return;
    }

    setConfirmModal({
      visible: true,
      title: 'Áp dụng đề xuất lịch trình',
      message:
        'Bạn có chắc chắn muốn áp dụng đề xuất tối ưu này vào toàn bộ lịch trình chuyến đi?\n\nThao tác này sẽ trừ 1 lượt chỉnh sửa AI. Bạn có thể hoàn tác sau khi áp dụng.',
      confirmText: 'Áp dụng',
      cancelText: 'Hủy',
      variant: 'primary',
      icon: 'sparkles-outline',
      onConfirm: async () => {
        try {
          setApplyingProposalId(messageId);
          const requestId = generateUUID();
          const res = await aiApi.applyItineraryProposal(tripId, {
            requestId,
            messageId,
          });

          if (res.trip) {
            setTrip(res.trip);
          }
          setAppliedProposalMessages((prev) => ({
            ...prev,
            [messageId]: true,
          }));
          setMessages((prev) => {
            const updated = prev.map((m) =>
              m.id === messageId
                ? { ...m, itinerarySnapshot: res.trip ? {} : m.itinerarySnapshot }
                : m,
            );
            if (res.message && !updated.some((m) => m.id === res.message!.id)) {
              return [...updated, res.message];
            }
            return updated;
          });

          toast.success(
            'Đã cập nhật toàn bộ lịch trình chuyến đi theo đề xuất tối ưu! Bạn có thể nhấn Hoàn tác bất kỳ lúc nào.',
          );
          setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 150);
        } catch (err: any) {
          toast.error(
            getFriendlyErrorMessage(err) ||
              err?.response?.data?.message ||
              err?.message ||
              'Có lỗi xảy ra khi áp dụng đề xuất.',
            'Không thể áp dụng',
          );
        } finally {
          setApplyingProposalId(null);
        }
      },
    });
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
        <Pressable style={styles.headerGlassBtn} onPress={() => router.back()} hitSlop={8}>
          <Ionicons name="arrow-back" size={22} color={themeColor('#FFFFFF')} />
        </Pressable>

        {/* 3D Illustration Avatar Bot với viền Glow nhẹ */}
        <View style={styles.avatarGlowContainer}>
          <LinearGradient colors={['#38BDF8', '#0284C7', '#0369A1']} style={styles.avatarGradient}>
            <Ionicons name="sparkles" size={18} color={themeColor('#FFFFFF')} />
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

        <Pressable style={styles.headerGlassBtn} onPress={handleResetConversation} hitSlop={8}>
          <Ionicons name="refresh-outline" size={20} color={themeColor('#FFFFFF')} />
        </Pressable>
      </LinearGradient>

      {/* AI Edit limit banner */}
      {trip && (
        <View style={styles.limitBanner}>
          <View style={styles.limitInfo}>
            <Ionicons name="sparkles-outline" size={14} color={themeColor('#0060A9')} />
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
              <Pressable style={styles.buyPkgBtn} onPress={() => router.push('/pricing' as never)}>
                <Text style={styles.buyPkgBtnText}>Mua thêm</Text>
              </Pressable>
            </View>
          )}
        </View>
      )}

      {/* Chat Area */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
      >
        {initialLoading ? (
          <View style={styles.centerContainer}>
            <ActivityIndicator size="large" color={themeColor('#0060A9')} />
            <Text style={styles.loadingText}>Đang kết nối với trợ lý AI...</Text>
          </View>
        ) : (
          <ScrollView
            ref={scrollRef}
            style={styles.chatScroll}
            contentContainerStyle={styles.chatContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
          >
            {messages.length === 0 ? (
              <View style={styles.emptyContainer}>
                <View style={styles.emptyIconBox}>
                  <Ionicons name="sparkles" size={28} color={themeColor('#0060A9')} />
                </View>
                <Text style={styles.emptyTitle}>Sửa đổi lịch trình cùng AI</Text>
                <Text style={styles.emptySubtitle}>
                  Bạn có thể yêu cầu AI thay đổi quán ăn, thêm địa điểm check-in, đổi thứ tự di
                  chuyển hoặc tối ưu lại ngân sách.
                </Text>

                <View style={styles.suggestionsContainer}>
                  <Text style={styles.suggestionsTitle}>Yêu cầu mẫu:</Text>
                  {TRIP_EDIT_SUGGESTIONS.map((sug) => (
                    <Pressable
                      key={sug.id}
                      style={styles.suggestionChip}
                      onPress={() => handleSend(sug.label)}
                    >
                      <Ionicons name={sug.icon} size={15} color={themeColor('#0060A9')} />
                      <Text style={styles.suggestionChipText}>{sug.label}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : (
              messages.map((msg, idx) => {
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
                        <ChatBubbleContent content={msg.content} isUser={true} />
                        {timeStr ? <Text style={styles.userTimeText}>{timeStr}</Text> : null}
                      </View>
                    </View>
                  );
                }

                const hasDayPlanOptions =
                  Array.isArray(msg.dayPlanOptions) && msg.dayPlanOptions.length > 0;
                const proposalItinerary =
                  msg.itineraryProposal &&
                  Array.isArray((msg.itineraryProposal as any).days) &&
                  (msg.itineraryProposal as any).days.length > 0
                    ? (msg.itineraryProposal as ParsedItinerary)
                    : null;
                const prevUserMsg = idx > 0 ? messages[idx - 1] : null;
                const userPrompt = prevUserMsg?.role === 'user' ? prevUserMsg.content : '';

                const {
                  itinerary: parsedItinerary,
                  introText,
                  outroText,
                  suggestions,
                } = parseItineraryAndSuggestions(
                  msg.content,
                  msg.suggestedPlaces,
                  hasDayPlanOptions,
                  userPrompt,
                );
                const itinerary = proposalItinerary || parsedItinerary;
                const hasSnapshot =
                  msg.itinerarySnapshot !== null && msg.itinerarySnapshot !== undefined;
                const isApplied = hasSnapshot;

                const hasSuggestions = suggestions.length > 0;
                const actionStatus = getMessageActionStatus(
                  msg,
                  idx,
                  messages,
                  appliedDayPlans,
                  appliedBatchMessages,
                  appliedProposalMessages,
                );

                return (
                  <View
                    key={msg.id}
                    style={[
                      styles.aiBubbleContainer,
                      (hasSuggestions || hasDayPlanOptions || !!itinerary) && {
                        maxWidth: '100%',
                        width: '100%',
                      },
                    ]}
                  >
                    {/* 1. Lời dẫn giới thiệu (nếu có) */}
                    {introText ? (
                      <View
                        style={[
                          styles.aiBubble,
                          (hasSuggestions || hasDayPlanOptions || !!itinerary) && {
                            alignSelf: 'flex-start',
                            maxWidth: '85%',
                          },
                        ]}
                      >
                        <ChatBubbleContent content={introText} isUser={false} />
                        {!hasSuggestions &&
                        !hasDayPlanOptions &&
                        !outroText &&
                        !itinerary &&
                        timeStr ? (
                          <Text style={styles.aiTimeText}>{timeStr}</Text>
                        ) : null}
                      </View>
                    ) : null}

                    {/* 2. Dải thẻ gợi ý (tự động phân theo từng hàng ngày/bữa) */}
                    {hasSuggestions && (
                      <View style={{ width: '100%', marginVertical: 6 }}>
                        {(() => {
                          const groups = groupSuggestions(suggestions);
                          const isMultiGroup = groups.length > 1;

                          return groups.map((group, groupIdx) => (
                            <View
                              key={group.key}
                              style={[
                                styles.suggestionGroupContainer,
                                groupIdx > 0 && { marginTop: 14 },
                              ]}
                            >
                              {/* Header nhóm: hiển thị nếu có nhiều ngày hoặc có nhãn ngày rõ ràng */}
                              {(isMultiGroup ||
                                group.dayNumber ||
                                (group.label && group.label !== 'GỢI Ý ĐỀ XUẤT')) && (
                                <View style={styles.suggestionGroupHeader}>
                                  <View style={styles.suggestionGroupHeaderLeft}>
                                    <View style={styles.suggestionGroupIconBox}>
                                      <Ionicons
                                        name={group.iconName}
                                        size={13}
                                        color={themeColor('#0052B4')}
                                      />
                                    </View>
                                    <Text style={styles.suggestionGroupTitle}>{group.label}</Text>
                                  </View>
                                  <View style={styles.suggestionGroupBadge}>
                                    <Text style={styles.suggestionGroupBadgeText}>
                                      {group.items.length} lựa chọn
                                    </Text>
                                  </View>
                                </View>
                              )}

                              <ScrollView
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                contentContainerStyle={styles.suggestionScroll}
                              >
                                {group.items.map((item) => (
                                  <SuggestionCard
                                    key={item.id}
                                    item={item}
                                    isSelected={!!selectedCards[item.id]}
                                    onToggleSelect={handleToggleSelectCard}
                                    onViewDetail={(sug) => handleViewPlaceDetail(sug)}
                                    disabled={
                                      sending ||
                                      applyingBatch ||
                                      actionStatus.isBatchAppliedInThisMsg ||
                                      actionStatus.isSuperseded
                                    }
                                    compactBadge={isMultiGroup || !!group.dayNumber}
                                    isApplied={actionStatus.isBatchAppliedInThisMsg}
                                    isExpired={
                                      !actionStatus.isBatchAppliedInThisMsg &&
                                      actionStatus.isSuperseded
                                    }
                                  />
                                ))}
                              </ScrollView>
                            </View>
                          ));
                        })()}
                      </View>
                    )}

                    {/* 2b. Dải thẻ Phương án lịch trình trọn ngày (DayPlanOptions) */}
                    {hasDayPlanOptions && (
                      <View style={{ width: '100%', marginVertical: 6, gap: 10 }}>
                        {msg.dayPlanOptions!.map((planOpt, optIdx) => {
                          const isOptionApplied =
                            actionStatus.appliedDayPlanOptionId ===
                            (planOpt.optionId || planOpt.title);
                          const isOptionExpired =
                            !isOptionApplied &&
                            (actionStatus.isDayPlanAppliedInThisMsg || actionStatus.isSuperseded);

                          return (
                            <DayPlanOptionCard
                              key={planOpt.optionId || `plan-opt-${optIdx}`}
                              option={planOpt}
                              onViewDetail={(opt) =>
                                setViewingDayPlanOption({ option: opt, messageId: msg.id })
                              }
                              onApply={(opt) => handleApplyDayPlan(opt, msg.id)}
                              disabled={sending || applyingBatch || applyingDayPlan}
                              isApplied={isOptionApplied}
                              isExpired={isOptionExpired}
                            />
                          );
                        })}
                      </View>
                    )}

                    {/* 3. Lời kết / câu hỏi thêm */}
                    {outroText ? (
                      <View
                        style={[
                          styles.aiBubble,
                          (hasSuggestions || hasDayPlanOptions || !!itinerary) && {
                            alignSelf: 'flex-start',
                            maxWidth: '85%',
                            marginTop: 4,
                          },
                        ]}
                      >
                        <ChatBubbleContent content={outroText} isUser={false} />
                        {!itinerary && timeStr ? (
                          <Text style={styles.aiTimeText}>{timeStr}</Text>
                        ) : null}
                      </View>
                    ) : null}

                    {/* 4. Preview lịch trình (nếu có) */}
                    {itinerary ? (
                      <ItineraryPreviewCard
                        itinerary={itinerary}
                        isApplied={isApplied || actionStatus.isProposalAppliedInThisMsg}
                        onApply={() => handleApplyItineraryProposal(msg.id)}
                        isApplying={applyingProposalId === msg.id}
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
                        <Ionicons name="arrow-undo" size={13} color={themeColor('#DC2626')} />
                        <Text style={styles.undoBtnText}>
                          {undoing ? 'Đang khôi phục...' : 'Hoàn tác chỉnh sửa này'}
                        </Text>
                      </Pressable>
                    )}

                    {/* Nếu không có gì được parse nhưng là tin nhắn AI thuần túy (và nội dung không rỗng / không phải dấu gạch ngang) */}
                    {!introText &&
                      !hasSuggestions &&
                      !hasDayPlanOptions &&
                      !outroText &&
                      !itinerary &&
                      !!msg.content?.trim() &&
                      msg.content.trim() !== '---' &&
                      !/^[\s\-\*\_]{3,}$/.test(msg.content.trim()) && (
                        <View style={styles.aiBubble}>
                          <Text style={styles.aiBubbleText}>{msg.content}</Text>
                          {timeStr ? <Text style={styles.aiTimeText}>{timeStr}</Text> : null}
                        </View>
                      )}

                    {/* Hiển thị timestamp ở dưới nếu có suggestions/dayPlanOptions/itinerary và chưa render timestamp */}
                    {(hasSuggestions || hasDayPlanOptions || !!itinerary) && timeStr && (
                      <Text
                        style={[
                          styles.aiTimeText,
                          { alignSelf: 'flex-start', marginLeft: 4, marginTop: 2 },
                        ]}
                      >
                        {timeStr}
                      </Text>
                    )}
                  </View>
                );
              })
            )}

            {sending && (
              <View style={styles.typingContainer}>
                <ActivityIndicator size="small" color={themeColor('#0060A9')} />
                <Text style={styles.typingText}>{streamingStatus || 'AI đang xử lý...'}</Text>
              </View>
            )}
          </ScrollView>
        )}

        {/* Sticky Batch Selection Bar */}
        {Object.keys(selectedCards).length > 0 && (
          <View style={styles.batchSelectionBar}>
            <View style={styles.batchSelectionInfo}>
              <View style={styles.batchSelectionBadge}>
                <Ionicons name="checkmark-circle" size={15} color={themeColor('#0052B4')} />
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
                  <ActivityIndicator size="small" color={themeColor('#FFFFFF')} />
                ) : (
                  <>
                    <Ionicons name="sparkles" size={14} color={themeColor('#FFFFFF')} />
                    <Text style={styles.batchApplyBtnText}>Áp dụng thay đổi</Text>
                  </>
                )}
              </Pressable>
            </View>
          </View>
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

        {/* Thanh nhập liệu Pill-Shape */}
        <View style={[styles.inputSection, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <View style={styles.inputPillContainer}>
            <TextInput
              style={styles.pillTextInput}
              placeholder="Yêu cầu sửa lịch trình (vd: thêm cafe view đẹp)..."
              placeholderTextColor={themeColor(Colors.textMuted)}
              value={input}
              onChangeText={setInput}
              multiline
              editable={!sending && !initialLoading}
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

      <DayPlanDetailModal
        visible={!!viewingDayPlanOption}
        option={viewingDayPlanOption?.option || null}
        onClose={() => setViewingDayPlanOption(null)}
        onApply={(opt) => {
          if (viewingDayPlanOption) {
            handleApplyDayPlan(opt, viewingDayPlanOption.messageId);
          }
        }}
        isApplying={applyingDayPlan}
        isApplied={(() => {
          if (!viewingDayPlanOption) return false;
          const targetMsg = messages.find((m) => m.id === viewingDayPlanOption.messageId);
          if (!targetMsg) return false;
          const st = getMessageActionStatus(
            targetMsg,
            messages.indexOf(targetMsg),
            messages,
            appliedDayPlans,
            appliedBatchMessages,
            appliedProposalMessages,
          );
          return (
            st.appliedDayPlanOptionId ===
            (viewingDayPlanOption.option.optionId || viewingDayPlanOption.option.title)
          );
        })()}
        isExpired={(() => {
          if (!viewingDayPlanOption) return false;
          const targetMsg = messages.find((m) => m.id === viewingDayPlanOption.messageId);
          if (!targetMsg) return false;
          const st = getMessageActionStatus(
            targetMsg,
            messages.indexOf(targetMsg),
            messages,
            appliedDayPlans,
            appliedBatchMessages,
            appliedProposalMessages,
          );
          const isApp =
            st.appliedDayPlanOptionId ===
            (viewingDayPlanOption.option.optionId || viewingDayPlanOption.option.title);
          return !isApp && (st.isDayPlanAppliedInThisMsg || st.isSuperseded);
        })()}
        onPlacePress={(place) => {
          if (place.googlePlaceId) {
            router.push({
              pathname: '/place-detail',
              params: { googlePlaceId: place.googlePlaceId, name: place.placeName },
            });
          }
        }}
      />

      <ConfirmModal
        visible={!!confirmModal?.visible}
        title={confirmModal?.title || ''}
        message={confirmModal?.message || ''}
        confirmText={confirmModal?.confirmText}
        cancelText={confirmModal?.cancelText}
        variant={confirmModal?.variant || 'primary'}
        icon={confirmModal?.icon}
        loading={confirmModalLoading}
        onConfirm={async () => {
          if (!confirmModal) return;
          try {
            setConfirmModalLoading(true);
            await confirmModal.onConfirm();
            setConfirmModal(null);
          } finally {
            setConfirmModalLoading(false);
          }
        }}
        onCancel={() => {
          if (!confirmModalLoading) {
            setConfirmModal(null);
          }
        }}
      />
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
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
    minWidth: 0,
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
    gap: 8,
    flexWrap: 'wrap',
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
  aiBubbleContainer: {
    alignSelf: 'flex-start',
    maxWidth: '85%',
  },
  aiBubble: {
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
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    overflow: 'hidden',
    marginTop: 8,
    marginBottom: 4,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    width: '100%',
    shadowColor: '#0052B4',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  itineraryCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  itineraryHeaderIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itineraryCardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },
  itineraryCardSubtitle: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.9)',
    marginTop: 2,
    fontWeight: '500',
  },
  itineraryDaysList: {
    padding: 10,
    gap: 8,
  },
  itineraryDayBlock: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  itineraryDayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  itineraryDayBadge: {
    backgroundColor: '#0052B4',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  itineraryDayBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  itineraryDayTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  itineraryPlacesCount: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
  itineraryPlacesList: {
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 10,
  },
  itineraryPlaceItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  itineraryPlaceBullet: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itineraryPlaceNameRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  itineraryPlaceName: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1E293B',
    flex: 1,
  },
  itineraryPlaceTime: {
    fontSize: 12,
    color: '#0052B4',
    fontWeight: '700',
    backgroundColor: '#F0F9FF',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
  },
  itineraryPlaceDuration: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  itineraryPlaceNote: {
    fontSize: 11,
    color: '#64748B',
    fontStyle: 'italic',
    marginTop: 2,
  },
  viewDetailBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    backgroundColor: '#F0F9FF',
    borderTopWidth: 1,
    borderTopColor: '#E0F2FE',
    gap: 6,
  },
  viewDetailBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0052B4',
  },
  itineraryActionContainer: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#F8FAFC',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    alignItems: 'center',
  },
  itineraryApplyBtn: {
    width: '100%',
    borderRadius: 10,
    overflow: 'hidden',
  },
  itineraryApplyBtnGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    gap: 8,
  },
  itineraryApplyBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  itineraryApplyHint: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 6,
    fontWeight: '500',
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
  suggestionGroupContainer: {
    width: '100%',
  },
  suggestionGroupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    marginBottom: 8,
  },
  suggestionGroupHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  suggestionGroupIconBox: {
    width: 24,
    height: 24,
    borderRadius: 7,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  suggestionGroupTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#1E293B',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  suggestionGroupBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  suggestionGroupBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  suggestionScroll: {
    paddingVertical: 4,
    paddingHorizontal: 2,
    gap: 12,
    alignItems: 'flex-start',
  },
  suggestionCard: {
    maxWidth: '100%',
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
    gap: 8,
    flexWrap: 'wrap',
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
