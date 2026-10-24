import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router as expoRouter, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { WebView } from 'react-native-webview';
import { paymentsApi } from '@/features/payments/api/payments.api';
import type { PaymentResponse } from '@/lib/types/api.types';
import {
  formatPaymentDeadline,
  isPaymentReturnUrl,
  parsePaymentId,
} from '@/lib/payment-navigation';
import { router } from '@/lib/navigation';
import { useAppStyles } from '@/lib/theme-provider';
import { Colors, Spacing } from '@/lib/theme';

export default function PaymentCheckoutScreen() {
  const { paymentId: rawPaymentId } = useLocalSearchParams<{ paymentId?: string }>();
  const paymentId = parsePaymentId(rawPaymentId);
  const styles = useAppStyles(baseStyles);
  const [payment, setPayment] = useState<PaymentResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const webView = useRef<WebView<object>>(null);
  const returning = useRef(false);

  const showResult = useCallback(() => {
    if (!paymentId || returning.current) return;
    returning.current = true;
    // A completed order can be detected immediately after entering this screen.
    // Do not let the user-tap navigation debounce swallow this automatic return.
    expoRouter.replace({ pathname: '/payment-result', params: { paymentId: String(paymentId) } });
  }, [paymentId]);

  useFocusEffect(
    useCallback(() => {
      returning.current = false;
      if (!paymentId) {
        setError('Không tìm thấy thông tin đơn hàng.');
        return;
      }
      let active = true;
      let busy = false;
      let completed = false;
      const check = async () => {
        if (!active || busy || completed || AppState.currentState === 'background') return;
        busy = true;
        try {
          const latest = await paymentsApi.getPayment(paymentId);
          if (!active) return;
          setPayment(latest);
          if (latest.status !== 'PENDING') {
            completed = true;
            showResult();
          }
        } catch {
          if (active) setError('Chưa kiểm tra được giao dịch. Bạn có thể kiểm tra lại kết quả.');
        } finally {
          busy = false;
        }
      };
      void check();
      let checkCount = 0;
      const MAX_CHECK_COUNT = 24;
      const timer = setInterval(() => {
        checkCount++;
        if (checkCount > MAX_CHECK_COUNT) {
          return;
        }
        void check();
      }, 5000);
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') {
          checkCount = 0;
          void check();
        }
      });
      return () => {
        active = false;
        clearInterval(timer);
        subscription.remove();
      };
    }, [paymentId, showResult]),
  );

  useEffect(() => {
    if (!payment?.expiresAt || payment.status !== 'PENDING') return;
    const deadline = Date.parse(payment.expiresAt);
    if (!Number.isFinite(deadline)) return;
    const timer = setTimeout(
      showResult,
      Math.max(0, Math.min(deadline - Date.now(), 2_147_483_647)),
    );
    return () => clearTimeout(timer);
  }, [payment?.expiresAt, payment?.status, showResult]);

  const handleNavigation = (url: string): boolean => {
    if (returning.current) return false;
    if (
      payment &&
      isPaymentReturnUrl(url, payment.transactionCode, [payment.returnUrl, payment.cancelUrl])
    ) {
      showResult();
      webView.current?.stopLoading();
      return false;
    }
    if (!/^https?:\/\//i.test(url) && url !== 'about:blank') {
      void Linking.openURL(url).catch(() =>
        setError('Không mở được ứng dụng ngân hàng. Vui lòng dùng mã QR hoặc chuyển khoản.'),
      );
      return false;
    }
    return true;
  };

  const openBrowser = async () => {
    if (!payment?.checkoutUrl) return;
    try {
      await Linking.openURL(payment.checkoutUrl);
    } catch {
      setError('Không mở được trang thanh toán. Vui lòng thử lại.');
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" onPress={() => router.back()}>
          <Text style={styles.link}>Quay lại</Text>
        </Pressable>
        <Text style={styles.title}>Thanh toán PayOS</Text>
      </View>
      <View style={styles.body}>
        {!payment && !error ? <ActivityIndicator size="large" /> : null}
        {payment?.checkoutUrl && Platform.OS !== 'web' ? (
          <WebView<object>
            ref={webView}
            source={{ uri: payment.checkoutUrl }}
            style={styles.webView}
            originWhitelist={['*']}
            startInLoadingState
            onShouldStartLoadWithRequest={(request) => handleNavigation(request.url)}
            onNavigationStateChange={(state) => {
              if (
                payment &&
                isPaymentReturnUrl(state.url, payment.transactionCode, [
                  payment.returnUrl,
                  payment.cancelUrl,
                ])
              ) {
                showResult();
                webView.current?.stopLoading();
              }
            }}
            onError={(event) => {
              if (returning.current) return;
              if (
                payment &&
                isPaymentReturnUrl(event.nativeEvent.url, payment.transactionCode, [
                  payment.returnUrl,
                  payment.cancelUrl,
                ])
              ) {
                showResult();
                return;
              }
              setError(
                'Trang thanh toán chưa tải được. Bạn có thể mở trong trình duyệt hoặc kiểm tra kết quả.',
              );
            }}
            onOpenWindow={(event) => {
              handleNavigation(event.nativeEvent.targetUrl) &&
                void Linking.openURL(event.nativeEvent.targetUrl).catch(() =>
                  setError('Không mở được liên kết thanh toán.'),
                );
            }}
          />
        ) : null}
        {Platform.OS === 'web' ? (
          <Text style={styles.message}>
            Mở trang PayOS để chuyển khoản. Giữ màn hình này để nhận kết quả tự động.
          </Text>
        ) : null}
      </View>
      <View style={styles.footer}>
        {formatPaymentDeadline(payment?.expiresAt) ? (
          <Text style={styles.message}>
            Hạn thanh toán: {formatPaymentDeadline(payment?.expiresAt)}. Thoát màn hình không hủy
            đơn.
          </Text>
        ) : null}
        {error ? <Text style={styles.message}>{error}</Text> : null}
        <Pressable accessibilityRole="button" style={styles.button} onPress={showResult}>
          <Text style={styles.buttonText}>Tôi đã thanh toán / Kiểm tra kết quả</Text>
        </Pressable>
        {payment?.checkoutUrl ? (
          <Pressable accessibilityRole="button" onPress={openBrowser}>
            <Text style={styles.link}>Mở PayOS trong trình duyệt</Text>
          </Pressable>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  header: { padding: Spacing.md, gap: Spacing.sm },
  title: { fontSize: 20, fontWeight: '700', color: Colors.textPrimary },
  body: { flex: 1, justifyContent: 'center' },
  webView: { flex: 1 },
  footer: { padding: Spacing.md, gap: Spacing.sm },
  message: { color: Colors.textMuted, textAlign: 'center', paddingHorizontal: Spacing.md },
  link: { color: Colors.blue500, textAlign: 'center', paddingVertical: 8 },
  button: { backgroundColor: Colors.blue500, borderRadius: 12, padding: Spacing.md },
  buttonText: { color: '#FFFFFF', textAlign: 'center', fontWeight: '700' },
});
