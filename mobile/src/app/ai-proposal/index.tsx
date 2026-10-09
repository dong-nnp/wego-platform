import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import { useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { router } from '@/lib/navigation';

export default function AiProposalScreen() {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  const params = useLocalSearchParams();

  useEffect(() => {
    router.replace({
      pathname: '/trip-plan-detail' as any,
      params,
    });
  }, [params]);

  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color={themeColor('#0060A9')} />
    </View>
  );
}

const baseStyles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
  },
});
