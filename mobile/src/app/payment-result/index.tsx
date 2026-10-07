import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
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
  const { paymentId } = useLocalSearchParams<{ paymentId?: string }>();
  const { updateUser } = useAuth();

  const [loading, setLoading] = useState(true);
  const [payment, setPayment] = useState<PaymentResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const checkPayment = React.useCallback(async () => {
    if (!paymentId) {
      setErrorMsg('Không tìm thấy thông tin đơn hàng');
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setErrorMsg(null);
      const res = await paymentsApi.syncPayment(Number(paymentId));
      setPayment(res);

      if (res.status === 'SUCCESS') {
        // Sync user profile to refresh remainingTrips across the app
        try {
          const profile = await usersApi.getMyProfile();
          updateUser({ remainingTrips: profile.remainingTrips });
        } catch {
          // ignore profile fetch failure
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Không thể kiểm tra giao dịch';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  }, [paymentId, updateUser]);

  useEffect(() => {
    checkPayment();
  }, [checkPayment]);

  const isSuccess = payment?.status === 'SUCCESS';
  const isPending = payment?.status === 'PENDING';

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={Colors.blue500} />
            <Text style={styles.loadingTitle}>Đang kiểm tra kết quả...</Text>
            <Text style={styles.loadingSubtitle}>Đang đồng bộ giao dịch với PayOS</Text>
          </View>
        ) : isSuccess ? (
          /* SUCCESS STATE */
          <View style={styles.contentBox}>
            <View style={styles.iconCircleSuccess}>
              <Ionicons name="checkmark" size={48} color="#FFFFFF" />
            </View>

            <Text style={styles.titleSuccess}>Thanh toán thành công!</Text>
            <Text style={styles.subtitleSuccess}>
              Cảm ơn bạn. Số lượt tạo chuyến đi AI đã được kích hoạt và sẵn sàng sử dụng.
            </Text>

            {/* Receipt Summary */}
            <View style={styles.receiptCard}>
              <View style={styles.receiptHeader}>
                <Ionicons name="sparkles" size={18} color={Colors.blue500} />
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
              <Pressable
                style={styles.primaryBtn}
                onPress={() => router.replace('/(main)/trip' as never)}
              >
                <Ionicons name="compass" size={18} color="#FFFFFF" />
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
              <Ionicons name="time-outline" size={48} color="#FFFFFF" />
            </View>

            <Text style={styles.titlePending}>Chờ xác nhận thanh toán</Text>
            <Text style={styles.subtitlePending}>
              Giao dịch của bạn đang được xử lý. Nếu bạn vừa hoàn tất chuyển khoản trên ngân hàng,
              vui lòng đợi 10–30 giây rồi kiểm tra lại.
            </Text>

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
                  <Text style={{ color: '#F59E0B', fontWeight: '700' }}>Đang chờ xử lý</Text>
                </View>
              </View>
            )}

            <View style={styles.btnCol}>
              <Pressable style={styles.primaryBtn} onPress={checkPayment}>
                <Ionicons name="refresh" size={18} color="#FFFFFF" />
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
              <Ionicons name="close" size={48} color="#FFFFFF" />
            </View>

            <Text style={styles.titleFailed}>Thanh toán chưa hoàn tất</Text>
            <Text style={styles.subtitleFailed}>
              {errorMsg ?? 'Giao dịch đã bị huỷ hoặc hết hạn thanh toán. Bạn chưa bị trừ tiền.'}
            </Text>

            <View style={styles.btnCol}>
              <Pressable
                style={styles.primaryBtn}
                onPress={() => router.replace('/pricing' as never)}
              >
                <Ionicons name="arrow-back" size={18} color="#FFFFFF" />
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
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  container: {
    flex: 1,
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
  },
  receiptLabel: {
    fontSize: FontSize.sm,
    color: Colors.textMuted,
  },
  receiptValue: {
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  receiptValueBold: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  receiptValueHighlight: {
    fontSize: FontSize.sm,
    fontWeight: '800',
    color: Colors.blue500,
  },
  receiptValueMuted: {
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
