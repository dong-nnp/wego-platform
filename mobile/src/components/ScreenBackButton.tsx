import { Ionicons } from '@expo/vector-icons';
import type { Href } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';
import { router } from '@/lib/navigation';

interface ScreenBackButtonProps {
  fallbackHref?: Href;
  onPress?: () => void;
}

export function ScreenBackButton({ fallbackHref, onPress }: ScreenBackButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Quay lại"
      hitSlop={6}
      onPress={onPress ?? (() => router.back(fallbackHref))}
      style={styles.button}
    >
      <Ionicons name="arrow-back" size={24} color="#0058A8" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
