import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import {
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

export function EditProfileForm() {
  const [fullName, setFullName] = useState(profile.fullName);
  const [bio, setBio] = useState(profile.editBio);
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

  return (
    <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
      <View style={styles.intro}>
        <Text style={styles.title}>Hồ sơ cá nhân</Text>
        <Text style={styles.description}>Cập nhật thông tin để WEGO gợi ý hành trình tốt nhất cho bạn.</Text>
      </View>

      <View style={styles.avatarSection}>
        <Image source={profile.editAvatar} style={styles.avatar} />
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
                    name={item.icon}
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
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing.lg, paddingBottom: Spacing.xxl, gap: Spacing.lg },
  intro: { gap: Spacing.xs },
  title: { fontSize: FontSize.xl, fontWeight: '800', color: Colors.textPrimary },
  description: { maxWidth: 330, fontSize: FontSize.sm, lineHeight: 20, color: Colors.textMuted },
  avatarSection: { width: 108, height: 108, alignSelf: 'center' },
  avatar: { width: 104, height: 104, borderRadius: 52, borderWidth: 4, borderColor: Colors.white, ...Shadow.card },
  editAvatarButton: {
    position: 'absolute',
    right: 0,
    bottom: 4,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.white,
    backgroundColor: Colors.blue600,
  },
  fieldGroup: { gap: Spacing.sm },
  label: { fontSize: FontSize.xs, fontWeight: '700', color: Colors.textMuted },
  inputWrap: {
    minHeight: 52,
    paddingHorizontal: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.inputBorder,
    backgroundColor: Colors.white,
  },
  input: { flex: 1, paddingVertical: 12, fontSize: FontSize.base, color: Colors.textPrimary },
  bioInput: { minHeight: 96, paddingTop: 14, fontSize: FontSize.base, lineHeight: 21, color: Colors.textPrimary },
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
});
