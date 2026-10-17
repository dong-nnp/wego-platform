import { useAppStyles } from '@/lib/theme-provider';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { BorderRadius, Colors, Spacing } from '@/lib/theme';

interface DotIndicatorProps {
  total: number;
  current: number;
  /** 'white' for dark backgrounds, 'blue' for light */
  variant?: 'white' | 'blue';
}

export function DotIndicator({ total, current, variant = 'white' }: DotIndicatorProps) {
  const styles = useAppStyles(baseStyles);

  const activeColor = variant === 'white' ? Colors.white : Colors.blue500;
  const inactiveColor = variant === 'white' ? 'rgba(255,255,255,0.35)' : Colors.blue200;

  return (
    <View style={styles.row}>
      {Array.from({ length: total }).map((_, i) => (
        <Dot
          key={i}
          active={i === current}
          activeColor={activeColor}
          inactiveColor={inactiveColor}
        />
      ))}
    </View>
  );
}

function Dot({
  active,
  activeColor,
  inactiveColor,
}: {
  active: boolean;
  activeColor: string;
  inactiveColor: string;
}) {
  const styles = useAppStyles(baseStyles);

  const animStyle = useAnimatedStyle(() => ({
    width: withSpring(active ? 24 : 8, { damping: 15 }),
    backgroundColor: active ? activeColor : inactiveColor,
  }));

  return <Animated.View style={[styles.dot, animStyle]} />;
}

const baseStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  dot: {
    height: 8,
    borderRadius: BorderRadius.full,
  },
});
