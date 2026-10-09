import { useThemeColor } from '@/lib/theme-provider';
import { useEffect } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { router } from '@/lib/navigation';
import { ActivityIndicator, View } from 'react-native';
import { Colors } from '@/lib/theme';

/**
 * Màn hình redirect sang /place-detail để tránh trùng lặp code và đảm bảo nhất quán UI
 */
export default function RestaurantDetailRedirect() {
  const themeColor = useThemeColor();

  const params = useLocalSearchParams<{
    id?: string;
    placeId?: string;
    googlePlaceId?: string;
    name?: string;
  }>();

  useEffect(() => {
    const id = params.googlePlaceId || params.id || params.placeId || '';
    if (id) {
      router.replace({
        pathname: '/place-detail',
        params: { id, name: params.name },
      });
    } else {
      router.replace('/(main)/home' as any);
    }
  }, [params]);

  return (
    <View
      style={{
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: themeColor('#FFFFFF', 'background'),
      }}
    >
      <ActivityIndicator size="small" color={themeColor(Colors.blue600)} />
    </View>
  );
}
