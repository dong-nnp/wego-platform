import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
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
import { favoriteDestination, interests, profile, travelStyles } from '../data';

interface EditProfileFormProps {
  fullName: string;
  setFullName: (name: string) => void;
  bio: string;
  setBio: (bio: string) => void;
  avatarUrl?: string | null;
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
  saving,
  error,
  onSave,
}: EditProfileFormProps) {
  const [selectedInterests, setSelectedInterests] = useState(interests);
  const [travelStyle, setTravelStyle] = useState<(typeof travelStyles)[number]['id']>(
    travelStyles[0].id,
  );

  const toggleInterest = (interest: string) => {
    setSelectedInterests((current) =>
      current.includes(interest)
        ? current.filter((item) => item !== interest)
        : [...current, interest],
    );
  };

  const avatarSource = avatarUrl ? { uri: avatarUrl } : profile.editAvatar;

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
        <Image source={avatarSource} style={styles.avatar} />
        <Pressable accessibilityLabel="Đổi ảnh đại diện" accessibilityRole="button" style={styles.editAvatarButton}>
          <Ionicons name="pencil" size={15} color={Colors.white} />
        </Pressable>
      </View>

      <View style={styles.fieldGroup}>
        <Text style={styles.label}>HỌ VÀ TÊN</Text>
        <View style={styles.inputWrap}>
          <TextInput
            autoCapitalize="words"
            onChangeText={setFullName}
            style={styles.input}
            value={fullName}
            placeholder="Nhập họ và tên"
          />
          <Ionicons name="person-outline" size={19} color={Colors.textMuted} />
        </View>
      </View>

      <View style={styles.fieldGroup}>
        <Text style={styles.label}>TIỂU SỬ</Text>
        <TextInput
          multiline
          onChangeText={setBio}
          style={[styles.inputWrap, styles.bioInput]}
          textAlignVertical="top"
          value={bio}
          placeholder="Mô tả ngắn về bạn..."
        />
      </View>

      <View style={styles.fieldGroup}>
        <Text style={styles.label}>SỞ THÍCH</Text>
        <View style={styles.chipRow}>
          {interests.map((interest) => {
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
          <Pressable accessibilityRole="button" style={styles.chip}>
            <Ionicons name="add" size={17} color={Colors.textMuted} />
            <Text style={styles.chipText}>Thêm</Text>
          </Pressable>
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
        <ImageBackground
          source={favoriteDestination.image}
          style={styles.destination}
          imageStyle={styles.destinationImage}
        >
          <View style={styles.destinationOverlay} />
          <View style={styles.destinationCopy}>
            <Text style={styles.destinationTitle}>{favoriteDestination.title}</Text>
            <Text style={styles.destinationSubtitle}>{favoriteDestination.subtitle}</Text>
          </View>
        </ImageBackground>
      </View>

      {onSave && (
        <Pressable
          onPress={onSave}
          disabled={saving}
          style={[styles.saveBtn, saving && { opacity: 0.7 }]}
        >
          {saving ? (
            <ActivityIndicator color={Colors.white} size="small" />
          ) : (
            <Text style={styles.saveBtnText}>Lưu thay đổi</Text>
          )}
        </Pressable>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollView: { flex: 1, width: '100%' },
  content: { padding: Spacing.lg, paddingBottom: Spacing.xxl, gap: Spacing.lg },
  intro: { gap: Spacing.xs },
  title: { fontSize: FontSize.xl, fontWeight: '800', color: Colors.textPrimary },
  description: { fontSize: FontSize.sm, lineHeight: 20, color: Colors.textMuted },
  avatarSection: { alignItems: 'center', marginVertical: Spacing.sm },
  avatar: { width: 104, height: 104, borderRadius: 52, borderWidth: 4, borderColor: Colors.white, ...Shadow.card },
  editAvatarButton: {
    position: 'absolute',
    right: '37%',
    bottom: 2,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.blue500,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.white,
  },
  fieldGroup: { gap: Spacing.xs },
  label: { fontSize: FontSize.xs, fontWeight: '700', color: Colors.textMuted, letterSpacing: 0.5 },
  inputWrap: {
    minHeight: 52,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.separator,
    backgroundColor: Colors.white,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  input: { flex: 1, fontSize: FontSize.base, color: Colors.textPrimary },
  bioInput: { minHeight: 96, paddingVertical: Spacing.md },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  chip: {
    minHeight: 38,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: Colors.inputBorder,
    backgroundColor: Colors.white,
  },
  chipSelected: { borderColor: Colors.blue600, backgroundColor: Colors.blue600 },
  chipText: { fontSize: FontSize.sm, fontWeight: '600', color: Colors.textMuted },
  chipTextSelected: { color: Colors.white },
  travelRow: { gap: Spacing.sm },
  travelCard: {
    minHeight: 70,
    padding: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: BorderRadius.md,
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
