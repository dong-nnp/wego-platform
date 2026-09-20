import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ProfileTopBar, SavedPlacesList } from '@/features/profile/components';
import { Colors, Shadow, Spacing } from '@/lib/theme';

export default function SavedPlacesScreen() {
  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <ProfileTopBar />
      <SavedPlacesList />
      <Pressable accessibilityLabel="Thêm địa điểm" accessibilityRole="button" style={styles.fab}>
        <Ionicons name="location-outline" size={24} color={Colors.white} />
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F8F9FF' },
  fab: {
    position: 'absolute',
    right: Spacing.lg,
    bottom: Spacing.lg,
    width: 56,
    height: 56,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.blue600,
    ...Shadow.button,
  },
});
