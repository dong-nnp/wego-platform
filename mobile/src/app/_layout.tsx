import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '@/lib/auth-store';
import { ToastProvider } from '@/components/ui/Toast';
import { AppThemeProvider, useAppTheme } from '@/lib/theme-provider';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppThemeProvider>
        <AppContent />
      </AppThemeProvider>
    </SafeAreaProvider>
  );
}

function AppContent() {
  const { mode, colors } = useAppTheme();
  const baseTheme = mode === 'dark' ? DarkTheme : DefaultTheme;
  const appTheme = {
    ...baseTheme,
    colors: {
      ...baseTheme.colors,
      primary: colors.blue500,
      background: colors.background,
      card: colors.white,
      text: colors.textPrimary,
      border: colors.separator,
    },
  };
  return (
    <AuthProvider>
      <ToastProvider>
        <ThemeProvider value={appTheme}>
          <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
          <Stack
            screenOptions={{
              headerShown: false,
              statusBarStyle: mode === 'dark' ? 'light' : 'dark',
              contentStyle: { backgroundColor: colors.background },
            }}
          />
        </ThemeProvider>
      </ToastProvider>
    </AuthProvider>
  );
}
