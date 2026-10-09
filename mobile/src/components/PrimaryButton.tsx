import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
/* eslint-disable react-hooks/immutability */
import { LinearGradient } from 'expo-linear-gradient';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { BorderRadius, Colors, FontSize, Gradients, Shadow, Spacing } from '@/lib/theme';

interface PrimaryButtonProps {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'gradient' | 'outline' | 'ghost';
  fullWidth?: boolean;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function PrimaryButton({
  label,
  onPress,
  loading = false,
  disabled = false,
  variant = 'gradient',
  fullWidth = true,
}: PrimaryButtonProps) {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = () => {
    scale.value = withSpring(0.96, { damping: 15 });
  };

  const handlePressOut = () => {
    scale.value = withSpring(1, { damping: 15 });
  };

  const isDisabled = disabled || loading;

  if (variant === 'outline') {
    return (
      <AnimatedPressable
        style={[
          styles.base,
          styles.outline,
          fullWidth && styles.fullWidth,
          isDisabled && styles.disabled,
          animatedStyle,
        ]}
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={isDisabled}
      >
        {loading ? (
          <ActivityIndicator color={themeColor(Colors.blue500)} size="small" />
        ) : (
          <Text style={styles.outlineLabel}>{label}</Text>
        )}
      </AnimatedPressable>
    );
  }

  if (variant === 'ghost') {
    return (
      <AnimatedPressable
        style={[styles.base, fullWidth && styles.fullWidth, animatedStyle]}
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={isDisabled}
      >
        <Text style={styles.ghostLabel}>{label}</Text>
      </AnimatedPressable>
    );
  }

  return (
    <AnimatedPressable
      style={[fullWidth && styles.fullWidth, isDisabled && styles.disabled, animatedStyle]}
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={isDisabled}
    >
      <LinearGradient
        colors={Gradients.button}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={[styles.base, styles.gradient, Shadow.button]}
      >
        {loading ? (
          <ActivityIndicator color={themeColor(Colors.white)} size="small" />
        ) : (
          <Text style={styles.gradientLabel}>{label}</Text>
        )}
      </LinearGradient>
    </AnimatedPressable>
  );
}

const baseStyles = StyleSheet.create({
  base: {
    height: 52,
    borderRadius: BorderRadius.full,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
  },
  gradient: {
    // handled by LinearGradient
  },
  outline: {
    borderWidth: 1.5,
    borderColor: Colors.blue300,
    backgroundColor: 'transparent',
  },
  fullWidth: {
    width: '100%',
  },
  disabled: {
    opacity: 0.5,
  },
  gradientLabel: {
    color: Colors.white,
    fontSize: FontSize.md,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  outlineLabel: {
    color: Colors.blue500,
    fontSize: FontSize.md,
    fontWeight: '600',
  },
  ghostLabel: {
    color: Colors.textMuted,
    fontSize: FontSize.base,
    fontWeight: '500',
  },
});
