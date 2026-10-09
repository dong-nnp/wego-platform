import { useResponsiveStyles, useThemeColor } from '@/lib/theme-provider';
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  ImageBackground,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  KeyboardAvoidingView,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { useNavigation } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';

import { UserAvatar } from '@/components/UserAvatar';
import { BorderRadius, Colors, FontSize, Spacing } from '@/lib/theme';
import type { TopDestinationResponse } from '@/lib/types/api.types';
import { uploadApi, sanitizeMediaFileInput } from '@/features/upload/api/upload.api';
import { toast } from '@/components/ui/Toast';
import { getFriendlyErrorMessage } from '@/lib/api-client';
import { ALL_INTEREST_OPTIONS, favoriteDestination, travelStyles } from '../data';

const AVATAR_PRESETS = [
  {
    id: 'traveler_1',
    label: 'Khám phá',
    url: 'https://api.dicebear.com/7.x/adventurer/png?seed=Felix&backgroundColor=b6e3f4',
  },
  {
    id: 'traveler_2',
    label: 'Phượt thủ',
    url: 'https://api.dicebear.com/7.x/adventurer/png?seed=Oliver&backgroundColor=d1d4f9',
  },
  {
    id: 'traveler_3',
    label: 'Nhiếp ảnh',
    url: 'https://api.dicebear.com/7.x/adventurer/png?seed=Aneka&backgroundColor=c0aede',
  },
  {
    id: 'traveler_4',
    label: 'Phiêu lưu',
    url: 'https://api.dicebear.com/7.x/adventurer/png?seed=Milo&backgroundColor=ffd5dc',
  },
  {
    id: 'traveler_5',
    label: 'Biển xanh',
    url: 'https://api.dicebear.com/7.x/adventurer/png?seed=Zoe&backgroundColor=ffdfbf',
  },
  {
    id: 'traveler_6',
    label: 'Tự do',
    url: 'https://api.dicebear.com/7.x/adventurer/png?seed=Leo&backgroundColor=c1f0dc',
  },
];

interface EditProfileFormProps {
  fullName: string;
  setFullName: (name: string) => void;
  bio: string;
  setBio: (bio: string) => void;
  avatarUrl?: string | null;
  setAvatarUrl?: (url: string | null) => void;
  selectedInterests: string[];
  setSelectedInterests: React.Dispatch<React.SetStateAction<string[]>>;
  travelStyle: string;
  setTravelStyle: (val: string) => void;
  topDestination: TopDestinationResponse | null;
  saving?: boolean;
  error?: string;
  onSave?: () => void;
  onAvatarUploadChange?: (uploading: boolean) => void;
}

