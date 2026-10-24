import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from '@/lib/navigation';
import { router as expoRouter } from 'expo-router';
import { useAuth } from '@/lib/auth-store';
import { paymentsApi } from '@/features/payments/api/payments.api';
import { usersApi } from '@/features/profile/api/users.api';
import type { TripPackage } from '@/lib/types/api.types';
import { BorderRadius, Colors, FontSize, Shadow, Spacing } from '@/lib/theme';
import { toast } from '@/components/ui/Toast';
import { PricingPackageListSkeleton } from '@/components/ui/SkeletonPlaceholder';

const FALLBACK_PACKAGES: TripPackage[] = [
  {
    id: 1,
    code: 'STARTER',
    name: 'Gói Khám Phá (Starter)',
    tripCount: 3,
    price: 29000,
    description: 'Phù hợp cho chuyến đi ngắn ngày, trải nghiệm tính năng AI.',
  },
  {
    id: 2,
    code: 'EXPLORER',
    name: 'Gói Du Ngoạn (Explorer)',
    tripCount: 10,
    price: 79000,
    description: 'Lựa chọn phổ biến nhất. Tiết kiệm 18% chi phí trên mỗi chuyến đi.',
  },
  {
    id: 3,
    code: 'GROUP',
    name: 'Gói Đồng Hành (Group)',
    tripCount: 25,
    price: 149000,
    description: 'Tiết kiệm tối đa 38%. Dành cho người thích du lịch hoặc nhóm bạn.',
  },
];

function formatVND(amount: number): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amount);
}

