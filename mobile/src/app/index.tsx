import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { hasSeenOnboarding, getAuthToken } from '@/lib/storage';
import { Colors } from '@/lib/theme';

type AppRoute =
  | '/(onboarding)/splash'
  | '/(auth)/login'
  | '/(main)/home';

export default function IndexScreen() {
  const [route, setRoute] = useState<AppRoute | null>(null);

  useEffect(() => {
    async function decideRoute() {
      const [onboardingDone, token] = await Promise.all([
        hasSeenOnboarding(),
        getAuthToken(),
      ]);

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
        <ActivityIndicator color={Colors.blue500} size="large" />
      </View>
    );
  }

  return <Redirect href={route} />;
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.background,
  },
});