export function EditProfileForm({
  fullName,
  setFullName,
  bio,
  setBio,
  avatarUrl,
  setAvatarUrl,
  selectedInterests,
  setSelectedInterests,
  travelStyle,
  setTravelStyle,
  topDestination,
  saving,
  error,
  onSave,
  onAvatarUploadChange,
}: EditProfileFormProps) {
  const styles = useResponsiveStyles(baseStyles, compactStyles);
  const themeColor = useThemeColor();

  const [pickerVisible, setPickerVisible] = useState(false);
  const [customUrlInput, setCustomUrlInput] = useState('');
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const navigation = useNavigation();

  // Hide Bottom Tab Bar while avatar picker bottom sheet is open
  useEffect(() => {
    const parent = navigation.getParent();
    if (!parent) return;

    if (pickerVisible) {
      parent.setOptions({ tabBarStyle: { display: 'none' } });
    } else {
      parent.setOptions({ tabBarStyle: undefined });
    }

    return () => {
      parent.setOptions({ tabBarStyle: undefined });
    };
  }, [pickerVisible, navigation]);

  const handlePickAvatarFromDevice = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          'Cần quyền truy cập',
          'Vui lòng cấp quyền truy cập thư viện ảnh để chọn ảnh đại diện.',
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        preferredAssetRepresentationMode:
          ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return;
      }

      const asset = result.assets[0];
      if (asset.fileSize && asset.fileSize > 5 * 1024 * 1024) {
        toast.warning('Ảnh đại diện phải nhỏ hơn hoặc bằng 5 MB.');
        return;
      }
      setIsUploadingAvatar(true);
      onAvatarUploadChange?.(true);

      const fileInput = sanitizeMediaFileInput(
        asset.uri,
        asset.fileName ?? undefined,
        asset.mimeType ?? undefined,
        false,
      );

      const res = await uploadApi.uploadImage(fileInput, 'AVATAR');

      if (setAvatarUrl) {
        setAvatarUrl(res.url);
      }
      toast.success('Đã tải ảnh lên. Bấm Lưu để cập nhật tài khoản.');
      setPickerVisible(false);
    } catch (err: unknown) {
      const msg = getFriendlyErrorMessage(err);
      toast.error(msg, 'Lỗi tải ảnh đại diện');
    } finally {
      setIsUploadingAvatar(false);
      onAvatarUploadChange?.(false);
    }
  };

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
        <Text style={styles.description}>
          Cập nhật thông tin để WEGO gợi ý hành trình tốt nhất cho bạn.
        </Text>
      </View>

      {!!error && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorBannerText}>{error}</Text>
        </View>
      )}

      <View style={styles.avatarSection}>
        <View style={styles.avatarWrap}>
          <UserAvatar url={avatarUrl} name={fullName} size={92} style={styles.avatar} />
          <Pressable
            accessibilityLabel="Đổi ảnh đại diện"
            accessibilityRole="button"
            onPress={() => setPickerVisible(true)}
            style={styles.editAvatarButton}
          >
            <Ionicons name="camera" size={16} color={themeColor(Colors.white)} />
          </Pressable>
        </View>
      </View>

      <View style={styles.fieldGroup}>
        <Text style={styles.label}>HỌ VÀ TÊN</Text>
        <TextInput
          value={fullName}
          onChangeText={setFullName}
          placeholder="Nhập họ và tên"
          placeholderTextColor={themeColor(Colors.textMuted)}
          style={styles.input}
        />
      </View>

      <View style={styles.fieldGroup}>
        <Text style={styles.label}>TIỂU SỬ</Text>
        <TextInput
          value={bio}
          onChangeText={setBio}
          placeholder="Mô tả ngắn gọn về bản thân hoặc châm ngôn du lịch"
          placeholderTextColor={themeColor(Colors.textMuted)}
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
                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                  {interest}
                </Text>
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
                    color={themeColor(selected ? Colors.white : Colors.blue600)}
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
        <Text style={styles.fieldHint}>
          Điểm đến xuất hiện nhiều nhất trong các chuyến đã hoàn thành
        </Text>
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
            <Ionicons name="compass-outline" size={28} color={themeColor(Colors.textMuted)} />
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
            <ActivityIndicator size="small" color={themeColor(Colors.white)} />
          ) : (
            <Text style={styles.saveBtnText}>Lưu thay đổi</Text>
          )}
        </Pressable>
      )}

      {/* Modal chọn avatar */}
      <Modal
        visible={pickerVisible}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setPickerVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <Pressable style={styles.modalBackdrop} onPress={() => setPickerVisible(false)}>
            <Pressable
              style={[
                styles.modalContent,
                {
                  height: Math.min(windowHeight - insets.top - 16, 640),
                  maxHeight: windowHeight - insets.top - 16,
                  flexShrink: 1,
                },
              ]}
              onPress={(e) => e.stopPropagation()}
            >
              <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{
                  gap: Spacing.md,
                  paddingBottom: Math.max(insets.bottom, 20) + 8,
                }}
              >
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Chọn ảnh đại diện</Text>
                  <Pressable onPress={() => setPickerVisible(false)} hitSlop={10}>
                    <Ionicons name="close" size={22} color={themeColor(Colors.textPrimary)} />
                  </Pressable>
                </View>

                {/* Nút chọn ảnh từ thiết bị */}
                <Pressable
                  style={[
                    styles.uploadDeviceBtn,
                    isUploadingAvatar && styles.uploadDeviceBtnDisabled,
                  ]}
                  onPress={handlePickAvatarFromDevice}
                  disabled={isUploadingAvatar}
                  accessibilityLabel="Tải ảnh từ thiết bị"
                  accessibilityRole="button"
                >
                  {isUploadingAvatar ? (
                    <View style={styles.uploadDeviceLoadingRow}>
                      <ActivityIndicator size="small" color={themeColor('#0058A8')} />
                      <Text style={styles.uploadDeviceLoadingText}>
                        Đang tải ảnh lên máy chủ...
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.uploadDeviceContentRow}>
                      <View style={styles.uploadDeviceIconWrap}>
                        <Ionicons name="cloud-upload" size={20} color={themeColor('#0058A8')} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.uploadDeviceTitle}>Tải ảnh từ máy của bạn</Text>
                        <Text style={styles.uploadDeviceSubtitle}>
                          Chọn từ thư viện ảnh và cắt vuông làm ảnh đại diện
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color={themeColor('#94A3B8')} />
                    </View>
                  )}
                </Pressable>

                <View style={styles.dividerRow}>
                  <View style={styles.dividerLine} />
                  <Text style={styles.dividerText}>HOẶC CHỌN ẢNH CÓ SẴN</Text>
                  <View style={styles.dividerLine} />
                </View>

                <Text style={styles.modalSubtitle}>Hình đại diện du lịch gợi ý:</Text>
                <View style={styles.presetsGrid}>
                  {AVATAR_PRESETS.map((preset) => (
                    <Pressable
                      key={preset.id}
                      style={[
                        styles.presetItem,
                        avatarUrl === preset.url && styles.presetItemSelected,
                      ]}
                      onPress={() => {
                        if (setAvatarUrl) setAvatarUrl(preset.url);
                        setPickerVisible(false);
                      }}
                    >
                      <Image source={{ uri: preset.url }} style={styles.presetImage} />
                      <Text style={styles.presetLabel} numberOfLines={1}>
                        {preset.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <Text style={styles.modalSubtitle}>Hoặc dán URL ảnh trực tiếp:</Text>
                <View style={styles.customUrlRow}>
                  <TextInput
                    value={customUrlInput}
                    onChangeText={setCustomUrlInput}
                    placeholder="https://example.com/avatar.jpg"
                    placeholderTextColor={themeColor(Colors.textMuted)}
                    style={[styles.input, styles.customUrlInput]}
                    autoCapitalize="none"
                  />
                  <Pressable
                    style={styles.applyUrlBtn}
                    onPress={() => {
                      const trimmed = customUrlInput.trim();
                      if (!/^https:\/\/[^\s]+$/i.test(trimmed)) {
                        toast.warning('Vui lòng nhập URL ảnh HTTPS hợp lệ.');
                        return;
                      }
                      if (trimmed && setAvatarUrl) {
                        setAvatarUrl(trimmed);
                        setCustomUrlInput('');
                        setPickerVisible(false);
                      }
                    }}
                  >
                    <Text style={styles.applyUrlBtnText}>Áp dụng</Text>
                  </Pressable>
                </View>

                <Pressable
                  style={styles.resetAvatarBtn}
                  onPress={() => {
                    if (setAvatarUrl) setAvatarUrl(null);
                    setPickerVisible(false);
                  }}
                >
                  <Ionicons name="refresh-outline" size={16} color={themeColor(Colors.blue600)} />
                  <Text style={styles.resetAvatarBtnText}>Đặt lại ảnh mặc định của WEGO</Text>
                </Pressable>
              </ScrollView>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>
    </ScrollView>
  );
}

const baseStyles = StyleSheet.create({
  scrollView: { flex: 1 },
  content: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.xxl * 2, gap: Spacing.lg },
  intro: { paddingTop: Spacing.sm },
  title: { fontSize: FontSize.lg, fontWeight: '800', color: Colors.textPrimary },
  description: { marginTop: 4, fontSize: FontSize.xs, color: Colors.textMuted, lineHeight: 18 },
  avatarSection: { alignItems: 'center', marginTop: Spacing.xs },
  avatarWrap: { width: 92, height: 92 },
  avatar: { width: 92, height: 92, borderRadius: 46 },
  fallbackAvatar: {
    backgroundColor: Colors.blue500,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallbackInitial: { color: '#FFFFFF', fontSize: 36, fontWeight: '700' },
  editAvatarButton: {
    position: 'absolute',
    right: -2,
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
  travelIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.blue50,
  },
  travelIconSelected: { backgroundColor: Colors.blue600 },
  travelCopy: { marginLeft: Spacing.md, flex: 1, minWidth: 0 },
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
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: BorderRadius.xl,
    borderTopRightRadius: BorderRadius.xl,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: {
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  modalSubtitle: {
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  uploadDeviceBtn: {
    backgroundColor: '#F0F7FF',
    borderWidth: 1.5,
    borderColor: '#BAE6FD',
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.xs,
  },
  uploadDeviceBtnDisabled: {
    opacity: 0.6,
  },
  uploadDeviceContentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  uploadDeviceLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 4,
  },
  uploadDeviceLoadingText: {
    fontSize: FontSize.sm,
    color: '#0058A8',
    fontWeight: '600',
  },
  uploadDeviceIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#E0F2FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadDeviceTitle: {
    fontSize: FontSize.sm + 1,
    fontWeight: '700',
    color: '#0058A8',
  },
  uploadDeviceSubtitle: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginVertical: 12,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#E2E8F0',
  },
  dividerText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#94A3B8',
    letterSpacing: 0.5,
  },
  presetsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    justifyContent: 'space-between',
  },
  presetItem: {
    width: '30%',
    alignItems: 'center',
    padding: Spacing.xs,
    borderRadius: BorderRadius.md,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  presetItemSelected: {
    borderColor: Colors.blue600,
    backgroundColor: Colors.blue50,
  },
  presetImage: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#E2E8F0',
  },
  presetLabel: {
    fontSize: 11,
    color: Colors.textPrimary,
    marginTop: 4,
    fontWeight: '600',
  },
  customUrlRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  customUrlInput: {
    flex: 1,
  },
  applyUrlBtn: {
    backgroundColor: Colors.blue600,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyUrlBtnText: {
    color: Colors.white,
    fontWeight: '700',
    fontSize: FontSize.xs,
  },
  resetAvatarBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.blue50,
  },
  resetAvatarBtnText: {
    color: Colors.blue600,
    fontWeight: '600',
    fontSize: FontSize.xs,
  },
});

const compactStyles = StyleSheet.create({
  content: { paddingHorizontal: 16 },
  modalContent: { padding: 16 },
});
