import { useAppStyles } from '@/lib/theme-provider';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ProfileOverview } from '@/features/profile/components';
import { Colors } from '@/lib/theme';

export default function ProfileScreen() {
  const styles = useAppStyles(baseStyles);

  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <ProfileOverview />
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
    width: '100%',
    height: '100%',
  },
});
