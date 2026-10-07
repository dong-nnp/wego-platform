import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { reviewsApi } from '@/features/reviews/api/reviews.api';
import { router } from '@/lib/navigation';
import { BorderRadius, Colors, FontSize, Spacing } from '@/lib/theme';
import { toast } from '@/components/ui/Toast';

const DEFAULT_THUMB =
  'https://images.unsplash.com/photo-1544025162-d76694265947?w=120&auto=format&fit=crop';

const SPENDING_RANGES = [
  { id: 'UNDER_50K', label: '< 50k' },
  { id: '50K_150K', label: '50k – 150k' },
  { id: '150K_500K', label: '150k – 500k' },
  { id: 'ABOVE_500K', label: '> 500k' },
];

export default function WriteReviewScreen() {
  const params = useLocalSearchParams<{
    googlePlaceId?: string;
    placeId?: string;
    name?: string;
    location?: string;
    image?: string;
  }>();

  const googlePlaceId = params.googlePlaceId || params.placeId || '';
  const restaurantName = params.name || 'Địa điểm du lịch';
  const restaurantLocation = params.location || 'Việt Nam';
  const restaurantImage = params.image || DEFAULT_THUMB;

  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [spendingRange, setSpendingRange] = useState<string | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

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
      router.replace('/review-success' as any);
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

  const addPhoto = () => {
    if (typeof Alert.prompt === 'function') {
      Alert.prompt('Thêm link ảnh', 'Nhập URL hình ảnh trải nghiệm của bạn:', [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Thêm',
          onPress: (url?: string) => {
            if (url && url.startsWith('http') && photos.length < 6) {
              setPhotos((prev) => [...prev, url.trim()]);
            }
          },
        },
      ]);
    } else {
      toast.info('Tính năng chọn ảnh từ thư viện sẽ được hỗ trợ trên thiết bị thật.', 'Thêm ảnh');
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={20} color="#1E293B" />
        </Pressable>
        <Text style={styles.headerTitle}>Viết đánh giá</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {/* Restaurant/Place Info Card */}
        <View style={styles.restaurantCard}>
          <Image source={{ uri: restaurantImage }} style={styles.restaurantThumb} />
          <View style={styles.restaurantInfo}>
            <Text style={styles.restaurantName} numberOfLines={1}>
              {restaurantName}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2 }}>
              <Ionicons name="location-outline" size={13} color={Colors.textMuted} />
              <Text style={styles.restaurantLocation} numberOfLines={1}>
                {restaurantLocation}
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
                  color={star <= rating ? '#F59E0B' : '#CBD5E1'}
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
            placeholderTextColor={Colors.blue200}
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
              <Ionicons name="wallet-outline" size={16} color="#0060A9" />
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
              disabled={submitting || photos.length >= 6}
            >
              <Ionicons name="camera-outline" size={24} color="#94A3B8" />
              <Text style={styles.addPhotoText}>Thêm</Text>
            </Pressable>

            {photos.map((photo, idx) => (
              <View key={idx} style={styles.photoContainer}>
                <Image source={{ uri: photo }} style={styles.photoThumb} />
                <Pressable
                  style={styles.deletePhotoBtn}
                  onPress={() => removePhoto(idx)}
                  disabled={submitting}
                >
                  <Ionicons name="close" size={12} color="#FFFFFF" />
                </Pressable>
              </View>
            ))}
          </View>
        </View>

        {/* Submit Button */}
        <View style={styles.footer}>
          <Pressable
            style={[styles.submitBtn, (rating === 0 || submitting) && styles.submitBtnDisabled]}
            disabled={rating === 0 || submitting}
            onPress={handleSubmit}
          >
            {submitting ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                }}
              >
                <Ionicons name="send" size={16} color="#FFFFFF" />
                <Text style={styles.submitBtnText}>Gửi đánh giá</Text>
              </View>
            )}
          </Pressable>
        </View>
      </ScrollView>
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
});
