import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { tripsApi } from '@/features/trips/api/trips.api';
import { getFriendlyErrorMessage } from '@/lib/api-client';
import { router } from '@/lib/navigation';
import { FontSize, Spacing } from '@/lib/theme';
import type { TripPreviewResponse } from '@/lib/types/api.types';
import { toast } from '@/components/ui/Toast';
import { UserAvatar } from '@/components/UserAvatar';
import { useAuth } from '@/lib/auth-store';
import { parseTripInviteToken } from '@/lib/trip-invite';

function formatDate(dateStr?: string | null): string {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    if (!isNaN(d.getTime())) {
      return d.toLocaleDateString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
    }
  } catch {
    // fallback
  }
  return dateStr;
}

export default function JoinTripScreen() {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();
  const { status } = useAuth();

  const params = useLocalSearchParams<{ token?: string }>();
  const token = parseTripInviteToken(params.token) || '';

  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<TripPreviewResponse | null>(null);

  useEffect(() => {
    if (!token) {
      setError('Mã lời mời không hợp lệ.');
      setLoading(false);
      return;
    }

    let isMounted = true;
    const fetchPreview = async () => {
      try {
        setLoading(true);
        setError(null);
        const data = await tripsApi.previewInvite(token);
        if (isMounted) setPreview(data);
      } catch (err: any) {
        if (isMounted) {
          setError(
            getFriendlyErrorMessage(err) ||
              err?.message ||
              'Lời mời này đã hết hạn hoặc không tồn tại.',
          );
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchPreview();
    return () => {
      isMounted = false;
    };
  }, [token]);

  const handleAcceptInvite = async () => {
    if (!token || joining || status === 'loading' || status === 'idle') return;
    if (status !== 'authenticated') {
      router.push({ pathname: '/(auth)/login', params: { inviteToken: token } });
      return;
    }
    try {
      setJoining(true);
      const res = await tripsApi.acceptInvite(token);
      toast.success(res.message || 'Bạn đã tham gia chuyến đi thành công.');
      router.replace({
        pathname: '/trip-plan-detail' as any,
        params: { id: String(res.tripId) },
      });
    } catch (err: any) {
      const msg =
        getFriendlyErrorMessage(err) ||
        err?.message ||
        'Không thể tham gia chuyến đi. Vui lòng thử lại.';
      toast.error(
        typeof msg === 'string' ? msg : 'Không thể tham gia chuyến đi.',
        'Không thể tham gia',
      );
    } finally {
      setJoining(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Pressable
          style={styles.backBtn}
          onPress={() => router.replace('/(main)/trip' as any)}
          hitSlop={10}
        >
          <Ionicons name="close" size={24} color={themeColor('#0F172A')} />
        </Pressable>
        <Text style={styles.headerTitle}>Lời mời tham gia chuyến đi</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {loading ? (
          <View style={styles.centerContainer}>
            <ActivityIndicator size="large" color={themeColor('#0058A8')} />
            <Text style={styles.loadingText}>Đang tải thông tin chuyến đi...</Text>
          </View>
        ) : error ? (
          <View style={styles.centerContainer}>
            <View style={styles.errorIconCircle}>
              <Ionicons name="alert-circle-outline" size={42} color={themeColor('#EF4444')} />
            </View>
            <Text style={styles.errorTitle}>Không thể mở lời mời</Text>
            <Text style={styles.errorSubtitle}>{error}</Text>
            <Pressable
              style={styles.errorBackBtn}
              onPress={() => router.replace('/(main)/trip' as any)}
            >
              <Text style={styles.errorBackBtnText}>Về trang Chuyến đi</Text>
            </Pressable>
          </View>
        ) : preview ? (
          <View style={styles.cardContainer}>
            {/* Header banner */}
            <LinearGradient
              colors={['#0052B4', '#0070E0']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.banner}
            >
              <View style={styles.bannerIconWrap}>
                <Ionicons name="airplane" size={26} color={themeColor('#FFFFFF')} />
              </View>
              <Text style={styles.bannerHeading}>Bạn được mời vào chuyến đi!</Text>
              <Text style={styles.bannerSubheading}>
                Cùng lên kế hoạch, thảo luận địa điểm và chia sẻ trải nghiệm
              </Text>
            </LinearGradient>

            {/* Trip summary box */}
            <View style={styles.tripInfoBox}>
              <Text style={styles.tripTitle}>{preview.title}</Text>

              {preview.description ? (
                <Text style={styles.tripDesc}>{preview.description}</Text>
              ) : null}

              {/* Creator row */}
              <View style={styles.ownerRow}>
                <UserAvatar
                  url={preview.owner?.avatarUrl ?? null}
                  name={preview.owner?.fullName}
                  size={44}
                  style={styles.ownerAvatar}
                />
                <View>
                  <Text style={styles.ownerLabel}>Người tạo chuyến đi</Text>
                  <Text style={styles.ownerName}>{preview.owner?.fullName || 'Trưởng nhóm'}</Text>
                </View>
              </View>

              {/* Specs grid */}
              <View style={styles.specsGrid}>
                <View style={styles.specItem}>
                  <Ionicons name="calendar-outline" size={16} color={themeColor('#0058A8')} />
                  <Text style={styles.specLabel}>Thời gian</Text>
                  <Text style={styles.specValue}>
                    {preview.numberOfDays ? `${preview.numberOfDays} ngày` : 'Linh hoạt'}
                  </Text>
                  {preview.startDate ? (
                    <Text style={styles.specSub}>{formatDate(preview.startDate)}</Text>
                  ) : null}
                </View>

                <View style={styles.specItem}>
                  <Ionicons name="people-outline" size={16} color={themeColor('#0284C7')} />
                  <Text style={styles.specLabel}>Thành viên</Text>
                  <Text style={styles.specValue}>{preview.memberCount} người tham gia</Text>
                  {preview.numberOfPeople ? (
                    <Text style={styles.specSub}>Dự kiến {preview.numberOfPeople} người</Text>
                  ) : null}
                </View>
              </View>

              {/* Expiry note */}
              {preview.expiredAt ? (
                <View style={styles.expiryRow}>
                  <Ionicons name="time-outline" size={14} color={themeColor('#64748B')} />
                  <Text style={styles.expiryText}>
                    Lời mời có hiệu lực đến: {formatDate(preview.expiredAt)}
                  </Text>
                </View>
              ) : null}

              {/* Action buttons */}
              <Text selectable style={styles.inviteCode}>
                Mã mời: {token}
              </Text>
              <Pressable
                style={[styles.acceptBtn, joining && styles.acceptBtnDisabled]}
                onPress={handleAcceptInvite}
                disabled={joining || status === 'loading' || status === 'idle'}
              >
                {joining ? (
                  <ActivityIndicator size="small" color={themeColor('#FFFFFF')} />
                ) : (
                  <>
                    <Ionicons name="checkmark-circle" size={18} color={themeColor('#FFFFFF')} />
                    <Text style={styles.acceptBtnText}>
                      {status === 'authenticated'
                        ? 'Tham gia chuyến đi ngay'
                        : status === 'loading' || status === 'idle'
                          ? 'Đang kiểm tra đăng nhập...'
                          : 'Đăng nhập để tham gia'}
                    </Text>
                  </>
                )}
              </Pressable>

              <Pressable
                style={styles.cancelBtn}
                onPress={() => router.replace('/(main)/trip' as any)}
                disabled={joining}
              >
                <Text style={styles.cancelBtnText}>Để sau</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  inviteCode: { color: '#64748B', fontSize: FontSize.xs, marginBottom: Spacing.md },
  safe: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: FontSize.md,
    fontWeight: '700',
    color: '#0F172A',
  },
  scrollContent: {
    padding: Spacing.md,
    alignItems: 'center',
  },
  centerContainer: {
    paddingVertical: 80,
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
  },
  loadingText: {
    fontSize: FontSize.sm,
    color: '#64748B',
    marginTop: 12,
  },
  errorIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  errorTitle: {
    fontSize: FontSize.md + 2,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 8,
  },
  errorSubtitle: {
    fontSize: FontSize.sm,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  errorBackBtn: {
    backgroundColor: '#0058A8',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 12,
  },
  errorBackBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: FontSize.sm,
  },
  cardContainer: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
  },
  banner: {
    paddingVertical: 24,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  bannerIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  bannerHeading: {
    fontSize: FontSize.lg,
    fontWeight: '800',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  bannerSubheading: {
    fontSize: FontSize.xs,
    color: 'rgba(255, 255, 255, 0.85)',
    textAlign: 'center',
    marginTop: 4,
  },
  tripInfoBox: {
    padding: Spacing.lg,
  },
  tripTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
    marginBottom: 8,
  },
  tripDesc: {
    fontSize: FontSize.xs + 1,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 16,
  },
  ownerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  ownerAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  ownerAvatarFallback: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ownerAvatarInitial: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0058A8',
  },
  ownerLabel: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
  },
  ownerName: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 1,
  },
  specsGrid: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  specItem: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
  },
  specLabel: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
    marginTop: 4,
  },
  specValue: {
    fontSize: FontSize.xs + 1,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 2,
    textAlign: 'center',
  },
  specSub: {
    fontSize: 10,
    color: '#94A3B8',
    marginTop: 2,
  },
  expiryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginBottom: 16,
  },
  expiryText: {
    fontSize: 11,
    color: '#64748B',
  },
  acceptBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#0058A8',
    borderRadius: 14,
    paddingVertical: 13,
    marginBottom: 10,
  },
  acceptBtnDisabled: {
    backgroundColor: '#94A3B8',
  },
  acceptBtnText: {
    fontSize: FontSize.sm + 1,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  cancelBtn: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  cancelBtnText: {
    fontSize: FontSize.xs + 1,
    fontWeight: '600',
    color: '#64748B',
  },
});
