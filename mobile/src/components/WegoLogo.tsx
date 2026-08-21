import { StyleSheet, Text, View } from 'react-native';
import { Colors, FontSize } from '@/lib/theme';

interface WegoLogoProps {
  /** 'white' for dark backgrounds, 'blue' for light backgrounds */
  variant?: 'white' | 'blue';
  size?: 'sm' | 'md' | 'lg';
}

const SIZES = { sm: 22, md: 30, lg: 42 };

export function WegoLogo({ variant = 'blue', size = 'md' }: WegoLogoProps) {
  const fontSize = SIZES[size];
  const color = variant === 'white' ? Colors.white : Colors.blue500;

  return (
    <View style={styles.container}>
      <Text style={[styles.logo, { fontSize, color }]}>wego</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
  },
  logo: {
    fontWeight: '900',
    fontStyle: 'italic',
    letterSpacing: -1.5,
    includeFontPadding: false,
  },
});
