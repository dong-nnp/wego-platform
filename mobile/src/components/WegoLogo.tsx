import { useAppStyles, useAppTheme } from '@/lib/theme-provider';
import { Image, ImageStyle, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

interface WegoLogoProps {
  /** 'white' for dark backgrounds, 'blue' for default/light backgrounds, 'brand' for official brand colors */
  variant?: 'white' | 'blue' | 'brand';
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'splash';
  style?: StyleProp<ViewStyle>;
  imageStyle?: StyleProp<ImageStyle>;
}

const SIZES = {
  sm: { height: 22, width: 65 },
  md: { height: 28, width: 82 },
  lg: { height: 40, width: 118 },
  xl: { height: 54, width: 159 },
  splash: { height: 75, width: 200 },
};

export function WegoLogo({ variant = 'blue', size = 'md', style, imageStyle }: WegoLogoProps) {
  const styles = useAppStyles(baseStyles);

  const { mode } = useAppTheme();
  const resolvedVariant = mode === 'dark' && variant === 'blue' ? 'white' : variant;
  const dimensions = SIZES[size] || SIZES.md;
  const source =
    resolvedVariant === 'brand'
      ? require('../../assets/images/wego-logo-brand.png')
      : resolvedVariant === 'white'
        ? require('../../assets/images/wego-logo-white.png')
        : require('../../assets/images/wego-logo.png');

  return (
    <View style={[styles.container, style]}>
      <Image
        source={source}
        style={[
          {
            width: dimensions.width,
            height: dimensions.height,
          },
          imageStyle,
        ]}
        resizeMode="contain"
      />
    </View>
  );
}

const baseStyles = StyleSheet.create({
  container: {
    justifyContent: 'center',
    alignItems: 'center',
  },
});
