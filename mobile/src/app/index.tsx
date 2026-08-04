import { useCallback, useEffect, useState } from 'react';

import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { apiFetch } from '@/lib/api-client';
import { env } from '@/lib/env';

interface Liveness {
  status: string;
  environment: string;
  uptimeSeconds: number;
}

type ConnectionState =
  | { kind: 'loading' }
  | { kind: 'connected'; health: Liveness }
  | { kind: 'failed'; reason: string };

export default function HomeScreen() {
  const [state, setState] = useState<ConnectionState>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);

  // setState nằm trong callback của promise chứ không phải trong thân effect —
  // React Compiler cấm setState đồng bộ ngay trong effect.
  // `cancelled` chặn cập nhật state sau khi màn hình đã unmount.
  useEffect(() => {
    let cancelled = false;

    apiFetch<Liveness>('/health')
      .then((health) => {
        if (!cancelled) setState({ kind: 'connected', health });
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setState({
            kind: 'failed',
            reason: error instanceof Error ? error.message : 'Unknown error',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setState({ kind: 'loading' });
    setAttempt((n) => n + 1);
  }, []);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.content}>
        <Text style={styles.title}>WeGo</Text>
        <Text style={styles.subtitle}>Sửa file src/app/index.tsx để bắt đầu.</Text>

        <View style={styles.card}>
          <Text style={styles.cardLabel}>KẾT NỐI API</Text>

          {state.kind === 'loading' && <ActivityIndicator style={styles.spinner} />}

          {state.kind === 'connected' && (
            <>
              <Text style={styles.statusOk}>● Đã kết nối</Text>
              <Text style={styles.detail}>environment: {state.health.environment}</Text>
              <Text style={styles.detail}>uptime: {state.health.uptimeSeconds}s</Text>
            </>
          )}

          {state.kind === 'failed' && (
            <>
              <Text style={styles.statusFail}>● Không kết nối được</Text>
              <Text style={styles.detail}>{state.reason}</Text>
              <Text style={styles.hint}>
                Chạy `npm run dev:api` ở root. Nếu test trên máy thật, đổi EXPO_PUBLIC_API_URL thành
                IP LAN của máy dev.
              </Text>
            </>
          )}

          <Text style={styles.detail}>{env.apiUrl}</Text>

          <Pressable style={styles.button} onPress={retry}>
            <Text style={styles.buttonText}>Thử lại</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: { flex: 1, justifyContent: 'center', paddingHorizontal: 24, gap: 8 },
  title: { fontSize: 32, fontWeight: '600' },
  subtitle: { fontSize: 15, opacity: 0.6, marginBottom: 24 },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#8888',
    borderRadius: 12,
    padding: 20,
    gap: 6,
  },
  cardLabel: { fontSize: 12, letterSpacing: 1, opacity: 0.5, marginBottom: 6 },
  spinner: { alignSelf: 'flex-start' },
  statusOk: { fontSize: 18, color: '#16a34a' },
  statusFail: { fontSize: 18, color: '#dc2626' },
  detail: { fontSize: 13, opacity: 0.7, fontVariant: ['tabular-nums'] },
  hint: { fontSize: 13, opacity: 0.7, marginTop: 8 },
  button: {
    marginTop: 16,
    alignSelf: 'flex-start',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#208AEF',
  },
  buttonText: { color: '#fff', fontWeight: '600' },
});
