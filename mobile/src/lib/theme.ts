// WeGo Design System — Color Tokens & Typography
export const Colors = {
  navy: '#001B2B',
  blue700: '#003055',
  blue600: '#00467F',
  blue500: '#0060A9',
  blue400: '#3079BE',
  blue300: '#729CEB',
  blue200: '#BBCEE9',
  blue100: '#CAD8EF',
  blue50: '#DCE7F4',
  background: '#EFF6FF',
  white: '#FFFFFF',
  black: '#000000',
  // Text
  textPrimary: '#001B2B',
  textMuted: '#526B84',
  textWhite: '#FFFFFF',
  // UI
  inputBorder: '#CAD8EF',
  inputBg: '#F5F9FF',
  separator: '#DCE7F4',
  error: '#DC2626',
  success: '#16A34A',
  // Overlays
  overlayDark: 'rgba(0,0,0,0.45)',
  overlayGradientStart: 'rgba(0,27,43,0)',
  overlayGradientEnd: 'rgba(0,27,43,0.92)',
};

export const Gradients = {
  splash: [Colors.navy, Colors.blue600, Colors.blue100] as const,
  button: [Colors.blue500, Colors.blue400] as const,
  aiPower: ['#3079BE', '#9333EA'] as const,
  overlay: [Colors.overlayGradientStart, Colors.overlayGradientEnd] as const,
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
  xxxl: 64,
};

export const BorderRadius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 999,
};

export const FontSize = {
  xs: 12,
  sm: 13,
  base: 15,
  md: 17,
  lg: 20,
  xl: 26,
  xxl: 32,
};

export const Shadow = {
  card: {
    shadowColor: Colors.blue500,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 5,
  },
  button: {
    shadowColor: Colors.blue600,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 8,
  },
};
