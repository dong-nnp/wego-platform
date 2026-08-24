import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BorderRadius, Colors, FontSize, Shadow, Spacing } from '@/lib/theme';
import { INITIAL_SELECTED_PLACES } from './data';

export default function TripScreen() {
  const [tripName, setTripName] = useState('');
  const [time, setTime] = useState('15/05 - 20/05');
  const [peopleCount, setPeopleCount] = useState(4);
  const [budget, setBudget] = useState(10); // 10 Million VNĐ
  const [transport, setTransport] = useState<'flight' | 'car' | 'train'>('flight');
  const [isPublic, setIsPublic] = useState(false);
  const [selectedPlaces, setSelectedPlaces] = useState(INITIAL_SELECTED_PLACES);

  const removePlace = (id: string) => {
    setSelectedPlaces((prev) => prev.filter((place) => place.id !== id));
  };

  const handleStepper = (type: 'inc' | 'dec') => {
    if (type === 'inc') {
      setPeopleCount((prev) => prev + 1);
    } else if (type === 'dec' && peopleCount > 1) {
      setPeopleCount((prev) => prev - 1);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Tạo kế hoạch</Text>
        </View>

        {/* Basic Info Form */}
        <View style={styles.section}>
          <View style={styles.formGroup}>
            <Text style={styles.label}>Tên chuyến đi</Text>
            <TextInput
              style={styles.input}
              value={tripName}
              onChangeText={setTripName}
              placeholder="Ví dụ: Đà Lạt Tour"
              placeholderTextColor={Colors.blue200}
            />
          </View>

          <View style={styles.row}>
            <View style={[styles.formGroup, { flex: 1.3 }]}>
              <Text style={styles.label}>Thời gian</Text>
              <View style={styles.iconInput}>
                <Ionicons name="calendar-outline" size={16} color="#94A3B8" style={{ marginRight: 6 }} />
                <TextInput
                  style={styles.inputWithIcon}
                  value={time}
                  onChangeText={setTime}
                  placeholder="Chọn thời gian"
                />
              </View>
            </View>

            <View style={[styles.formGroup, { flex: 1 }]}>
              <Text style={styles.label}>Giới hạn người</Text>
              <View style={styles.stepperContainer}>
                <Pressable onPress={() => handleStepper('dec')} style={styles.stepperBtn}>
                  <Text style={styles.stepperBtnText}>-</Text>
                </Pressable>
                <View style={styles.stepperValueContainer}>
                  <Ionicons name="people-outline" size={15} color="#1E293B" style={{ marginRight: 4 }} />
                  <Text style={styles.stepperValue}>{peopleCount}</Text>
                </View>
                <Pressable onPress={() => handleStepper('inc')} style={styles.stepperBtn}>
                  <Text style={styles.stepperBtnText}>+</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </View>

        {/* Preferences Preferences Card */}
        <View style={[styles.section, styles.preferenceCard]}>
          <Text style={styles.preferenceTitle}>Tùy chọn sở thích</Text>

          {/* Budget */}
          <View style={styles.budgetGroup}>
            <View style={styles.budgetHeader}>
              <Text style={styles.subLabel}>Ngân sách dự kiến</Text>
              <Text style={styles.budgetValue}>{budget}tr VNĐ</Text>
            </View>

            {/* Custom slider */}
            <View style={styles.sliderTrackContainer}>
              <View style={styles.sliderTrack} />
              <View style={[styles.sliderActiveTrack, { width: `${(budget / 30) * 100}%` }]} />
              <View style={[styles.sliderThumb, { left: `${(budget / 30) * 100}%` }]} />
              <Pressable
                style={StyleSheet.absoluteFill}
                onPress={(e) => {
                  // Basic touch simulation to update budget
                  const clickX = e.nativeEvent.locationX;
                  const ratio = clickX / 300; // rough width estimation
                  const val = Math.round(ratio * 30);
                  if (val >= 1 && val <= 30) setBudget(val);
                }}
              />
            </View>
            <View style={styles.sliderLabels}>
              <Text style={styles.sliderLabelText}>TIẾT KIỆM</Text>
              <Text style={styles.sliderLabelText}>SANG CHẢNH</Text>
            </View>
          </View>

          {/* Transport */}
          <View style={styles.preferenceGroup}>
            <Text style={styles.subLabel}>Phương tiện di chuyển</Text>
            <View style={styles.transportOptions}>
              <Pressable
                onPress={() => setTransport('flight')}
                style={[
                  styles.transportBtn,
                  transport === 'flight' && styles.transportBtnActive,
                ]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Ionicons
                    name="airplane-outline"
                    size={16}
                    color={transport === 'flight' ? '#FFFFFF' : '#475569'}
                  />
                  <Text
                    style={[
                      styles.transportText,
                      transport === 'flight' && styles.transportTextActive,
                    ]}
                  >
                    Máy bay
                  </Text>
                </View>
              </Pressable>

              <Pressable
                onPress={() => setTransport('car')}
                style={[
                  styles.transportBtn,
                  transport === 'car' && styles.transportBtnActive,
                ]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Ionicons
                    name="car-outline"
                    size={16}
                    color={transport === 'car' ? '#FFFFFF' : '#475569'}
                  />
                  <Text
                    style={[
                      styles.transportText,
                      transport === 'car' && styles.transportTextActive,
                    ]}
                  >
                    Ô tô
                  </Text>
                </View>
              </Pressable>

              <Pressable
                onPress={() => setTransport('train')}
                style={[
                  styles.transportBtn,
                  transport === 'train' && styles.transportBtnActive,
                ]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Ionicons
                    name="train-outline"
                    size={16}
                    color={transport === 'train' ? '#FFFFFF' : '#475569'}
                  />
                  <Text
                    style={[
                      styles.transportText,
                      transport === 'train' && styles.transportTextActive,
                    ]}
                  >
                    Tàu hỏa
                  </Text>
                </View>
              </Pressable>
            </View>
          </View>

          {/* Toggle Public */}
          <View style={styles.publicGroup}>
            <View>
              <Text style={styles.publicTitle}>Công khai kế hoạch</Text>
              <Text style={styles.publicSub}>Mọi người có thể tìm thấy bạn</Text>
            </View>
            <Switch
              value={isPublic}
              onValueChange={setIsPublic}
              trackColor={{ false: Colors.blue100, true: Colors.blue400 }}
              thumbColor={isPublic ? Colors.blue600 : Colors.white}
            />
          </View>
        </View>

        {/* Selected Places */}
        <View style={styles.section}>
          <View style={styles.selectedHeader}>
            <Text style={styles.sectionTitle}>Địa điểm đã chọn</Text>
            <Pressable style={styles.addBtn}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Ionicons name="add-circle-outline" size={15} color={Colors.blue500} />
                <Text style={styles.addBtnText}>Thêm mới</Text>
              </View>
            </Pressable>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.placesScroll}>
            {selectedPlaces.map((place) => (
              <View key={place.id} style={styles.placeCard}>
                <Image source={{ uri: place.image }} style={styles.placeImage} />
                <Pressable onPress={() => removePlace(place.id)} style={styles.deleteBtn}>
                  <Ionicons name="close" size={12} color="#FFFFFF" />
                </Pressable>
                <Text style={styles.placeName} numberOfLines={1}>
                  {place.name}
                </Text>
              </View>
            ))}
          </ScrollView>
        </View>

        {/* Submit button */}
        <View style={styles.footer}>
          <Pressable style={styles.submitBtn}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={styles.submitBtnText}>Tiếp tục</Text>
              <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
            </View>
          </Pressable>
        </View>

        <View style={{ height: Spacing.xl }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  scrollContent: {
    paddingBottom: Spacing.lg,
  },
  header: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: Colors.separator,
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Colors.blue700,
  },
  section: {
    paddingHorizontal: Spacing.lg,
    marginTop: Spacing.md,
    gap: Spacing.md,
  },
  formGroup: {
    gap: Spacing.xs,
  },
  label: {
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  input: {
    backgroundColor: Colors.white,
    borderWidth: 1.5,
    borderColor: Colors.inputBorder,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    height: 48,
    fontSize: FontSize.base,
    color: Colors.textPrimary,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  iconInput: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    borderWidth: 1.5,
    borderColor: Colors.inputBorder,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    height: 48,
  },
  inputIcon: {
    fontSize: 16,
    marginRight: Spacing.xs,
    color: Colors.textMuted,
  },
  inputWithIcon: {
    flex: 1,
    fontSize: FontSize.base,
    color: Colors.textPrimary,
    paddingVertical: 0,
  },
  stepperContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.white,
    borderWidth: 1.5,
    borderColor: Colors.inputBorder,
    borderRadius: BorderRadius.md,
    height: 48,
    paddingHorizontal: Spacing.xs,
  },
  stepperBtn: {
    width: 32,
    height: 32,
    backgroundColor: Colors.blue50,
    borderRadius: BorderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperBtnText: {
    fontSize: 18,
    fontWeight: '600',
    color: Colors.blue600,
  },
  stepperValueContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  stepperIcon: {
    fontSize: 14,
  },
  stepperValue: {
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  preferenceCard: {
    backgroundColor: Colors.white,
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    marginHorizontal: Spacing.lg,
    ...Shadow.card,
    gap: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.separator,
  },
  preferenceTitle: {
    fontSize: FontSize.md,
    fontWeight: '700',
    color: Colors.blue600,
  },
  budgetGroup: {
    gap: Spacing.sm,
  },
  budgetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  subLabel: {
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  budgetValue: {
    fontSize: FontSize.md,
    fontWeight: '700',
    color: Colors.blue500,
  },
  sliderTrackContainer: {
    height: 20,
    justifyContent: 'center',
    position: 'relative',
    marginVertical: 4,
  },
  sliderTrack: {
    height: 6,
    backgroundColor: Colors.blue100,
    borderRadius: 3,
  },
  sliderActiveTrack: {
    height: 6,
    backgroundColor: Colors.blue500,
    borderRadius: 3,
    position: 'absolute',
    left: 0,
  },
  sliderThumb: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: Colors.blue500,
    position: 'absolute',
    top: 0,
    marginLeft: -10,
    ...Shadow.button,
  },
  sliderLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  sliderLabelText: {
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Colors.blue300,
  },
  preferenceGroup: {
    gap: Spacing.sm,
  },
  transportOptions: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  transportBtn: {
    flex: 1,
    height: 40,
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.sm,
    borderWidth: 1.5,
    borderColor: Colors.inputBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  transportBtnActive: {
    backgroundColor: Colors.blue500,
    borderColor: Colors.blue500,
  },
  transportText: {
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  transportTextActive: {
    color: Colors.white,
  },
  publicGroup: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.separator,
  },
  publicTitle: {
    fontSize: FontSize.base,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  publicSub: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
  },
  selectedHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: FontSize.md,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  addBtn: {
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  addBtnText: {
    fontSize: FontSize.sm,
    color: Colors.blue500,
    fontWeight: '600',
  },
  placesScroll: {
    paddingVertical: Spacing.xs,
  },
  placeCard: {
    width: 100,
    marginRight: Spacing.md,
    gap: Spacing.xs,
    position: 'relative',
  },
  placeImage: {
    width: 100,
    height: 100,
    borderRadius: BorderRadius.md,
  },
  deleteBtn: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtnText: {
    color: Colors.white,
    fontSize: 10,
    fontWeight: 'bold',
  },
  placeName: {
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  footer: {
    paddingHorizontal: Spacing.lg,
    marginTop: Spacing.lg,
  },
  submitBtn: {
    height: 48,
    backgroundColor: Colors.blue500,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadow.button,
  },
  submitBtnText: {
    color: Colors.white,
    fontSize: FontSize.base,
    fontWeight: '700',
  },
});
