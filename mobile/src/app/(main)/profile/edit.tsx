import { router } from '@/lib/navigation';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EditProfileForm, ProfileScreenHeader } from '@/features/profile/components';
import { Colors } from '@/lib/theme';
import { useAuth } from '@/lib/auth-store';
import { usersApi } from '@/features/profile/api/users.api';
import { getFriendlyErrorMessage } from '@/lib/api-client';
import type { TopDestinationResponse } from '@/lib/types/api.types';

export default function EditProfileScreen() {
  const { user, updateUser } = useAuth();
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [bio, setBio] = useState('');
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);
  const [travelStyle, setTravelStyle] = useState('backpacking');
  const [topDestination, setTopDestination] = useState<TopDestinationResponse | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let isMounted = true;

    async function loadData() {
      try {
        const [profileData, topDestData] = await Promise.allSettled([
          usersApi.getMyProfile(),
          usersApi.getTopDestination(),
        ]);

        if (!isMounted) return;

        if (profileData.status === 'fulfilled') {
          const p = profileData.value;
          if (p.fullName) setFullName(p.fullName);
          if (p.interests && p.interests.length > 0) {
            setSelectedInterests(p.interests);
          }
          if (p.travelStyles && p.travelStyles.length > 0) {
            setTravelStyle(p.travelStyles[0]);
          }
        }

        if (topDestData.status === 'fulfilled') {
          setTopDestination(topDestData.value);
        }
      } catch {
        // silent fail on load
      }
    }

    loadData();

    return () => {
      isMounted = false;
    };
  }, []);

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
        interests: selectedInterests,
        travelStyles: travelStyle ? [travelStyle] : [],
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
        selectedInterests={selectedInterests}
        setSelectedInterests={setSelectedInterests}
        travelStyle={travelStyle}
        setTravelStyle={setTravelStyle}
        topDestination={topDestination}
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

