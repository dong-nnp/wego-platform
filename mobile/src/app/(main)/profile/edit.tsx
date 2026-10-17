import { useAppStyles } from '@/lib/theme-provider';
import { router } from '@/lib/navigation';
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { toast } from '@/components/ui/Toast';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EditProfileForm, ProfileScreenHeader } from '@/features/profile/components';
import { Colors } from '@/lib/theme';
import { useAuth } from '@/lib/auth-store';
import { usersApi } from '@/features/profile/api/users.api';
import { getFriendlyErrorMessage } from '@/lib/api-client';
import type { TopDestinationResponse } from '@/lib/types/api.types';

export default function EditProfileScreen() {
  const styles = useAppStyles(baseStyles);

  const { user, updateUser } = useAuth();
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(user?.avatarUrl || null);
  const [bio, setBio] = useState('');
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);
  const [travelStyle, setTravelStyle] = useState('backpacking');
  const [topDestination, setTopDestination] = useState<TopDestinationResponse | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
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
          if (p.avatarUrl !== undefined) setAvatarUrl(p.avatarUrl);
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
    if (saving || uploadingAvatar) return;
    setError('');
    const trimmedName = fullName.trim();
    if (!trimmedName) {
      const msg = 'Họ và tên không được để trống';
      setError(msg);
      toast.warning(msg);
      return;
    }

    setSaving(true);
    try {
      const updated = await usersApi.updateMyProfile({
        fullName: trimmedName,
        avatarUrl,
        interests: selectedInterests,
        travelStyles: travelStyle ? [travelStyle] : [],
      });
      const resolvedAvatar = updated.avatarUrl !== undefined ? updated.avatarUrl : avatarUrl;
      updateUser({
        fullName: updated.fullName,
        avatarUrl: resolvedAvatar,
      });
      toast.success('Thông tin hồ sơ đã được cập nhật thành công.');
      router.back();
    } catch (err) {
      const msg = getFriendlyErrorMessage(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <ProfileScreenHeader
        title="Chỉnh sửa hồ sơ"
        actionLabel={uploadingAvatar ? 'Đang tải ảnh...' : saving ? 'Đang lưu...' : 'Lưu'}
        onAction={handleSave}
      />
      <EditProfileForm
        fullName={fullName}
        setFullName={setFullName}
        bio={bio}
        setBio={setBio}
        avatarUrl={avatarUrl}
        setAvatarUrl={setAvatarUrl}
        selectedInterests={selectedInterests}
        setSelectedInterests={setSelectedInterests}
        travelStyle={travelStyle}
        setTravelStyle={setTravelStyle}
        topDestination={topDestination}
        saving={saving || uploadingAvatar}
        onAvatarUploadChange={setUploadingAvatar}
        error={error}
        onSave={handleSave}
      />
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Colors.background, width: '100%', height: '100%' },
});
