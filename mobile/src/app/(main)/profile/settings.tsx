import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ProfileScreenHeader, ProfileSettings } from '@/features/profile/components';
import { Colors } from '@/lib/theme';

export default function SettingsScreen() {
  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <ProfileScreenHeader title="Cài đặt" />
      <ProfileSettings />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Colors.background, width: '100%', height: '100%' },
});
