import { Colors } from './theme';

export type ThemeMode = 'light' | 'dark';
export type ColorRole = 'foreground' | 'background' | 'border';

export const DarkColors = {
  ...Colors,
  background: '#0B1422',
  white: '#162334',
  textPrimary: '#EDF4FF',
  textMuted: '#A8BAD0',
  inputBg: '#1A2B40',
  inputBorder: '#344B65',
  separator: '#2C4057',
};

// Adapt the existing design palette by its role. White labels on photos/buttons
// and saturated brand backgrounds remain unchanged in both themes.
export function resolveThemeColor(value: string, role: ColorRole, mode: ThemeMode): string {
  if (mode === 'light') return value;
  const normalized = value.trim().toUpperCase();
  if (normalized === Colors.background) return DarkColors.background;
  if (role === 'background' && (normalized === '#FFF' || normalized === '#FFFFFF')) {
    return DarkColors.white;
  }
  if (role === 'foreground' && (normalized === '#FFF' || normalized === '#FFFFFF')) {
    return value;
  }
  const hex = /^#([\dA-F]{6})$/.exec(normalized);
  if (!hex) {
    // Translucent white headers and cards also need a dark surface.
    const whiteOverlay =
      /^rgba\(\s*(?:24[5-9]|25[0-5])\s*,\s*(?:24[5-9]|25[0-5])\s*,\s*(?:24[5-9]|25[0-5])\s*,\s*([\d.]+)\s*\)$/i.exec(
        value,
      );
    return role === 'background' && whiteOverlay && Number(whiteOverlay[1]) >= 0.6
      ? `rgba(22,35,52,${whiteOverlay[1]})`
      : value;
  }
  const rgb = [0, 2, 4].map((offset) => parseInt(hex[1].slice(offset, offset + 2), 16));
  const [r, g, b] = rgb;
  const brightness = r * 0.299 + g * 0.587 + b * 0.114;
  const saturation = Math.max(...rgb) - Math.min(...rgb);
  if (role === 'border') {
    return brightness > 160 ? DarkColors.inputBorder : value;
  }
  if (role === 'background') {
    if (brightness < 170) return value;
    // Keep pastel status/category surfaces tinted, with readable light labels.
    return saturation < 25 ? DarkColors.white : toHex(rgb.map((channel) => channel * 0.16 + 16));
  }
  if (saturation < 65 || (b >= r && b >= g && brightness < 55)) {
    return brightness < 90 ? DarkColors.textPrimary : DarkColors.textMuted;
  }
  return brightness < 170 ? toHex(rgb.map((channel) => channel * 0.48 + 132)) : value;
}

function toHex(rgb: number[]): string {
  return `#${rgb.map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('')}`;
}
