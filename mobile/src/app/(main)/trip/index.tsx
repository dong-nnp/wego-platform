import { Ionicons } from '@expo/vector-icons';
import { router } from '@/lib/navigation';
import { useState } from 'react';
import {
  Alert,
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
import { WegoLogo } from '@/components/WegoLogo';
import { BorderRadius, Colors, FontSize, Shadow, Spacing } from '@/lib/theme';
import {
  INITIAL_SELECTED_PLACES,
  TRAVEL_NEEDS,
  TRAVEL_STYLES,
} from './data';

export default function TripScreen() {
  const [tripName, setTripName] = useState('');
  const [time, setTime] = useState('15/05 - 20/05');
  const [peopleCount, setPeopleCount] = useState(2);
  const [budget, setBudget] = useState(10); // 10 Million VNĐ
  const [transport, setTransport] = useState<'flight' | 'car' | 'train'>('car');
  const [isPublic, setIsPublic] = useState(false);
  const [selectedPlaces, setSelectedPlaces] = useState(INITIAL_SELECTED_PLACES);

  // Travel Needs & Style States
  const [selectedNeeds, setSelectedNeeds] = useState<string[]>(['sightseeing', 'dining']);
  const [selectedStyles, setSelectedStyles] = useState<string[]>(['explore', 'relax']);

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

  const toggleNeed = (id: string) => {
    setSelectedNeeds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleStyle = (id: string) => {
    setSelectedStyles((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleAddPlace = () => {
    Alert.alert(
      'Thêm địa điểm',
      'Chọn thêm địa điểm mới vào danh sách hành trình của bạn.'
    );
  };

  const handleSubmitPlan = () => {
    const destination = selectedPlaces[0]?.name || (tripName.includes('Đà Lạt') ? 'Đà Lạt' : 'Đà Lạt');
    router.push({
      pathname: '/trip-loading' as any,
      params: {
        destination,
        peopleCount: peopleCount.toString(),
        days: '1',
        budget: '1.200.000đ',
      },
    });
  };

  return (
    <SafeAreaView style={styles.safe}>
      {/* Top Header */}
      <View style={styles.header}>
        <WegoLogo variant="blue" size="md" />
        <View style={styles.headerRight}>
          <Pressable
            accessibilityLabel="Thông báo"
            accessibilityRole="button"
            onPress={() => router.push('/(main)/notifications' as never)}
            style={styles.iconBtn}
          >
            <Ionicons name="notifications-outline" size={18} color="#1E293B" />
          </Pressable>
          <Image
            source={{ uri: 'https://images.unsplash.com/photo-1543466835-00a7907e9de1?w=100&auto=format&fit=crop' }}
            style={styles.avatar}
          />
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Page Title */}
        <View style={styles.titleSection}>
          <Text style={styles.pageTitle}>Tạo kế hoạch</Text>
        </View>

        {/* Basic Info Form */}
        <View style={styles.section}>
          <View style={styles.formGroup}>
            <Text style={styles.label}>Tên chuyến đi</Text>
            <TextInput
              style={styles.input}
              value={tripName}
              onChangeText={setTripName}
              placeholder="Ví dụ: Hành trình khám phá Đà Lạt - Ninh Thuận"
              placeholderTextColor={Colors.blue200}
            />
          </View>

          <View style={styles.row}>
            <View style={[styles.formGroup, { flex: 1.3 }]}>
              <Text style={styles.label}>Thời gian</Text>
              <View style={styles.iconInput}>
                <Ionicons
                  name="calendar-outline"
                  size={16}
                  color="#94A3B8"
                  style={{ marginRight: 6 }}
                />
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
                <Pressable
                  onPress={() => handleStepper('dec')}
                  style={styles.stepperBtn}
                  hitSlop={6}
                >
                  <Text style={styles.stepperBtnText}>-</Text>
                </Pressable>
                <View style={styles.stepperValueContainer}>
                  <Ionicons
                    name="people-outline"
                    size={15}
                    color="#1E293B"
                    style={{ marginRight: 4 }}
                  />
                  <Text style={styles.stepperValue}>{peopleCount}</Text>
                </View>
                <Pressable
                  onPress={() => handleStepper('inc')}
                  style={styles.stepperBtn}
                  hitSlop={6}
                >
                  <Text style={styles.stepperBtnText}>+</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </View>

        {/* Selected Places (Đà Lạt, Ninh Thuận, Vũng Tàu) */}
        <View style={styles.section}>
          <View style={styles.selectedHeader}>
            <Text style={styles.sectionTitle}>Địa điểm đã chọn</Text>
            <Pressable
              style={styles.addBtn}
              onPress={handleAddPlace}
              hitSlop={6}
            >
              <View
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
              >
                <Ionicons
                  name="add-circle-outline"
                  size={16}
                  color={Colors.blue500}
                />
                <Text style={styles.addBtnText}>Thêm mới</Text>
              </View>
            </Pressable>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.placesScroll}
            contentContainerStyle={styles.placesContainer}
          >
            {selectedPlaces.map((place) => (
              <View key={place.id} style={styles.placeCard}>
                <Image
                  source={{ uri: place.image }}
                  style={styles.placeImage}
                />
                <Pressable
                  onPress={() => removePlace(place.id)}
                  style={styles.deleteBtn}
                  hitSlop={6}
                >
                  <Ionicons name="close" size={13} color="#FFFFFF" />
                </Pressable>
                <Text style={styles.placeName} numberOfLines={1}>
                  {place.name}
                </Text>
              </View>
            ))}
          </ScrollView>
        </View>

        {/* 1. Nhu cầu du lịch (Card riêng biệt) */}
        <View style={styles.cardSection}>
          <Text style={styles.cardSectionTitle}>Nhu cầu du lịch</Text>
          <View style={styles.needsGrid}>
            {TRAVEL_NEEDS.map((need) => {
              const checked = selectedNeeds.includes(need.id);
              return (
                <Pressable
                  key={need.id}
                  style={[
                    styles.needCard,
                    checked && styles.needCardChecked,
                  ]}
                  onPress={() => toggleNeed(need.id)}
                >
                  <View style={styles.needCardLeft}>
                    <Ionicons
                      name={need.icon}
                      size={20}
                      color="#0066CC"
                    />
                    <Text style={styles.needCardText}>{need.label}</Text>
                  </View>

                  <View
                    style={[
                      styles.checkbox,
                      checked && styles.checkboxChecked,
                    ]}
                  >
                    {checked && (
                      <Ionicons
                        name="checkmark"
                        size={14}
                        color="#FFFFFF"
                      />
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* 2. Phong cách chuyến đi (Card riêng biệt) */}
        <View style={styles.cardSection}>
          <Text style={styles.cardSectionTitle}>Phong cách chuyến đi</Text>
          <View style={styles.stylesWrap}>
            {TRAVEL_STYLES.map((style) => {
              const active = selectedStyles.includes(style.id);
              return (
                <Pressable
                  key={style.id}
                  style={[
                    styles.styleChip,
                    active && styles.styleChipActive,
                  ]}
                  onPress={() => toggleStyle(style.id)}
                >
                  <Ionicons
                    name={style.icon}
                    size={16}
                    color={active ? '#FFFFFF' : '#334155'}
                  />
                  <Text
                    style={[
                      styles.styleChipText,
                      active && styles.styleChipTextActive,
                    ]}
                  >
                    {style.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* 3. Ngân sách dự kiến (Card riêng biệt) */}
        <View style={styles.cardSection}>
          <View style={styles.budgetHeader}>
            <Text style={styles.cardSectionTitle}>Ngân sách dự kiến</Text>
            <Text style={styles.budgetValue}>{budget}tr VNĐ</Text>
          </View>

          {/* Custom slider */}
          <View style={styles.sliderTrackContainer}>
            <View style={styles.sliderTrack} />
            <View
              style={[
                styles.sliderActiveTrack,
                { width: `${(budget / 30) * 100}%` },
              ]}
            />
            <View
              style={[
                styles.sliderThumb,
                { left: `${(budget / 30) * 100}%` },
              ]}
            />
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={(e) => {
                const clickX = e.nativeEvent.locationX;
                const ratio = clickX / 300;
                const val = Math.max(1, Math.min(30, Math.round(ratio * 30)));
                setBudget(val);
              }}
            />
          </View>
          <View style={styles.sliderLabels}>
            <Text style={styles.sliderLabelText}>TIẾT KIỆM (1tr)</Text>
            <Text style={styles.sliderLabelText}>SANG CHẢNH (30tr+)</Text>
          </View>
        </View>

        {/* 4. Phương tiện di chuyển (Card riêng biệt) */}
        <View style={styles.cardSection}>
          <Text style={styles.cardSectionTitle}>Phương tiện di chuyển</Text>
          <View style={styles.transportOptions}>
            <Pressable
              onPress={() => setTransport('flight')}
              style={[
                styles.transportBtn,
                transport === 'flight' && styles.transportBtnActive,
              ]}
            >
              <View
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
              >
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
              <View
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
              >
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
              <View
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
              >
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

        {/* Submit button - Changed from 'Tiếp tục tạo kế hoạch' to 'Tiếp tục' */}
        <View style={styles.footer}>
          <Pressable
            style={styles.submitBtn}
            onPress={handleSubmitPlan}
          >
            <View
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
            >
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
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.white,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.inputBg,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.separator,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: Colors.blue400,
  },
  titleSection: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xs,
  },
  pageTitle: {
    fontSize: FontSize.xl,
    fontWeight: '800',
    color: Colors.textPrimary,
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
  stepperValue: {
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Colors.textPrimary,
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
  placesContainer: {
    gap: Spacing.md,
  },
  placeCard: {
    width: 110,
    gap: Spacing.xs,
    position: 'relative',
  },
  placeImage: {
    width: 110,
    height: 110,
    borderRadius: BorderRadius.md,
  },
  deleteBtn: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeName: {
    fontSize: FontSize.xs + 1,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: 2,
  },

  // Individual Card Sections
  cardSection: {
    backgroundColor: Colors.white,
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    marginHorizontal: Spacing.lg,
    marginTop: Spacing.md,
    ...Shadow.card,
    gap: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.separator,
  },
  cardSectionTitle: {
    fontSize: FontSize.sm + 1,
    fontWeight: '700',
    color: Colors.textPrimary,
  },

  // Needs 2x2 Grid
  needsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  needCard: {
    width: '48%',
    backgroundColor: '#F0F6FF',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  needCardChecked: {
    borderColor: '#BFDBFE',
  },
  needCardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  needCardText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#0F172A',
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: '#0066CC',
    borderColor: '#0066CC',
  },

  // Styles Wrap
  stylesWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  styleChip: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  styleChipActive: {
    backgroundColor: '#0066CC',
    borderColor: '#0066CC',
  },
  styleChipText: {
    fontSize: 13,
    color: '#334155',
    fontWeight: '500',
  },
  styleChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },

  budgetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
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
