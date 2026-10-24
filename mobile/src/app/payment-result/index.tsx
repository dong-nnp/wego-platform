import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { formatPaymentDeadline, parsePaymentId } from '@/lib/payment-navigation';
import { Ionicons } from '@expo/vector-icons';
import { router } from '@/lib/navigation';
import { useAuth } from '@/lib/auth-store';
import { paymentsApi } from '@/features/payments/api/payments.api';
import { usersApi } from '@/features/profile/api/users.api';
import type { PaymentResponse } from '@/lib/types/api.types';
import { BorderRadius, Colors, FontSize, Shadow, Spacing } from '@/lib/theme';

function formatVND(amount: number): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amount);
}

export default function PaymentResultScreen() {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  const { paymentId: rawPaymentId } = useLocalSearchParams<{ paymentId?: string }>();
  const paymentId = parsePaymentId(rawPaymentId);
  const { updateUser } = useAuth();

  const [loading, setLoading] = useState(true);
  const [payment, setPayment] = useState<PaymentResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [profileReady, setProfileReady] = useState(false);
  const active = useRef(false);
  const busy = useRef(false);
  const finished = useRef(false);
  const pollCountRef = useRef(0);
  const MAX_POLL_COUNT = 24; // 24 lần * 5s = 2 phút tối đa polling tự động

  const checkPayment = useCallback(
    async (showLoading = true) => {
      if (!active.current || busy.current || (finished.current && !showLoading)) return;
      if (!paymentId) {
        setErrorMsg('Không tìm thấy thông tin đơn hàng');
        setLoading(false);
        return;
      }
      busy.current = true;
      try {
        if (showLoading) setLoading(true);
        setErrorMsg(null);
        const res = showLoading
          ? await paymentsApi.syncPayment(paymentId)
          : await paymentsApi.getPayment(paymentId);
        if (!active.current) return;
        setPayment(res);
        if (res.status === 'SUCCESS') {
          try {
            const profile = await usersApi.getMyProfile();
            if (!active.current) return;
            updateUser({ remainingTrips: profile.remainingTrips });
            setProfileReady(true);
            finished.current = true;
          } catch {
            if (active.current)
              setErrorMsg(
                'Đang cập nhật lượt tạo chuyến đi. Vui lòng giữ màn hình này hoặc kiểm tra lại.',
              );
          }
        } else if (res.status !== 'PENDING') {
          finished.current = true;
        }
      } catch (err: unknown) {
        if (active.current)
          setErrorMsg(err instanceof Error ? err.message : 'Không thể kiểm tra giao dịch');
      } finally {
        busy.current = false;
        if (active.current) setLoading(false);
      }
    },
    [paymentId, updateUser],
  );

  useFocusEffect(
    useCallback(() => {
      active.current = true;
      finished.current = false;
      pollCountRef.current = 0;
      void checkPayment();

      const timer = setInterval(() => {
        if (AppState.currentState === 'background') return;
        pollCountRef.current++;
        // Tự động dừng polling nếu quá thời gian tối đa để tránh lãng phí request lên server
        if (pollCountRef.current > MAX_POLL_COUNT) {
          return;
        }
        void checkPayment(false);
      }, 5000);

      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') {
          pollCountRef.current = 0;
          void checkPayment(false);
        }
      });
      return () => {
        active.current = false;
        clearInterval(timer);
        subscription.remove();
      };
    }, [checkPayment]),
  );

  const goToCreateTrip = useCallback(() => {
    router.replace({ pathname: '/(main)/trip', params: { view: 'create' } });
  }, []);
  useFocusEffect(
    useCallback(() => {
      if (payment?.status !== 'SUCCESS' || !profileReady) return;
      const timer = setTimeout(goToCreateTrip, 5000);
      return () => clearTimeout(timer);
    }, [payment?.status, profileReady, goToCreateTrip]),
  );

  const isSuccess = payment?.status === 'SUCCESS';
  const isPending = payment?.status === 'PENDING';

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={themeColor(Colors.blue500)} />
            <Text style={styles.loadingTitle}>Đang kiểm tra kết quả...</Text>
            <Text style={styles.loadingSubtitle}>Đang đồng bộ giao dịch với PayOS</Text>
          </View>
        ) : isSuccess ? (
          /* SUCCESS STATE */
          <View style={styles.contentBox}>
            <View style={styles.iconCircleSuccess}>
              <Ionicons name="checkmark" size={48} color={themeColor('#FFFFFF')} />
            </View>

            <Text style={styles.titleSuccess}>Thanh toán thành công!</Text>
            <Text style={styles.subtitleSuccess}>
              Cảm ơn bạn. Thanh toán đã được xác nhận và lượt tạo chuyến đi đã được cộng vào tài
              khoản.
            </Text>

            <Text style={styles.subtitleSuccess}>
              {profileReady
                ? 'Tự chuyển đến trang tạo chuyến đi sau 5 giây.'
                : (errorMsg ?? 'Đang cập nhật số lượt tạo chuyến đi...')}
            </Text>
            {!profileReady ? (
              <Pressable
                onPress={() => {
                  void checkPayment();
                }}
              >
                <Text style={styles.secondaryBtnText}>Kiểm tra lại</Text>
              </Pressable>
            ) : null}

            {/* Receipt Summary */}
            <View style={styles.receiptCard}>
              <View style={styles.receiptHeader}>
                <Ionicons name="sparkles" size={18} color={themeColor(Colors.blue500)} />
                <Text style={styles.receiptHeaderText}>Chi tiết giao dịch</Text>
              </View>

              <View style={styles.receiptRow}>
                <Text style={styles.receiptLabel}>Gói dịch vụ</Text>
                <Text style={styles.receiptValueBold}>{payment.tripPackage.name}</Text>
              </View>

              <View style={styles.receiptRow}>
                <Text style={styles.receiptLabel}>Số chuyến cộng thêm</Text>
                <Text style={styles.receiptValueHighlight}>
                  +{payment.tripPackage.tripCount} chuyến đi AI
                </Text>
              </View>

              <View style={styles.receiptRow}>
                <Text style={styles.receiptLabel}>Số tiền thanh toán</Text>
                <Text style={styles.receiptValue}>{formatVND(payment.amount)}</Text>
              </View>

              <View style={styles.receiptRow}>
                <Text style={styles.receiptLabel}>Mã đơn hàng</Text>
                <Text style={styles.receiptValueMuted}>#{payment.transactionCode}</Text>
              </View>
            </View>

            {/* Actions */}
            <View style={styles.btnCol}>
              <Pressable style={styles.primaryBtn} onPress={goToCreateTrip}>
                <Ionicons name="compass" size={18} color={themeColor('#FFFFFF')} />
                <Text style={styles.primaryBtnText}>Tạo chuyến đi AI ngay</Text>
              </Pressable>

              <Pressable
                style={styles.secondaryBtn}
                onPress={() => router.replace('/(main)/home' as never)}
              >
                <Text style={styles.secondaryBtnText}>Về trang chủ</Text>
              </Pressable>
            </View>
          </View>
        ) : isPending ? (
          /* PENDING STATE */
          <View style={styles.contentBox}>
            <View style={styles.iconCirclePending}>
              <Ionicons name="time-outline" size={48} color={themeColor('#FFFFFF')} />
            </View>

            <Text style={styles.titlePending}>Chờ xác nhận thanh toán</Text>
            <Text style={styles.subtitlePending}>
              Giao dịch của bạn đang được xử lý. Nếu bạn vừa hoàn tất chuyển khoản trên ngân hàng,
              vui lòng đợi 10–30 giây rồi kiểm tra lại.
            </Text>

            {formatPaymentDeadline(payment?.expiresAt) ? (
              <Text style={styles.subtitlePending}>
                Hạn thanh toán: {formatPaymentDeadline(payment?.expiresAt)}
              </Text>
            ) : null}
            {payment && (
              <View style={styles.receiptCard}>
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>Gói</Text>
                  <Text style={styles.receiptValue}>
                    {payment.tripPackage?.name ?? 'Gói chuyến đi'}
                  </Text>
                </View>
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>Số tiền</Text>
                  <Text style={styles.receiptValue}>{formatVND(payment.amount)}</Text>
                </View>
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>Trạng thái</Text>
                  <Text style={{ color: themeColor('#F59E0B'), fontWeight: '700' }}>
                    Đang chờ xử lý
                  </Text>
                </View>
              </View>
            )}

            <View style={styles.btnCol}>
              <Pressable
                style={styles.primaryBtn}
                onPress={() => {
                  pollCountRef.current = 0;
                  void checkPayment();
                }}
              >
                <Ionicons name="refresh" size={18} color={themeColor('#FFFFFF')} />
                <Text style={styles.primaryBtnText}>Kiểm tra lại</Text>
              </Pressable>

              <Pressable
                style={styles.secondaryBtn}
                onPress={() => router.replace('/pricing' as never)}
              >
                <Text style={styles.secondaryBtnText}>Quay lại chọn gói</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          /* FAILED OR ERROR STATE */
          <View style={styles.contentBox}>
            <View style={styles.iconCircleFailed}>
              <Ionicons name="close" size={48} color={themeColor('#FFFFFF')} />
            </View>

            <Text style={styles.titleFailed}>
              {payment?.status === 'EXPIRED'
                ? 'Hết hạn thanh toán'
                : payment?.status === 'CANCELLED'
                  ? 'Đã hủy thanh toán'
                  : payment?.status === 'REFUNDED'
                    ? 'Giao dịch đã hoàn tiền'
                    : 'Thanh toán chưa hoàn tất'}
            </Text>
            <Text style={styles.subtitleFailed}>
              {errorMsg ??
                (payment?.status === 'EXPIRED'
                  ? 'Mã thanh toán này đã hết hạn. Bạn có thể chọn gói để tạo mã mới. Nếu đã chuyển khoản, hãy kiểm tra lại giao dịch.'
                  : 'Giao dịch chưa được xác nhận thành công, đã bị huỷ hoặc hết hạn. Nếu đã chuyển khoản, hãy kiểm tra lại hoặc liên hệ hỗ trợ.')}
            </Text>

            <View style={styles.btnCol}>
              {paymentId ? (
                <Pressable
                  style={styles.primaryBtn}
                  onPress={() => {
                    void checkPayment();
                  }}
                >
                  <Text style={styles.primaryBtnText}>Kiểm tra lại giao dịch</Text>
                </Pressable>
              ) : null}
              <Pressable
                style={styles.primaryBtn}
                onPress={() => router.replace('/pricing' as never)}
              >
                <Ionicons name="arrow-back" size={18} color={themeColor('#FFFFFF')} />
                <Text style={styles.primaryBtnText}>Thử lại gói khác</Text>
              </Pressable>

              <Pressable
                style={styles.secondaryBtn}
                onPress={() => router.replace('/(main)/home' as never)}
              >
                <Text style={styles.secondaryBtnText}>Về trang chủ</Text>
              </Pressable>
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  container: {
    flexGrow: 1,
    paddingVertical: Spacing.lg,
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
  },
  centerBox: {
    alignItems: 'center',
    gap: Spacing.sm,
  },
  loadingTitle: {
    fontSize: FontSize.md,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: Spacing.sm,
  },
  loadingSubtitle: {
    fontSize: FontSize.xs + 1,
    color: Colors.textMuted,
  },
  contentBox: {
    alignItems: 'center',
    gap: Spacing.md,
  },
  iconCircleSuccess: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: Colors.success,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xs,
    ...Shadow.card,
  },
  iconCirclePending: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xs,
    ...Shadow.card,
  },
  iconCircleFailed: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: Colors.error,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xs,
    ...Shadow.card,
  },
  titleSuccess: {
    fontSize: FontSize.xl,
    fontWeight: '800',
    color: Colors.textPrimary,
    textAlign: 'center',
  },
  subtitleSuccess: {
    fontSize: FontSize.sm,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 22,
    paddingHorizontal: Spacing.sm,
  },
  titlePending: {
    fontSize: FontSize.xl,
    fontWeight: '800',
    color: Colors.textPrimary,
    textAlign: 'center',
  },
  subtitlePending: {
    fontSize: FontSize.sm,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 22,
    paddingHorizontal: Spacing.sm,
  },
  titleFailed: {
    fontSize: FontSize.xl,
    fontWeight: '800',
    color: Colors.textPrimary,
    textAlign: 'center',
  },
  subtitleFailed: {
    fontSize: FontSize.sm,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 22,
    paddingHorizontal: Spacing.sm,
  },
  receiptCard: {
    width: '100%',
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    gap: Spacing.sm,
    marginTop: Spacing.sm,
    borderWidth: 1,
    borderColor: '#DCE7F4',
    ...Shadow.card,
  },
  receiptHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingBottom: Spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: '#EFF6FF',
  },
  receiptHeaderText: {
    fontSize: FontSize.xs + 1,
    fontWeight: '700',
    color: Colors.blue500,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  receiptRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 2,
    flexWrap: 'wrap',
    gap: 6,
  },
  receiptLabel: {
    fontSize: FontSize.sm,
    color: Colors.textMuted,
  },
  receiptValue: {
    flexShrink: 1,
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  receiptValueBold: {
    flexShrink: 1,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  receiptValueHighlight: {
    flexShrink: 1,
    fontSize: FontSize.sm,
    fontWeight: '800',
    color: Colors.blue500,
  },
  receiptValueMuted: {
    flexShrink: 1,
    fontSize: FontSize.xs,
    color: Colors.textMuted,
  },
  btnCol: {
    width: '100%',
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.blue500,
    paddingVertical: Spacing.md - 2,
    borderRadius: BorderRadius.md,
    ...Shadow.card,
  },
  primaryBtnText: {
    fontSize: FontSize.base,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  secondaryBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.md - 4,
    borderRadius: BorderRadius.md,
  },
  secondaryBtnText: {
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Colors.textMuted,
  },
});
