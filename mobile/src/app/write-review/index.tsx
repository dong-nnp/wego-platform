import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from '@/lib/navigation';
import { BorderRadius, Colors, FontSize, Shadow, Spacing } from '@/lib/theme';
import { MOCK_RESTAURANT_INFO, MOCK_SELECTED_PHOTOS } from './data';

export default function WriteReviewScreen() {
  const params = useLocalSearchParams();
  const restaurantName = (params.name as string) || MOCK_RESTAURANT_INFO.name;
  const restaurantLocation = (params.location as string) || MOCK_RESTAURANT_INFO.location;

  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [photos, setPhotos] = useState<string[]>(MOCK_SELECTED_PHOTOS);

  const handleSubmit = () => {
    // Navigate to success screen
    router.replace('/review-success');
  };

  const removePhoto = (idx: number) => {
    setPhotos((prev) => prev.filter((_, i) => i !== idx));
  };

  const addPhoto = () => {
    // Mock adding photo
    const mockUrls = [
      'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=200&auto=format&fit=crop',
      'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=200&auto=format&fit=crop',
    ];
    const randomUrl = mockUrls[Math.floor(Math.random() * mockUrls.length)];
    if (photos.length < 6) {
      setPhotos((prev) => [...prev, randomUrl]);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={20} color="#1E293B" />
        </Pressable>
        <Text style={styles.headerTitle}>Viết đánh giá</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {/* Restaurant Info Card */}
        <View style={styles.restaurantCard}>
          <Image source={{ uri: MOCK_RESTAURANT_INFO.image }} style={styles.restaurantThumb} />
          <View style={styles.restaurantInfo}>
            <Text style={styles.restaurantName}>{restaurantName}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2 }}>
              <Ionicons name="location-outline" size={13} color={Colors.textMuted} />
              <Text style={styles.restaurantLocation}>{restaurantLocation}</Text>
            </View>
          </View>
        </View>

        {/* Stars Selector Section */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionLabel}>Đánh giá của bạn về nơi này?</Text>
          <View style={styles.starsContainer}>
            {[1, 2, 3, 4, 5].map((star) => (
              <Pressable key={star} onPress={() => setRating(star)} style={{ padding: 4 }}>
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
            placeholder="Chia sẻ trải nghiệm của bạn..."
            placeholderTextColor={Colors.blue200}
            multiline
            numberOfLines={6}
            textAlignVertical="top"
          />
        </View>

        {/* Photos / Videos Section */}
        <View style={styles.photosSection}>
          <View style={styles.photosHeader}>
            <Text style={styles.inputLabel}>Ảnh/Video</Text>
            <Text style={styles.photosSub}>Tối đa 6 ảnh</Text>
          </View>

          <View style={styles.photosGrid}>
            <Pressable style={styles.addPhotoCard} onPress={addPhoto}>
              <Ionicons name="camera-outline" size={24} color="#94A3B8" />
              <Text style={styles.addPhotoText}>Thêm</Text>
            </Pressable>

            {photos.map((photo, idx) => (
              <View key={idx} style={styles.photoContainer}>
                <Image source={{ uri: photo }} style={styles.photoThumb} />
                <Pressable style={styles.deletePhotoBtn} onPress={() => removePhoto(idx)}>
                  <Ionicons name="close" size={12} color="#FFFFFF" />
                </Pressable>
              </View>
            ))}
          </View>
        </View>

        {/* Submit Button */}
        <View style={styles.footer}>
          <Pressable
            style={[styles.submitBtn, rating === 0 && styles.submitBtnDisabled]}
            disabled={rating === 0}
            onPress={handleSubmit}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              <Ionicons name="send" size={16} color="#FFFFFF" />
              <Text style={styles.submitBtnText}>Gửi đánh giá</Text>
            </View>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: Colors.separator,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.inputBg,
  },
  backIcon: { fontSize: 18, color: Colors.textPrimary, fontWeight: 'bold' },
  headerTitle: { fontSize: FontSize.md, fontWeight: '700', color: Colors.blue700 },
  scrollContent: {
    padding: Spacing.lg,
    gap: Spacing.lg,
  },
  restaurantCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    padding: Spacing.sm,
    gap: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.separator,
    ...Shadow.card,
  },
  restaurantThumb: {
    width: 64,
    height: 64,
    borderRadius: BorderRadius.md,
  },
  restaurantInfo: {
    flex: 1,
    gap: 4,
  },
  restaurantName: {
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  restaurantLocation: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
  },
  sectionCard: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    alignItems: 'center',
    gap: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.separator,
    ...Shadow.card,
  },
  sectionLabel: {
    fontSize: FontSize.base - 1,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  starsContainer: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  starEmoji: {
    fontSize: 36,
    color: Colors.blue200,
  },
  starEmojiActive: {
    color: '#FBBF24',
  },
  inputSection: {
    gap: Spacing.sm,
  },
  inputLabel: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  commentInput: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    borderWidth: 1.5,
    borderColor: Colors.inputBorder,
    padding: Spacing.md,
    fontSize: FontSize.base,
    color: Colors.textPrimary,
    minHeight: 120,
    ...Shadow.card,
  },
  photosSection: {
    gap: Spacing.sm,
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
    gap: Spacing.md,
  },
  addPhotoCard: {
    width: 80,
    height: 80,
    borderRadius: BorderRadius.md,
    borderStyle: 'dashed',
    borderWidth: 1.5,
    borderColor: Colors.blue300,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  addPhotoIcon: {
    fontSize: 20,
  },
  addPhotoText: {
    fontSize: FontSize.xs - 2,
    color: Colors.blue600,
    fontWeight: '700',
  },
  photoContainer: {
    width: 80,
    height: 80,
    position: 'relative',
  },
  photoThumb: {
    width: 80,
    height: 80,
    borderRadius: BorderRadius.md,
  },
  deletePhotoBtn: {
    position: 'absolute',
    top: -4,
    right: -4,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deletePhotoText: {
    color: Colors.white,
    fontSize: 9,
    fontWeight: 'bold',
  },
  footer: {
    marginTop: Spacing.md,
  },
  submitBtn: {
    height: 48,
    backgroundColor: Colors.blue500,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadow.button,
  },
  submitBtnDisabled: {
    opacity: 0.5,
  },
  submitBtnText: {
    color: Colors.white,
    fontSize: FontSize.base,
    fontWeight: '700',
  },
});
