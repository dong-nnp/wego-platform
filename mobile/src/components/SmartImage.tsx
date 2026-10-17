import { useAppStyles } from '@/lib/theme-provider';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Image,
  type ImageProps,
  type ImageSourcePropType,
  type ImageStyle,
  type StyleProp,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  getPlaceFallbackAsset,
  getTripCoverFallbackAsset,
  type PlaceCategoryInput,
  sanitizePhotoUrl,
} from '@/lib/smart-image';

export interface SmartImageProps extends Omit<ImageProps, 'source'> {
  source?: ImageSourcePropType | { uri?: string | null } | null;
  /** Danh sách các URL ảnh thật để thử lần lượt nếu URL ưu tiên bị lỗi tải */
  candidateUris?: (string | null | undefined)[];
  categoryInfo?: PlaceCategoryInput | null;
  destination?: string | null;
  isTripCover?: boolean;
  showIllustrationBadge?: boolean;
  badgePosition?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  badgeSize?: 'small' | 'medium' | 'auto';
  containerStyle?: StyleProp<ImageStyle>;
}

export const SmartImage: React.FC<SmartImageProps> = ({
  source,
  candidateUris,
  categoryInfo,
  destination,
  isTripCover = false,
  showIllustrationBadge = true,
  badgePosition = 'bottom-right',
  badgeSize = 'auto',
  style,
  containerStyle,
  resizeMode = 'cover',
  ...restProps
}) => {
  const styles = useAppStyles(baseStyles);

  // 1. Thu thập danh sách các URL ảnh thật hợp lệ
  const validCandidates = useMemo(() => {
    const list: string[] = [];

    // Nguồn chính
    if (source && typeof source === 'object' && 'uri' in source) {
      const clean = sanitizePhotoUrl((source as { uri?: string | null }).uri);
      if (clean) list.push(clean);
    }

    // Các nguồn ứng viên tiếp theo
    if (Array.isArray(candidateUris)) {
      for (const uri of candidateUris) {
        const clean = sanitizePhotoUrl(uri);
        if (clean && !list.includes(clean)) {
          list.push(clean);
        }
      }
    }

    return list;
  }, [source, candidateUris]);

  // Index nguồn ảnh thật đang thử
  const [currentCandidateIdx, setCurrentCandidateIdx] = useState<number>(0);
  // Trạng thái đã cạn kiệt tất cả ảnh thật -> chuyển sang fallback asset
  const [allRealImagesFailed, setAllRealImagesFailed] = useState<boolean>(false);

  // Khi danh sách URL thay đổi, reset lại từ đầu
  useEffect(() => {
    setCurrentCandidateIdx(0);
    setAllRealImagesFailed(validCandidates.length === 0);
  }, [validCandidates]);

  // Asset fallback nội bộ được xác định ổn định
  const fallbackAsset = useMemo(() => {
    if (isTripCover) {
      return getTripCoverFallbackAsset(destination);
    }
    return getPlaceFallbackAsset(categoryInfo);
  }, [isTripCover, destination, categoryInfo]);

  // Xử lý khi ảnh thật hiện tại bị lỗi tải (404, timeout, network error...)
  const handleImageError = () => {
    if (currentCandidateIdx + 1 < validCandidates.length) {
      // Còn ảnh thật dự phòng tiếp theo -> thử tiếp
      setCurrentCandidateIdx((prev) => prev + 1);
    } else {
      // Đã thử hết tất cả ảnh thật -> fallback sang asset local
      setAllRealImagesFailed(true);
    }
  };

  const isUsingFallback = allRealImagesFailed || validCandidates.length === 0;

  // Tự động phát hiện kích thước badge dựa vào style
  const isSmallBadge = useMemo(() => {
    if (badgeSize === 'small') return true;
    if (badgeSize === 'medium') return false;

    const flattened = StyleSheet.flatten([style, containerStyle]);
    const width = typeof flattened?.width === 'number' ? flattened.width : undefined;
    const height = typeof flattened?.height === 'number' ? flattened.height : undefined;

    if ((width && width <= 90) || (height && height <= 90)) {
      return true;
    }
    return false;
  }, [badgeSize, style, containerStyle]);

  // Quyết định source cuối cùng cho component Image
  const activeSource: ImageSourcePropType = useMemo(() => {
    if (!isUsingFallback && validCandidates[currentCandidateIdx]) {
      return { uri: validCandidates[currentCandidateIdx] };
    }
    // Nếu source truyền vào là require(...) tĩnh không phải { uri }
    if (source && typeof source !== 'object') {
      return source;
    }
    return fallbackAsset;
  }, [isUsingFallback, validCandidates, currentCandidateIdx, source, fallbackAsset]);

  const badgePositionStyle =
    badgePosition === 'top-left'
      ? styles.badgeTopLeft
      : badgePosition === 'top-right'
        ? styles.badgeTopRight
        : badgePosition === 'bottom-left'
          ? styles.badgeBottomLeft
          : styles.badgeBottomRight;

  return (
    <View style={[styles.wrapper, containerStyle, style]}>
      <Image
        {...restProps}
        source={activeSource}
        style={[StyleSheet.absoluteFill, style]}
        resizeMode={resizeMode}
        onError={handleImageError}
      />

      {/* Nhãn minh họa chỉ hiện khi đang dùng fallback asset */}
      {isUsingFallback && showIllustrationBadge && (
        <View
          style={[
            styles.badge,
            isSmallBadge ? styles.badgeSmall : styles.badgeMedium,
            badgePositionStyle,
          ]}
        >
          <Text
            style={[
              styles.badgeText,
              isSmallBadge ? styles.badgeTextSmall : styles.badgeTextMedium,
            ]}
            numberOfLines={1}
          >
            {isSmallBadge ? 'Minh họa' : 'Ảnh minh họa'}
          </Text>
        </View>
      )}
    </View>
  );
};

export default SmartImage;

const baseStyles = StyleSheet.create({
  wrapper: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: '#E2E8F0',
  },
  badge: {
    position: 'absolute',
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    zIndex: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeSmall: {
    paddingHorizontal: 4,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  badgeMedium: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeTopLeft: {
    top: 4,
    left: 4,
  },
  badgeTopRight: {
    top: 4,
    right: 4,
  },
  badgeBottomLeft: {
    bottom: 4,
    left: 4,
  },
  badgeBottomRight: {
    bottom: 4,
    right: 4,
  },
  badgeText: {
    color: '#FFFFFF',
    fontWeight: '600',
    includeFontPadding: false,
  },
  badgeTextSmall: {
    fontSize: 8.5,
    letterSpacing: 0.1,
  },
  badgeTextMedium: {
    fontSize: 10.5,
    letterSpacing: 0.2,
  },
});
