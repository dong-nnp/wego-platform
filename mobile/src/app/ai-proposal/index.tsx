import { useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { router } from '@/lib/navigation';

export default function AiProposalScreen() {
  const params = useLocalSearchParams();

  useEffect(() => {
    router.replace({
      pathname: '/trip-plan-detail' as any,
      params,
    });
  }, [params]);

  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color="#0060A9" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
  },
});
