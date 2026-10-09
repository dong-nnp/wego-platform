import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import React, { useRef } from 'react';
import {
  View,
  Text,
  Image,
  Pressable,
  ActivityIndicator,
  StyleSheet,
  ScrollView,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { uploadApi, sanitizeMediaFileInput } from '@/features/upload/api/upload.api';
import { toast } from '@/components/ui/Toast';
import { getFriendlyErrorMessage } from '@/lib/api-client';

export interface LocalMediaItem {
  id: string; // unique local ID
  localUri: string;
  type: 'IMAGE' | 'VIDEO';
  remoteUrl?: string;
  publicId?: string;
  thumbnailUrl?: string;
  isUploading: boolean;
  error?: string | null;
  fileName?: string;
  mimeType?: string;
}

interface PostMediaUploaderProps {
  mediaItems: LocalMediaItem[];
  onChangeMedia: (items: LocalMediaItem[]) => void;
  maxTotal?: number;
  maxVideos?: number;
}

export const PostMediaUploader: React.FC<PostMediaUploaderProps> = ({
  mediaItems,
  onChangeMedia,
  maxTotal = 10,
  maxVideos = 2,
}) => {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  const mediaItemsRef = useRef(mediaItems);
  mediaItemsRef.current = mediaItems;

  const currentVideoCount = mediaItems.filter((m) => m.type === 'VIDEO').length;

  const uploadSingleItem = async (targetItem: LocalMediaItem) => {
    try {
      const fileInput = sanitizeMediaFileInput(
        targetItem.localUri,
        targetItem.fileName,
        targetItem.mimeType,
        targetItem.type === 'VIDEO',
      );

      const res = await uploadApi.uploadMedia(fileInput, 'POST_MEDIA');

      // Cập nhật trạng thái thành công dựa trên mảng mới nhất
      onChangeMedia(
        mediaItemsRef.current.map((m) =>
          m.id === targetItem.id
            ? {
                ...m,
                isUploading: false,
                remoteUrl: res.url,
                publicId: res.publicId,
                thumbnailUrl: res.thumbnailUrl || res.url,
                error: null,
              }
            : m,
        ),
      );
    } catch (err: any) {
      const msg = getFriendlyErrorMessage(err) || err?.message || 'Lỗi khi tải file lên máy chủ';
      toast.error(msg, 'Tải media thất bại');

      // Cập nhật trạng thái lỗi để cho phép thử lại
      onChangeMedia(
        mediaItemsRef.current.map((m) =>
          m.id === targetItem.id
            ? {
                ...m,
                isUploading: false,
                error: msg,
              }
            : m,
        ),
      );
    }
  };

  const handlePickMedia = async () => {
    if (mediaItems.length >= maxTotal) {
      Alert.alert(
        'Giới hạn media',
        `Bạn chỉ có thể đính kèm tối đa ${maxTotal} hình ảnh/video cho mỗi bài viết.`,
      );
      return;
    }

    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          'Cần quyền truy cập',
          'Vui lòng cấp quyền truy cập thư viện ảnh/video để đăng media.',
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        allowsMultipleSelection: true,
        selectionLimit: maxTotal - mediaItems.length,
        quality: 0.8,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return;
      }

      // Kiểm tra số lượng video
      let addedVideos = 0;
      const newItems: LocalMediaItem[] = [];

      for (const asset of result.assets) {
        const isVideo = asset.type === 'video';
        if (isVideo) {
          if (currentVideoCount + addedVideos >= maxVideos) {
            Alert.alert(
              'Giới hạn video',
              `Mỗi bài viết chỉ được đính kèm tối đa ${maxVideos} video.`,
            );
            continue;
          }
          addedVideos++;
        }

        const localId = `local_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
        newItems.push({
          id: localId,
          localUri: asset.uri,
          type: isVideo ? 'VIDEO' : 'IMAGE',
          fileName: asset.fileName ?? undefined,
          mimeType: asset.mimeType ?? undefined,
          isUploading: true,
          error: null,
        });
      }

      if (newItems.length === 0) return;

      const updatedList = [...mediaItemsRef.current, ...newItems];
      mediaItemsRef.current = updatedList;
      onChangeMedia(updatedList);

      // Bắt đầu upload ngầm từng file
      for (const item of newItems) {
        uploadSingleItem(item);
      }
    } catch (err: any) {
      Alert.alert('Lỗi chọn media', err?.message || 'Không thể chọn ảnh/video từ thư viện.');
    }
  };

  const handleRetry = (item: LocalMediaItem) => {
    const listWithUploading = mediaItemsRef.current.map((m) =>
      m.id === item.id ? { ...m, isUploading: true, error: null } : m,
    );
    mediaItemsRef.current = listWithUploading;
    onChangeMedia(listWithUploading);
    uploadSingleItem(item);
  };

  const handleShowError = (item: LocalMediaItem) => {
    Alert.alert('Lỗi tải media', item.error || 'Đã có lỗi xảy ra khi tải tập tin này lên.', [
      { text: 'Đóng', style: 'cancel' },
      { text: 'Thử lại ngay', onPress: () => handleRetry(item) },
    ]);
  };

  const handleRemove = (itemId: string) => {
    onChangeMedia(mediaItemsRef.current.filter((m) => m.id !== itemId));
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Ionicons name="images-outline" size={16} color={themeColor('#1E293B')} />
          <Text style={styles.label}>Hình ảnh & Video</Text>
        </View>
        <Text style={styles.counterText}>
          {mediaItems.length}/{maxTotal} media ({currentVideoCount}/{maxVideos} video)
        </Text>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.scrollRow}>
        {/* Nút thêm media */}
        {mediaItems.length < maxTotal && (
          <Pressable
            style={styles.addBtn}
            onPress={handlePickMedia}
            accessibilityLabel="Thêm ảnh hoặc video"
            accessibilityRole="button"
          >
            <Ionicons name="camera-outline" size={24} color={themeColor('#0060A9')} />
            <Text style={styles.addBtnText}>Thêm media</Text>
          </Pressable>
        )}

        {/* Danh sách media đã chọn */}
        {mediaItems.map((item, index) => {
          return (
            <View key={item.id} style={styles.mediaCard}>
              <Image source={{ uri: item.localUri }} style={styles.thumbImage} resizeMode="cover" />

              {/* Badge Video */}
              {item.type === 'VIDEO' && (
                <View style={styles.videoBadge}>
                  <Ionicons name="videocam" size={12} color={themeColor('#FFFFFF')} />
                  <Text style={styles.videoBadgeText}>Video</Text>
                </View>
              )}

              {/* Thứ tự */}
              <View style={styles.orderBadge}>
                <Text style={styles.orderBadgeText}>{index + 1}</Text>
              </View>

              {/* Overlay trạng thái: Uploading / Error */}
              {item.isUploading && (
                <View style={styles.overlayUploading}>
                  <ActivityIndicator size="small" color={themeColor('#FFFFFF')} />
                  <Text style={styles.overlayText}>Đang tải...</Text>
                </View>
              )}

              {item.error && !item.isUploading && (
                <Pressable
                  style={styles.overlayError}
                  onPress={() => handleShowError(item)}
                  accessibilityLabel="Xem lỗi và thử lại"
                >
                  <Ionicons name="refresh-circle" size={28} color={themeColor('#EF4444')} />
                  <Text style={styles.errorText}>Thử lại</Text>
                </Pressable>
              )}

              {/* Nút xóa */}
              <Pressable
                style={styles.removeBtn}
                onPress={() => handleRemove(item.id)}
                hitSlop={6}
                accessibilityLabel="Xóa media này"
              >
                <Ionicons name="close" size={14} color={themeColor('#FFFFFF')} />
              </Pressable>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
};

const baseStyles = StyleSheet.create({
  container: {
    marginVertical: 8,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1E293B',
  },
  counterText: {
    fontSize: 12,
    color: '#64748B',
  },
  scrollRow: {
    flexDirection: 'row',
  },
  addBtn: {
    width: 86,
    height: 86,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#0060A9',
    borderStyle: 'dashed',
    backgroundColor: '#F0F9FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
    gap: 4,
  },
  addBtnText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#0060A9',
  },
  mediaCard: {
    width: 86,
    height: 86,
    borderRadius: 12,
    overflow: 'hidden',
    marginRight: 10,
    position: 'relative',
    backgroundColor: '#0F172A',
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  videoBadge: {
    position: 'absolute',
    bottom: 4,
    left: 4,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  videoBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '600',
  },
  orderBadge: {
    position: 'absolute',
    top: 4,
    left: 4,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  orderBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  removeBtn: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  overlayUploading: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 4,
  },
  overlayText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '500',
  },
  overlayError: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 2,
  },
  errorText: {
    color: '#EF4444',
    fontSize: 10,
    fontWeight: '600',
  },
});
