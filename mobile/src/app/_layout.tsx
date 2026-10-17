import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '@/lib/auth-store';
import { ToastProvider } from '@/components/ui/Toast';
import { AppThemeProvider } from '@/lib/theme-provider';
import { Colors } from '@/lib/theme';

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
  const appTheme = {
    ...DefaultTheme,
    colors: {
      ...DefaultTheme.colors,
      primary: Colors.blue500,
      background: Colors.background,
      card: Colors.white,
      text: Colors.textPrimary,
      border: Colors.separator,
    },
  };
  return (
    <AuthProvider>
      <ToastProvider>
        <ThemeProvider value={appTheme}>
          <StatusBar style="dark" />
          <Stack
            screenOptions={{
              headerShown: false,
              statusBarStyle: 'dark',
              contentStyle: { backgroundColor: Colors.background },
            }}
          />
        </ThemeProvider>
      </ToastProvider>
    </AuthProvider>
  );
}
