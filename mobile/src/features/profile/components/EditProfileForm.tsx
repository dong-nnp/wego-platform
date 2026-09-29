import { Ionicons } from '@expo/vector-icons';
import {
  ActivityIndicator,
  Image,
  ImageBackground,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { BorderRadius, Colors, FontSize, Shadow, Spacing } from '@/lib/theme';
import type { TopDestinationResponse } from '@/lib/types/api.types';
import { ALL_INTEREST_OPTIONS, favoriteDestination, travelStyles } from '../data';

interface EditProfileFormProps {
  fullName: string;
  setFullName: (name: string) => void;
  bio: string;
  setBio: (bio: string) => void;
  avatarUrl?: string | null;
  selectedInterests: string[];
  setSelectedInterests: React.Dispatch<React.SetStateAction<string[]>>;
  travelStyle: string;
  setTravelStyle: (val: string) => void;
  topDestination: TopDestinationResponse | null;
  saving?: boolean;
  error?: string;
  onSave?: () => void;
}

export function EditProfileForm({
  fullName,
  setFullName,
  bio,
  setBio,
  avatarUrl,
  selectedInterests,
  setSelectedInterests,
  travelStyle,
  setTravelStyle,
  topDestination,
  saving,
  error,
  onSave,
}: EditProfileFormProps) {
  const toggleInterest = (interest: string) => {
    setSelectedInterests((current) =>
      current.includes(interest)
        ? current.filter((item) => item !== interest)
        : [...current, interest],
    );
  };

  return (
    <ScrollView
      style={styles.scrollView}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.content}
    >
      <View style={styles.intro}>
        <Text style={styles.title}>Hồ sơ cá nhân</Text>
        <Text style={styles.description}>Cập nhật thông tin để WEGO gợi ý hành trình tốt nhất cho bạn.</Text>
      </View>

      {!!error && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorBannerText}>{error}</Text>
        </View>
      )}

      <View style={styles.avatarSection}>
        {avatarUrl ? (
          <Image source={{ uri: avatarUrl }} style={styles.avatar} />
        ) : (
          <View style={[styles.avatar, styles.fallbackAvatar]}>
            <Text style={styles.fallbackInitial}>{(fullName || 'U').charAt(0).toUpperCase()}</Text>
          </View>
        )}
        <Pressable accessibilityLabel="Đổi ảnh đại diện" accessibilityRole="button" style={styles.editAvatarButton}>
          <Ionicons name="pencil" size={15} color={Colors.white} />
        </Pressable>
      </View>

      <View style={styles.fieldGroup}>
        <Text style={styles.label}>HỌ VÀ TÊN</Text>
        <TextInput
          value={fullName}
          onChangeText={setFullName}
          placeholder="Nhập họ và tên"
          placeholderTextColor={Colors.textMuted}
          style={styles.input}
        />
      </View>

      <View style={styles.fieldGroup}>
        <Text style={styles.label}>TIỂU SỬ</Text>
        <TextInput
          value={bio}
          onChangeText={setBio}
          placeholder="Mô tả ngắn gọn về bản thân hoặc châm ngôn du lịch"
          placeholderTextColor={Colors.textMuted}
          multiline
          numberOfLines={3}
          style={[styles.input, styles.bioInput]}
        />
      </View>

      <View style={styles.fieldGroup}>
        <Text style={styles.label}>SỞ THÍCH DU LỊCH</Text>
        <Text style={styles.fieldHint}>Chọn các sở thích để AI cá nhân hóa lịch trình</Text>
        <View style={styles.chipRow}>
          {ALL_INTEREST_OPTIONS.map((interest) => {
            const selected = selectedInterests.includes(interest);
            return (
              <Pressable
                key={interest}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: selected }}
                onPress={() => toggleInterest(interest)}
                style={[styles.chip, selected && styles.chipSelected]}
              >
                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{interest}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.fieldGroup}>
        <Text style={styles.label}>PHONG CÁCH DU LỊCH</Text>
        <View style={styles.travelRow}>
          {travelStyles.map((item) => {
            const selected = item.id === travelStyle;
            return (
              <Pressable
                key={item.id}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => setTravelStyle(item.id)}
                style={[styles.travelCard, selected && styles.travelCardSelected]}
              >
                <View style={[styles.travelIcon, selected && styles.travelIconSelected]}>
                  <Ionicons
                    name={item.icon as never}
                    size={20}
                    color={selected ? Colors.white : Colors.blue600}
                  />
                </View>
                <View style={styles.travelCopy}>
                  <Text style={styles.travelTitle}>{item.title}</Text>
                  <Text style={styles.travelSubtitle}>{item.subtitle}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.fieldGroup}>
        <Text style={styles.label}>ĐIỂM ĐẾN YÊU THÍCH</Text>
        <Text style={styles.fieldHint}>Điểm đến xuất hiện nhiều nhất trong các chuyến đã hoàn thành</Text>
        {topDestination?.destination ? (
          <ImageBackground
            source={
              topDestination.coverPhoto
                ? { uri: topDestination.coverPhoto }
                : favoriteDestination.image
            }
            style={styles.destination}
            imageStyle={styles.destinationImage}
          >
            <View style={styles.destinationOverlay} />
            <View style={styles.destinationCopy}>
              <Text style={styles.destinationTitle}>{topDestination.destination}</Text>
              <Text style={styles.destinationSubtitle}>
                Đã hoàn thành {topDestination.completedTripsCount} chuyến đi
              </Text>
            </View>
          </ImageBackground>
        ) : (
          <View style={styles.emptyDestination}>
            <Ionicons name="compass-outline" size={28} color={Colors.textMuted} />
            <Text style={styles.emptyDestinationTitle}>Chưa có điểm đến yêu thích</Text>
            <Text style={styles.emptyDestinationSubtitle}>
              Hoàn thành chuyến đi đầu tiên để hệ thống tự động ghi nhận điểm đến yêu thích của bạn!
            </Text>
          </View>
        )}
      </View>

      {onSave && (
        <Pressable
          onPress={onSave}
          disabled={saving}
          style={[styles.saveBtn, saving && { opacity: 0.7 }]}
        >
          {saving ? (
            <ActivityIndicator size="small" color={Colors.white} />
          ) : (
            <Text style={styles.saveBtnText}>Lưu thay đổi</Text>
          )}
        </Pressable>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollView: { flex: 1 },
  content: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.xxl * 2, gap: Spacing.lg },
  intro: { paddingTop: Spacing.sm },
  title: { fontSize: FontSize.lg, fontWeight: '800', color: Colors.textPrimary },
  description: { marginTop: 4, fontSize: FontSize.xs, color: Colors.textMuted, lineHeight: 18 },
  avatarSection: { alignItems: 'center', marginTop: Spacing.xs },
  avatar: { width: 92, height: 92, borderRadius: 46 },
  fallbackAvatar: { backgroundColor: Colors.blue500, alignItems: 'center', justifyContent: 'center' },
  fallbackInitial: { color: '#FFFFFF', fontSize: 36, fontWeight: '700' },
  editAvatarButton: {
    position: 'absolute',
    right: '37%',
    bottom: -2,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.blue600,
    borderWidth: 2,
    borderColor: Colors.white,
  },
  fieldGroup: { gap: Spacing.xs },
  label: { fontSize: FontSize.xs, fontWeight: '700', color: Colors.textMuted, letterSpacing: 0.5 },
  fieldHint: { fontSize: 11, color: Colors.textMuted, marginBottom: 4 },
  input: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.inputBorder,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 12,
    fontSize: FontSize.sm,
    color: Colors.textPrimary,
  },
  bioInput: { minHeight: 78, textAlignVertical: 'top' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: Colors.separator,
    backgroundColor: Colors.white,
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
  },
  chipSelected: { backgroundColor: '#1E293B', borderColor: '#1E293B' },
  chipText: { fontSize: FontSize.xs, color: Colors.textPrimary, fontWeight: '600' },
  chipTextSelected: { color: Colors.white },
  travelRow: { gap: Spacing.sm },
  travelCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.separator,
    backgroundColor: Colors.white,
  },
  travelCardSelected: { borderWidth: 2, borderColor: Colors.blue600 },
  travelIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.blue50 },
  travelIconSelected: { backgroundColor: Colors.blue600 },
  travelCopy: { marginLeft: Spacing.md },
  travelTitle: { fontSize: FontSize.base, fontWeight: '700', color: Colors.textPrimary },
  travelSubtitle: { marginTop: 2, fontSize: FontSize.xs, color: Colors.textMuted },
  destination: { height: 150, justifyContent: 'flex-end' },
  destinationImage: { borderRadius: BorderRadius.lg },
  destinationOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: BorderRadius.lg,
    backgroundColor: 'rgba(0,27,43,0.35)',
  },
  destinationCopy: { padding: Spacing.md },
  destinationTitle: { fontSize: FontSize.lg, fontWeight: '800', color: Colors.white },
  destinationSubtitle: { marginTop: 3, fontSize: FontSize.sm, color: Colors.white },
  emptyDestination: {
    padding: Spacing.xl,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.white,
    alignItems: 'center',
    gap: Spacing.xs,
    borderWidth: 1,
    borderColor: Colors.separator,
  },
  emptyDestinationTitle: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: 4,
  },
  emptyDestinationSubtitle: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 16,
  },
  errorBanner: {
    backgroundColor: '#FEE2E2',
    borderColor: '#FCA5A5',
    borderWidth: 1,
    padding: Spacing.sm,
    borderRadius: BorderRadius.md,
  },
  errorBannerText: {
    color: '#DC2626',
    fontSize: FontSize.xs,
    textAlign: 'center',
    fontWeight: '600',
  },
  saveBtn: {
    backgroundColor: Colors.blue600,
    height: 50,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.sm,
  },
  saveBtnText: {
    color: Colors.white,
    fontSize: FontSize.base,
    fontWeight: '700',
  },
});