export default function PricingScreen() {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  const { user, updateUser } = useAuth();
  const [packages, setPackages] = useState<TripPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [checkingOutId, setCheckingOutId] = useState<number | null>(null);
  const checkoutBusy = React.useRef(false);
  const updateUserRef = React.useRef(updateUser);
  updateUserRef.current = updateUser;

  useEffect(() => {
    let isMounted = true;

    async function loadData() {
      try {
        const [pkgs, profile] = await Promise.allSettled([
          paymentsApi.getPackages(),
          usersApi.getMyProfile(),
        ]);

        if (!isMounted) return;

        if (pkgs.status === 'fulfilled' && Array.isArray(pkgs.value) && pkgs.value.length > 0) {
          setPackages(pkgs.value);
        } else {
          setPackages(FALLBACK_PACKAGES);
        }
        if (profile.status === 'fulfilled' && profile.value) {
          updateUserRef.current({ remainingTrips: profile.value.remainingTrips });
        }
      } catch (e) {
        console.warn('Failed to load packages:', e);
        setPackages(FALLBACK_PACKAGES);
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    loadData();

    return () => {
      isMounted = false;
    };
  }, []);

  const handleCheckout = async (pkg: TripPackage) => {
    if (checkoutBusy.current) return;
    checkoutBusy.current = true;
    try {
      setCheckingOutId(pkg.id);
      const res = await paymentsApi.createCheckout(pkg.id);

      if (res.status !== 'PENDING') {
        expoRouter.replace({ pathname: '/payment-result', params: { paymentId: String(res.id) } });
        return;
      }
      if (!res.checkoutUrl) {
        toast.error('Không thể tạo liên kết thanh toán. Vui lòng thử lại sau.');
        return;
      }

      router.push({
        pathname: '/payment-checkout' as any,
        params: { paymentId: String(res.id) },
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Không thể kết nối đến máy chủ';
      toast.error(msg, 'Thanh toán thất bại');
    } finally {
      checkoutBusy.current = false;
      setCheckingOutId(null);
    }
  };

  const remaining = user?.remainingTrips ?? 0;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      {/* Top Header */}
      <View style={styles.header}>
        <Pressable
          style={styles.backBtn}
          onPress={() => router.back()}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Ionicons name="arrow-back" size={24} color={themeColor(Colors.textPrimary)} />
        </Pressable>
        <Text style={styles.headerTitle}>Gói Chuyến Đi AI</Text>
        <View style={styles.headerRight} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* User Quota Banner */}
        <LinearGradient
          colors={['#00467F', '#001B2B']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.quotaBanner}
        >
          <View style={styles.quotaLeft}>
            <View style={styles.quotaBadge}>
              <Ionicons name="sparkles" size={14} color={themeColor('#FBBF24')} />
              <Text style={styles.quotaBadgeText}>Tài khoản của bạn</Text>
            </View>
            <Text style={styles.quotaTitle}>
              Còn <Text style={styles.quotaHighlight}>{remaining}</Text> lượt tạo chuyến đi AI
            </Text>
            <Text style={styles.quotaSubtitle}>
              {remaining > 0
                ? 'Mỗi lượt cho phép AI tạo 1 lộ trình du lịch hoàn chỉnh'
                : 'Bạn đã sử dụng hết lượt miễn phí. Mua thêm gói để tiếp tục!'}
            </Text>
          </View>
          <View style={styles.quotaIconCircle}>
            <Ionicons name="airplane" size={32} color={themeColor('#FFFFFF')} />
          </View>
        </LinearGradient>

        {/* Section Heading */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Chọn gói phù hợp với bạn</Text>
          <Text style={styles.sectionDesc}>
            Lên kế hoạch thông minh, tiết kiệm thời gian và tận hưởng từng khoảnh khắc
          </Text>
        </View>

        {loading && packages.length === 0 ? (
          <PricingPackageListSkeleton count={3} />
        ) : (
          /* Package Cards */
          <View style={styles.cardsWrap}>
            {packages.map((pkg) => {
              const isPopular = pkg.code === 'EXPLORER';
              const isBestValue = pkg.code === 'GROUP';
              const isCheckingOut = checkingOutId === pkg.id;
              const perTrip = Math.round(pkg.price / pkg.tripCount);

              return (
                <View
                  key={pkg.id}
                  style={[
                    styles.card,
                    isPopular && styles.popularCard,
                    isBestValue && styles.bestValueCard,
                  ]}
                >
                  {/* Top Tag */}
                  {isPopular && (
                    <View style={styles.popularTag}>
                      <Ionicons name="star" size={13} color={themeColor('#FFFFFF')} />
                      <Text style={styles.popularTagText}>PHỔ BIẾN NHẤT — TIẾT KIỆM 18%</Text>
                    </View>
                  )}
                  {isBestValue && (
                    <View style={styles.bestValueTag}>
                      <Ionicons name="flame" size={13} color={themeColor('#FFFFFF')} />
                      <Text style={styles.bestValueTagText}>TIẾT KIỆM NHẤT — GIẢM 38%</Text>
                    </View>
                  )}

                  <View style={styles.cardBody}>
                    <View style={styles.cardHeaderRow}>
                      <View>
                        <Text style={styles.pkgName}>{pkg.name}</Text>
                        <View style={styles.tripCountBadge}>
                          <Ionicons
                            name="compass-outline"
                            size={14}
                            color={themeColor(Colors.blue500)}
                          />
                          <Text style={styles.tripCountText}>{pkg.tripCount} Chuyến đi AI</Text>
                        </View>
                      </View>
                      <View style={styles.priceCol}>
                        <Text style={styles.pkgPrice}>{formatVND(pkg.price)}</Text>
                        <Text style={styles.perTripText}>~{formatVND(perTrip)}/chuyến</Text>
                      </View>
                    </View>

                    {pkg.description ? <Text style={styles.pkgDesc}>{pkg.description}</Text> : null}

                    {/* Features list */}
                    <View style={styles.featureList}>
                      <View style={styles.featureItem}>
                        <Ionicons
                          name="checkmark-circle"
                          size={16}
                          color={themeColor(Colors.blue500)}
                        />
                        <Text style={styles.featureText}>
                          Lên lịch trình từng ngày tự động tối ưu
                        </Text>
                      </View>
                      <View style={styles.featureItem}>
                        <Ionicons
                          name="checkmark-circle"
                          size={16}
                          color={themeColor(Colors.blue500)}
                        />
                        <Text style={styles.featureText}>
                          Gợi ý quán ăn & điểm check-in chuẩn xác
                        </Text>
                      </View>
                      <View style={styles.featureItem}>
                        <Ionicons
                          name="checkmark-circle"
                          size={16}
                          color={themeColor(Colors.blue500)}
                        />
                        <Text style={styles.featureText}>Không giới hạn thời hạn sử dụng</Text>
                      </View>
                    </View>

                    {/* Action Button */}
                    <Pressable
                      style={[
                        styles.buyBtn,
                        isPopular && styles.buyBtnPopular,
                        isCheckingOut && styles.buyBtnDisabled,
                      ]}
                      onPress={() => handleCheckout(pkg)}
                      disabled={checkingOutId !== null}
                    >
                      {isCheckingOut ? (
                        <ActivityIndicator size="small" color={themeColor('#FFFFFF')} />
                      ) : (
                        <>
                          <Text style={[styles.buyBtnText, isPopular && styles.buyBtnTextPopular]}>
                            Mua ngay
                          </Text>
                          <Ionicons
                            name="arrow-forward"
                            size={16}
                            color={themeColor(isPopular ? '#FFFFFF' : Colors.blue500)}
                          />
                        </>
                      )}
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {/* Trust Badges */}
        <View style={styles.trustSection}>
          <View style={styles.trustItem}>
            <Ionicons
              name="shield-checkmark-outline"
              size={20}
              color={themeColor(Colors.blue500)}
            />
            <Text style={styles.trustText}>Thanh toán PayOS bảo mật</Text>
          </View>
          <View style={styles.trustItem}>
            <Ionicons name="flash-outline" size={20} color={themeColor('#F59E0B')} />
            <Text style={styles.trustText}>Kích hoạt tự động tức thì</Text>
          </View>
          <View style={styles.trustItem}>
            <Ionicons name="infinite-outline" size={20} color={themeColor(Colors.blue600)} />
            <Text style={styles.trustText}>Lượt dùng vĩnh viễn</Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.background,
  },
  backBtn: {
    padding: Spacing.xs,
  },
  headerTitle: {
    fontSize: FontSize.md,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  headerRight: {
    width: 32,
  },
  scrollContent: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.xxl,
    gap: Spacing.md,
  },
  quotaBanner: {
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    ...Shadow.card,
  },
  quotaLeft: {
    flex: 1,
    gap: 4,
  },
  quotaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  quotaBadgeText: {
    color: '#CAD8EF',
    fontSize: FontSize.xs,
    fontWeight: '600',
  },
  quotaTitle: {
    color: '#FFFFFF',
    fontSize: FontSize.md,
    fontWeight: '700',
  },
  quotaHighlight: {
    color: '#FBBF24',
    fontSize: FontSize.lg,
    fontWeight: '800',
  },
  quotaSubtitle: {
    color: '#CAD8EF',
    fontSize: FontSize.xs,
    lineHeight: 18,
    marginTop: 2,
  },
  quotaIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: Spacing.md,
  },
  sectionHeader: {
    marginTop: Spacing.xs,
    gap: 4,
  },
  sectionTitle: {
    fontSize: FontSize.lg,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  sectionDesc: {
    fontSize: FontSize.sm,
    color: Colors.textMuted,
    lineHeight: 20,
  },
  loaderWrap: {
    paddingVertical: Spacing.xxl,
    alignItems: 'center',
    gap: Spacing.sm,
  },
  loaderText: {
    fontSize: FontSize.sm,
    color: Colors.textMuted,
  },
  cardsWrap: {
    gap: Spacing.md,
  },
  card: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: '#DCE7F4',
    overflow: 'hidden',
    ...Shadow.card,
  },
  popularCard: {
    borderColor: Colors.blue500,
    borderWidth: 2,
    backgroundColor: '#F7FAFF',
  },
  bestValueCard: {
    borderColor: '#F59E0B',
    borderWidth: 1.5,
  },
  popularTag: {
    backgroundColor: Colors.blue500,
    paddingVertical: 5,
    paddingHorizontal: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  popularTagText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  bestValueTag: {
    backgroundColor: '#F59E0B',
    paddingVertical: 5,
    paddingHorizontal: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  bestValueTagText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  cardBody: {
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  pkgName: {
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  tripCountBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#E8F1FC',
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: BorderRadius.full,
    marginTop: 6,
  },
  tripCountText: {
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Colors.blue500,
  },
  priceCol: {
    alignItems: 'flex-end',
  },
  pkgPrice: {
    fontSize: FontSize.lg,
    fontWeight: '800',
    color: Colors.blue600,
  },
  perTripText: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 2,
  },
  pkgDesc: {
    fontSize: FontSize.xs + 1,
    color: Colors.textMuted,
    lineHeight: 18,
  },
  featureList: {
    paddingVertical: Spacing.xs,
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: '#EFF6FF',
    marginTop: 4,
  },
  featureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  featureText: {
    fontSize: FontSize.xs + 1,
    color: Colors.textPrimary,
  },
  buyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#E8F1FC',
    paddingVertical: Spacing.sm + 2,
    borderRadius: BorderRadius.md,
    marginTop: Spacing.xs,
  },
  buyBtnPopular: {
    backgroundColor: Colors.blue500,
  },
  buyBtnDisabled: {
    opacity: 0.7,
  },
  buyBtnText: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Colors.blue500,
  },
  buyBtnTextPopular: {
    color: '#FFFFFF',
  },
  trustSection: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingVertical: Spacing.md,
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    marginTop: Spacing.sm,
    ...Shadow.card,
  },
  trustItem: {
    alignItems: 'center',
    gap: 4,
  },
  trustText: {
    fontSize: 11,
    color: Colors.textMuted,
    fontWeight: '600',
  },
});
