import { router } from '@/lib/navigation';
import { useState } from 'react';
import { Alert, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EditProfileForm, ProfileScreenHeader } from '@/features/profile/components';
import { Colors } from '@/lib/theme';
import { useAuth } from '@/lib/auth-store';
import { usersApi } from '@/features/profile/api/users.api';
import { getFriendlyErrorMessage } from '@/lib/api-client';

export default function EditProfileScreen() {
  const { user, updateUser } = useAuth();
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [bio, setBio] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSave = async () => {
    setError('');
    const trimmedName = fullName.trim();
    if (!trimmedName) {
      setError('Họ và tên không được để trống');
      return;
    }

    setSaving(true);
    try {
      const updated = await usersApi.updateMyProfile({
        fullName: trimmedName,
      });
      updateUser({ fullName: updated.fullName });
      Alert.alert('Thành công', 'Thông tin hồ sơ đã được cập nhật thành công.', [
        { text: 'OK', onPress: () => router.back() },
      ]);
    } catch (err) {
      setError(getFriendlyErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <ProfileScreenHeader
        title="Chỉnh sửa hồ sơ"
        actionLabel={saving ? 'Đang lưu...' : 'Lưu'}
        onAction={handleSave}
      />
      <EditProfileForm
        fullName={fullName}
        setFullName={setFullName}
        bio={bio}
        setBio={setBio}
        avatarUrl={user?.avatarUrl}
        saving={saving}
        error={error}
        onSave={handleSave}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Colors.background, width: '100%', height: '100%' },
});
