import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EditProfileForm, ProfileScreenHeader } from '@/features/profile/components';
import { Colors } from '@/lib/theme';

export default function EditProfileScreen() {
  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <ProfileScreenHeader title="Chỉnh sửa hồ sơ" actionLabel="Lưu" />
      <EditProfileForm />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Colors.background },
});
