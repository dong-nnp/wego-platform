/* eslint-disable react-hooks/immutability */
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { BorderRadius, Colors, FontSize, Shadow, Spacing } from '@/lib/theme';

type SocialProvider = 'google' | 'facebook';

interface SocialButtonProps {
  provider: SocialProvider;
  onPress: () => void;
}

const PROVIDER_CONFIG = {
  google: {
    label: 'Google',
    iconName: 'logo-google' as const,
  },
  facebook: {
    label: 'Facebook',
    iconName: 'logo-facebook' as const,
  },
};

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function SocialButton({ provider, onPress }: SocialButtonProps) {
  const config = PROVIDER_CONFIG[provider];
  const scale = useSharedValue(1);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <AnimatedPressable
      style={[styles.button, animStyle]}
      onPress={onPress}
      onPressIn={() => {
        scale.value = withSpring(0.96);
      }}
      onPressOut={() => {
        scale.value = withSpring(1);
      }}
    >
      <View style={styles.iconCircle}>
        <Ionicons name={config.iconName} size={18} color="#1E293B" />
      </View>
      <Text style={styles.label}>{config.label}</Text>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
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
