import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { hasSeenOnboarding, getAuthToken } from '@/lib/storage';
import { Colors } from '@/lib/theme';

type AppRoute = '/(onboarding)/splash' | '/(auth)/login' | '/(main)/home';

export default function IndexScreen() {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  const [route, setRoute] = useState<AppRoute | null>(null);

  useEffect(() => {
    async function decideRoute() {
      // Force reset onboarding done flag once for testing this version
      const resetKey = '@wego/onboarding_reset_v1.0.1';
      try {
        const hasReset = await AsyncStorage.getItem(resetKey);
        if (!hasReset) {
          await AsyncStorage.removeItem('@wego/onboarding_done');
          await AsyncStorage.setItem(resetKey, 'true');
        }
      } catch {
        // silent fail
      }

      const [onboardingDone, token] = await Promise.all([hasSeenOnboarding(), getAuthToken()]);

      if (!onboardingDone) {
        setRoute('/(onboarding)/splash');
      } else if (token) {
        setRoute('/(main)/home');
      } else {
        setRoute('/(auth)/login');
      }
    }
    decideRoute();
  }, []);

  // Show loading while deciding route
  if (!route) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={themeColor(Colors.blue500)} size="large" />
      </View>
    );
  }

  return <Redirect href={route} />;
}

const baseStyles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.background,
  },
});
