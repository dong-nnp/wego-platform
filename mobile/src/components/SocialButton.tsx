import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { BorderRadius, Colors, FontSize, Shadow, Spacing } from '@/lib/theme';

type SocialProvider = 'google' | 'facebook';

interface SocialButtonProps {
  provider: SocialProvider;
  onPress: () => void;
}

const PROVIDER_CONFIG = {
  google: {
    label: 'Google',
    color: '#EA4335',
    bg: '#FFF5F4',
    border: '#FBCCC9',
    icon: 'G',
  },
  facebook: {
    label: 'Facebook',
    color: '#1877F2',
    bg: '#F0F6FF',
    border: '#C3D9FD',
    icon: 'f',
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
      style={[
        styles.button,
        {
          backgroundColor: config.bg,
          borderColor: config.border,
        },
        animStyle,
      ]}
      onPress={onPress}
      onPressIn={() => { scale.value = withSpring(0.96); }}
      onPressOut={() => { scale.value = withSpring(1); }}
    >
      <View style={[styles.iconCircle, { backgroundColor: config.color }]}>
        <Text style={styles.iconText}>{config.icon}</Text>
      </View>
      <Text style={[styles.label, { color: config.color }]}>{config.label}</Text>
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
    ...Shadow.card,
  },
  iconCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconText: {
    color: Colors.white,
    fontWeight: '800',
    fontSize: FontSize.sm,
  },
  label: {
    fontSize: FontSize.base,
    fontWeight: '600',
  },
});
