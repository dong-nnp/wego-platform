import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { placesApi } from '@/features/places/api/places.api';
import { reviewsApi } from '@/features/reviews/api/reviews.api';
import { uploadApi, sanitizeMediaFileInput } from '@/features/upload/api/upload.api';
import { router } from '@/lib/navigation';
import { BorderRadius, Colors, FontSize, Spacing } from '@/lib/theme';
import { toast } from '@/components/ui/Toast';
import { SmartImage } from '@/components/SmartImage';

const SPENDING_RANGES = [
  { id: 'UNDER_50K', label: '< 50k' },
  { id: '50K_150K', label: '50k – 150k' },
  { id: '150K_500K', label: '150k – 500k' },
  { id: 'ABOVE_500K', label: '> 500k' },
];

export default function WriteReviewScreen() {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  const params = useLocalSearchParams<{
    googlePlaceId?: string;
    placeId?: string;
    name?: string;
    location?: string;
    image?: string;
  }>();

  const googlePlaceId = params.googlePlaceId || params.placeId || '';

  const [placeInfo, setPlaceInfo] = useState<{
    name: string;
    location: string;
    image: string | null;
  }>({
    name: params.name || 'Địa điểm',
    location: params.location || 'Việt Nam',
    image: params.image || null,
  });

  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [spendingRange, setSpendingRange] = useState<string | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showPhotoActionSheet, setShowPhotoActionSheet] = useState(false);

  useEffect(() => {
    if (params.name || params.location || params.image) {
      setPlaceInfo((prev) => ({
        name: params.name || prev.name,
        location: params.location || prev.location,
        image: params.image || prev.image,
      }));
    }

    if (googlePlaceId && (!params.image || !params.location)) {
      placesApi
        .getPlaceDetail(googlePlaceId)
        .then((detail) => {
          const firstPhoto = detail.photos?.[0] as any;
          const primaryUrl =
            (detail as any).primaryPhoto?.url ||
            (detail as any).coverImage ||
            firstPhoto?.photoUrl ||
            firstPhoto?.url ||
            null;
          const address = detail.formattedAddress || (detail as any).address || '';
          setPlaceInfo((prev) => ({
            name: prev.name && prev.name !== 'Địa điểm' ? prev.name : detail.name,
            location: address || prev.location,
            image: prev.image || primaryUrl,
          }));
        })
        .catch(() => {
          // Bỏ qua lỗi fetch place
        });
    }
  }, [googlePlaceId, params.name, params.location, params.image]);

  const handleSubmit = async () => {
    if (!googlePlaceId) {
      toast.error('Không tìm thấy thông tin địa điểm cần đánh giá.');
      return;
    }
    if (rating === 0) {
      toast.warning('Vui lòng chọn số sao từ 1 đến 5 để đánh giá.', 'Chưa chọn số sao');
      return;
    }

    try {
      setSubmitting(true);
      await reviewsApi.createReview(googlePlaceId, {
        rating,
        content: comment.trim(),
        spendingRange: spendingRange || undefined,
        photos,
      });
      router.replace({
        pathname: '/review-success' as any,
        params: {
          googlePlaceId,
          placeName: placeInfo.name,
        },
      });
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message || 'Không thể gửi đánh giá vào lúc này. Vui lòng thử lại.',
        'Lỗi gửi đánh giá',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const removePhoto = (idx: number) => {
    setPhotos((prev) => prev.filter((_, i) => i !== idx));
  };

  const uploadPickedAssets = async (assets: ImagePicker.ImagePickerAsset[]) => {
    const toUpload = assets.slice(0, 6 - photos.length);
    if (toUpload.length === 0) return;

    setUploadingPhotos(true);
    const uploadedUrls: string[] = [];
    let failCount = 0;

    try {
      for (const asset of toUpload) {
        try {
          const fileInput = sanitizeMediaFileInput(
            asset.uri,
            asset.fileName || undefined,
            asset.mimeType || undefined,
          );
          const res = await uploadApi.uploadImage(fileInput, 'REVIEW');
          if (res?.url) {
            uploadedUrls.push(res.url);
          } else {
            failCount++;
          }
        } catch {
          failCount++;
        }
      }

      if (uploadedUrls.length > 0) {
        setPhotos((prev) => [...prev, ...uploadedUrls].slice(0, 6));
        if (failCount > 0) {
          toast.warning(
            `Đã tải lên ${uploadedUrls.length} ảnh (${failCount} ảnh bị lỗi).`,
            'Tải ảnh',
          );
        } else {
          toast.success(`Đã thêm ${uploadedUrls.length} ảnh vào đánh giá.`);
        }
      } else if (failCount > 0) {
        toast.error('Không thể tải các ảnh đã chọn lên máy chủ. Vui lòng thử lại.', 'Lỗi tải ảnh');
      }
    } finally {
      setUploadingPhotos(false);
    }
  };

  const handlePickImage = async (source: 'camera' | 'library') => {
    const remainingCount = 6 - photos.length;
    if (remainingCount <= 0) {
      toast.warning('Bạn chỉ có thể thêm tối đa 6 hình ảnh.', 'Đã đạt giới hạn');
      return;
    }

    try {
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          toast.warning('Vui lòng cấp quyền truy cập máy ảnh để chụp ảnh.', 'Chưa cấp quyền');
          return;
        }

        const res = await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          quality: 0.8,
        });

        if (res.canceled || !res.assets?.length) return;
        await uploadPickedAssets(res.assets);
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          toast.warning('Vui lòng cấp quyền truy cập thư viện ảnh để chọn ảnh.', 'Chưa cấp quyền');
          return;
        }

        const res = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          allowsMultipleSelection: true,
          selectionLimit: remainingCount,
          quality: 0.8,
        });

        if (res.canceled || !res.assets?.length) return;
        await uploadPickedAssets(res.assets);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Không thể chọn ảnh từ thiết bị', 'Lỗi chọn ảnh');
    }
  };

  const addPhoto = () => {
    if (uploadingPhotos || photos.length >= 6) return;

    if (Platform.OS === 'web') {
      handlePickImage('library');
      return;
    }

    setShowPhotoActionSheet(true);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable
          style={styles.backBtn}
          onPress={() => {
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace('/(main)/home' as any);
            }
          }}
        >
          <Ionicons name="arrow-back" size={20} color={themeColor('#1E293B')} />
        </Pressable>
        <Text style={styles.headerTitle}>Viết đánh giá</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {/* Restaurant/Place Info Card */}
        <View style={styles.restaurantCard}>
          <SmartImage
            source={placeInfo.image ? { uri: placeInfo.image } : null}
            destination={placeInfo.location}
            categoryInfo={{ name: placeInfo.name }}
            style={styles.restaurantThumb}
          />
          <View style={styles.restaurantInfo}>
            <Text style={styles.restaurantName} numberOfLines={1}>
              {placeInfo.name}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2 }}>
              <Ionicons name="location-outline" size={13} color={themeColor(Colors.textMuted)} />
              <Text style={styles.restaurantLocation} numberOfLines={1}>
                {placeInfo.location}
              </Text>
            </View>
          </View>
        </View>

        {/* Stars Selector Section */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionLabel}>Đánh giá của bạn về nơi này?</Text>
          <View style={styles.starsContainer}>
            {[1, 2, 3, 4, 5].map((star) => (
              <Pressable
                key={star}
                onPress={() => setRating(star)}
                style={{ padding: 4 }}
                disabled={submitting}
              >
                <Ionicons
                  name={star <= rating ? 'star' : 'star-outline'}
                  size={36}
                  color={themeColor(star <= rating ? '#F59E0B' : '#CBD5E1')}
                />
              </Pressable>
            ))}
          </View>
        </View>

        {/* Comment Input Card */}
        <View style={styles.inputSection}>
          <Text style={styles.inputLabel}>Cảm nhận của bạn</Text>
          <TextInput
            style={styles.commentInput}
            value={comment}
            onChangeText={setComment}
            placeholder="Chia sẻ trải nghiệm thực tế, món ăn hoặc không gian tại đây..."
            placeholderTextColor={themeColor(Colors.textMuted)}
            multiline
            numberOfLines={6}
            textAlignVertical="top"
            editable={!submitting}
          />
        </View>

        {/* Spending Range Section (Optional) */}
        <View style={styles.spendingSection}>
          <View style={styles.spendingHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="wallet-outline" size={16} color={themeColor('#0060A9')} />
              <Text style={styles.inputLabel}>Chi tiêu trung bình / người</Text>
            </View>
            <Text style={styles.spendingOptional}>Tùy chọn</Text>
          </View>
          <View style={styles.spendingGrid}>
            <View style={styles.spendingRow}>
              {SPENDING_RANGES.slice(0, 2).map((item) => {
                const active = spendingRange === item.id;
                return (
                  <Pressable
                    key={item.id}
                    style={[styles.spendingChip, active && styles.spendingChipActive]}
                    onPress={() => setSpendingRange((prev) => (prev === item.id ? null : item.id))}
                    disabled={submitting}
                  >
                    <Text
                      style={[styles.spendingChipText, active && styles.spendingChipTextActive]}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.spendingRow}>
              {SPENDING_RANGES.slice(2, 4).map((item) => {
                const active = spendingRange === item.id;
                return (
                  <Pressable
                    key={item.id}
                    style={[styles.spendingChip, active && styles.spendingChipActive]}
                    onPress={() => setSpendingRange((prev) => (prev === item.id ? null : item.id))}
                    disabled={submitting}
                  >
                    <Text
                      style={[styles.spendingChipText, active && styles.spendingChipTextActive]}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>

        {/* Photos Section */}
        <View style={styles.photosSection}>
          <View style={styles.photosHeader}>
            <Text style={styles.inputLabel}>Hình ảnh trải nghiệm</Text>
            <Text style={styles.photosSub}>Tối đa 6 ảnh</Text>
          </View>

          <View style={styles.photosGrid}>
            <Pressable
              style={styles.addPhotoCard}
              onPress={addPhoto}
              disabled={submitting || uploadingPhotos || photos.length >= 6}
            >
              {uploadingPhotos ? (
                <View style={{ alignItems: 'center', justifyContent: 'center' }}>
                  <ActivityIndicator size="small" color={themeColor('#0060A9')} />
                  <Text style={[styles.addPhotoText, { fontSize: 9, marginTop: 4 }]}>
                    Đang tải...
                  </Text>
                </View>
              ) : (
                <>
                  <Ionicons name="camera-outline" size={24} color={themeColor('#94A3B8')} />
                  <Text style={styles.addPhotoText}>Thêm</Text>
                </>
              )}
            </Pressable>

            {photos.map((photo, idx) => (
              <View key={idx} style={styles.photoContainer}>
                <Image source={{ uri: photo }} style={styles.photoThumb} />
                <Pressable
                  style={styles.deletePhotoBtn}
                  onPress={() => removePhoto(idx)}
                  disabled={submitting || uploadingPhotos}
                >
                  <Ionicons name="close" size={12} color={themeColor('#FFFFFF')} />
                </Pressable>
              </View>
            ))}
          </View>
        </View>

        {/* Submit Button */}
        <View style={styles.footer}>
          <Pressable
            style={[
              styles.submitBtn,
              (rating === 0 || submitting || uploadingPhotos) && styles.submitBtnDisabled,
            ]}
            disabled={rating === 0 || submitting || uploadingPhotos}
            onPress={handleSubmit}
          >
            {submitting ? (
              <ActivityIndicator size="small" color={themeColor('#FFFFFF')} />
            ) : (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                }}
              >
                <Ionicons name="send" size={16} color={themeColor('#FFFFFF')} />
                <Text style={styles.submitBtnText}>Gửi đánh giá</Text>
              </View>
            )}
          </Pressable>
        </View>
      </ScrollView>

      {/* ActionSheet Modal chọn ảnh */}
      <Modal
        visible={showPhotoActionSheet}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setShowPhotoActionSheet(false)}
      >
        <Pressable style={styles.actionSheetBackdrop} onPress={() => setShowPhotoActionSheet(false)}>
          <View style={styles.actionSheetContainer}>
            <Text style={styles.actionSheetTitle}>Thêm ảnh trải nghiệm</Text>
            <Text style={styles.actionSheetSubtitle}>Chọn phương thức bạn muốn thêm ảnh:</Text>

            <Pressable
              style={styles.actionSheetOption}
              onPress={() => {
                setShowPhotoActionSheet(false);
                handlePickImage('camera');
              }}
            >
              <Ionicons name="camera-outline" size={20} color={themeColor('#0060A9')} />
              <Text style={styles.actionSheetOptionText}>Chụp ảnh mới</Text>
            </Pressable>

            <Pressable
              style={styles.actionSheetOption}
              onPress={() => {
                setShowPhotoActionSheet(false);
                handlePickImage('library');
              }}
            >
              <Ionicons name="images-outline" size={20} color={themeColor('#0060A9')} />
              <Text style={styles.actionSheetOptionText}>Chọn từ thư viện ảnh</Text>
            </Pressable>

            <Pressable
              style={styles.actionSheetCancelBtn}
              onPress={() => setShowPhotoActionSheet(false)}
            >
              <Text style={styles.actionSheetCancelText}>Hủy</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  backBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: FontSize.md,
    fontWeight: '800',
    color: '#0F172A',
  },
  scrollContent: {
    padding: Spacing.md,
    gap: Spacing.md,
    paddingBottom: 40,
  },
  restaurantCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.md,
    padding: Spacing.sm,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  restaurantThumb: {
    width: 56,
    height: 56,
    borderRadius: BorderRadius.sm,
    backgroundColor: '#F1F5F9',
  },
  restaurantInfo: {
    flex: 1,
  },
  restaurantName: {
    fontSize: FontSize.sm + 1,
    fontWeight: '700',
    color: '#0F172A',
  },
  restaurantLocation: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
  },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    gap: 12,
  },
  sectionLabel: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: '#0F172A',
  },
  starsContainer: {
    flexDirection: 'row',
    gap: 8,
  },
  inputSection: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  inputLabel: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: '#0F172A',
  },
  commentInput: {
    minHeight: 120,
    backgroundColor: '#F8FAFC',
    borderRadius: BorderRadius.sm,
    padding: Spacing.sm,
    fontSize: FontSize.sm,
    color: '#0F172A',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  photosSection: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  photosHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  photosSub: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
  },
  photosGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  addPhotoCard: {
    width: 64,
    height: 64,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
  },
  addPhotoText: {
    fontSize: 10,
    color: '#94A3B8',
    marginTop: 2,
  },
  photoContainer: {
    width: 64,
    height: 64,
    position: 'relative',
  },
  photoThumb: {
    width: '100%',
    height: '100%',
    borderRadius: BorderRadius.sm,
  },
  deletePhotoBtn: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: {
    marginTop: Spacing.sm,
  },
  submitBtn: {
    backgroundColor: '#0060A9',
    borderRadius: BorderRadius.md,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnDisabled: {
    backgroundColor: '#94A3B8',
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: FontSize.sm + 1,
  },
  spendingSection: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  spendingHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  spendingOptional: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
  },
  spendingGrid: {
    gap: 8,
  },
  spendingRow: {
    flexDirection: 'row',
    gap: 8,
  },
  spendingChip: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spendingChipActive: {
    backgroundColor: '#E0F2FE',
    borderColor: '#0284C7',
    borderWidth: 1.5,
  },
  spendingChipText: {
    fontSize: FontSize.xs + 1,
    fontWeight: '600',
    color: '#475569',
  },
  spendingChipTextActive: {
    color: '#0284C7',
    fontWeight: '700',
  },
  actionSheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  actionSheetContainer: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
    paddingBottom: 32,
    gap: 10,
  },
  actionSheetTitle: {
    fontSize: FontSize.md,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  actionSheetSubtitle: {
    fontSize: FontSize.xs,
    color: '#64748B',
    textAlign: 'center',
    marginBottom: 8,
  },
  actionSheetOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#F8FAFC',
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  actionSheetOptionText: {
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: '#0F172A',
  },
  actionSheetCancelBtn: {
    alignItems: 'center',
    paddingVertical: 12,
    marginTop: 4,
    backgroundColor: '#F1F5F9',
    borderRadius: BorderRadius.md,
  },
  actionSheetCancelText: {
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: '#64748B',
  },
});
