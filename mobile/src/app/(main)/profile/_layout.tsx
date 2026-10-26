import { useThemeColor } from '@/lib/theme-provider';
import { Stack } from 'expo-router';
import { Colors } from '@/lib/theme';

export default function ProfileLayout() {
  const themeColor = useThemeColor();

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: themeColor(Colors.background, 'background'), flex: 1 },
      }}
    />
  );
}
