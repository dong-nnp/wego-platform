import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
/* eslint-disable react-hooks/immutability */
import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { BorderRadius, Colors, FontSize, Shadow, Spacing } from '@/lib/theme';

type SocialProvider = 'google';

interface SocialButtonProps {
  provider: SocialProvider;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
}

const PROVIDER_CONFIG = {
  google: {
    label: 'Google',
    iconName: 'logo-google' as const,
  },
};

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function SocialButton({
  provider,
  onPress,
  loading = false,
  disabled = false,
}: SocialButtonProps) {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  const config = PROVIDER_CONFIG[provider];
  const scale = useSharedValue(1);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <AnimatedPressable
      style={[styles.button, animStyle]}
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={config.label}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      onPressIn={() => {
        scale.value = withSpring(0.96);
      }}
      onPressOut={() => {
        scale.value = withSpring(1);
      }}
    >
      <View style={styles.iconCircle}>
        {loading ? (
          <ActivityIndicator size="small" color={themeColor(Colors.blue500)} />
        ) : (
          <Ionicons name={config.iconName} size={18} color={themeColor('#1E293B')} />
        )}
      </View>
      <Text style={styles.label}>{config.label}</Text>
    </AnimatedPressable>
  );
}

const baseStyles = StyleSheet.create({
  button: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    height: 50,
    borderRadius: BorderRadius.md,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    backgroundColor: Colors.white,
    ...Shadow.card,
  },
  iconCircle: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: FontSize.base,
    fontWeight: '600',
    color: '#1E293B',
  },
});
