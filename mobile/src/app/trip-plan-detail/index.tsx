import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from '@/lib/navigation';
import BottomNavBar from '@/components/BottomNavBar';
import { SmartImage } from '@/components/SmartImage';
import { BorderRadius, FontSize, Spacing } from '@/lib/theme';
import { tripsApi, type TripInviteResponse } from '@/features/trips/api/trips.api';
import { communityApi } from '@/features/community/api/community.api';
import type {
  ExpenseCategory,
  TripDayItem,
  TripDetailResponse,
  TripExpenseItem,
  TripPlaceItem,
} from '@/lib/types/api.types';
import { PLAN_ACTIONS, PLAN_TABS } from './data';

const EXPENSE_CATEGORY_CONFIG: Record<
  ExpenseCategory,
  { label: string; icon: keyof typeof Ionicons.glyphMap; color: string; bg: string }
> = {
  FOOD: { label: 'Ẩm thực', icon: 'restaurant-outline', color: '#D97706', bg: '#FEF3C7' },
  TRANSPORT: { label: 'Di chuyển', icon: 'car-outline', color: '#0284C7', bg: '#E0F2FE' },
  LODGING: { label: 'Lưu trú', icon: 'bed-outline', color: '#7C3AED', bg: '#EDE9FE' },
  ACTIVITY: { label: 'Vé / Hoạt động', icon: 'ticket-outline', color: '#059669', bg: '#D1FAE5' },
  SHOPPING: { label: 'Mua sắm', icon: 'cart-outline', color: '#DB2777', bg: '#FCE7F3' },
  OTHER: { label: 'Khác', icon: 'receipt-outline', color: '#4B5563', bg: '#F3F4F6' },
};

function formatDateVN(dateStr?: string | null): string {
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

function parseTimeString(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();

  // If already in "HH:mm" format (e.g., "08:00" or "8:30")
  if (/^\d{1,2}:\d{2}$/.test(trimmed)) {
    return trimmed.length === 4 ? `0${trimmed}` : trimmed;
  }

  // Try parsing ISO or Date string
  try {
    const d = new Date(trimmed);
    if (!isNaN(d.getTime())) {
      return new Intl.DateTimeFormat('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: 'Asia/Ho_Chi_Minh',
      }).format(d);
    }
  } catch {
    // fallback
  }

  // Fallback regex matching T00:30:00.000Z
  const timeMatch = trimmed.match(/T(\d{2}):(\d{2})/);
  if (timeMatch) {
    const hours = parseInt(timeMatch[1], 10);
    const mins = timeMatch[2];
    if (trimmed.endsWith('Z')) {
      const vnHours = (hours + 7) % 24;
      return `${String(vnHours).padStart(2, '0')}:${mins}`;
    }
    return `${timeMatch[1]}:${mins}`;
  }

  return trimmed;
}

function formatPlaceTime(place: TripPlaceItem, index: number): string {
  const arrStr = parseTimeString(place.arrivalTime);
  if (!arrStr) return `Điểm ${index + 1}`;

  const dur = place.duration ?? place.durationMinutes;
  let depStr = parseTimeString(place.leaveTime || place.departureTime);
  if (!depStr && place.arrivalTime && dur) {
    try {
      const arrDate = new Date(place.arrivalTime);
      if (!isNaN(arrDate.getTime())) {
        const depDate = new Date(arrDate.getTime() + dur * 60000);
        depStr = new Intl.DateTimeFormat('vi-VN', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
          timeZone: 'Asia/Ho_Chi_Minh',
        }).format(depDate);
      }
    } catch {
      // ignore
    }
  }

  const durationStr = dur ? ` (${dur} phút)` : '';

  if (depStr && depStr !== arrStr) {
    return `${arrStr} - ${depStr}${durationStr}`;
  }
  return `${arrStr}${durationStr}`;
}

export default function TripPlanDetailScreen() {
  const params = useLocalSearchParams<{
    id?: string;
    destination?: string;
    tripName?: string;
    peopleCount?: string;
    days?: string;
    budget?: string;
    transport?: string;
    companion?: string;
    interests?: string;
  }>();

  const tripId = params.id ? Number(params.id) : null;
  const [trip, setTrip] = useState<TripDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<typeof PLAN_TABS[number]>('Timeline');
  const [selectedDayIndex, setSelectedDayIndex] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [inviteModalVisible, setInviteModalVisible] = useState(false);
  const [inviteData, setInviteData] = useState<TripInviteResponse | null>(null);
  const [sharingInvite, setSharingInvite] = useState(false);
  const [copySuccess, setCopySuccess] = useState(false);

  const realPlacePhotos = useMemo(() => {
    if (!trip || !trip.days) return [];
    const list: string[] = [];
    for (const day of trip.days) {
      for (const p of day.places || []) {
        const url = p.placeCache?.photos?.[0]?.photoUrl;
        if (url && !list.includes(url)) {
          list.push(url);
        }
      }
    }
    return list;
  }, [trip]);

  const [completing, setCompleting] = useState(false);
  const [shareModalVisible, setShareModalVisible] = useState(false);
  const [postTitle, setPostTitle] = useState('');
  const [postContent, setPostContent] = useState('');
  const [isPublishing, setIsPublishing] = useState(false);

  const fetchTripDetail = useCallback(async () => {
    if (!tripId) {
      setError('Không tìm thấy mã chuyến đi.');
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const data = await tripsApi.getTripDetail(tripId);
      setTrip(data);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Không thể tải chi tiết kế hoạch.');
    } finally {
      setLoading(false);
    }
  }, [tripId]);

  // --- EXPENSE STATES & HANDLERS ---
  const [expenses, setExpenses] = useState<TripExpenseItem[]>([]);
  const [loadingExpenses, setLoadingExpenses] = useState(false);
  const [expenseModalVisible, setExpenseModalVisible] = useState(false);
  const [editingExpense, setEditingExpense] = useState<TripExpenseItem | null>(null);
  const [expenseFormTitle, setExpenseFormTitle] = useState('');
  const [expenseFormAmount, setExpenseFormAmount] = useState('');
  const [expenseFormCategory, setExpenseFormCategory] = useState<ExpenseCategory>('FOOD');
  const [expenseFormDayNumber, setExpenseFormDayNumber] = useState<number | null>(1);
  const [expenseFormNote, setExpenseFormNote] = useState('');
  const [expenseFormPayer, setExpenseFormPayer] = useState('');
  const [submittingExpense, setSubmittingExpense] = useState(false);

  const fetchExpenses = useCallback(async () => {
    if (!tripId) return;
    try {
      setLoadingExpenses(true);
      const res = await tripsApi.getExpenses(tripId);
      setExpenses(res.expenses || []);
    } catch {
      // ignore
    } finally {
      setLoadingExpenses(false);
    }
  }, [tripId]);

  useFocusEffect(
    useCallback(() => {
      fetchTripDetail();
      fetchExpenses();
    }, [fetchTripDetail, fetchExpenses])
  );

  const handleOpenAddExpense = () => {
    setEditingExpense(null);
    setExpenseFormTitle('');
    setExpenseFormAmount('');
    setExpenseFormCategory('FOOD');
    setExpenseFormDayNumber(1);
    setExpenseFormNote('');
    setExpenseFormPayer('');
    setExpenseModalVisible(true);
  };

  const handleOpenEditExpense = (item: TripExpenseItem) => {
    setEditingExpense(item);
    setExpenseFormTitle(item.title);
    setExpenseFormAmount(String(item.amount));
    setExpenseFormCategory(item.category);
    setExpenseFormDayNumber(item.dayNumber ?? null);
    setExpenseFormNote(item.note || '');
    setExpenseFormPayer(item.payerName || '');
    setExpenseModalVisible(true);
  };

  const handleSaveExpense = async () => {
    if (!tripId) return;
    const title = expenseFormTitle.trim();
    if (!title) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập tên khoản chi.');
      return;
    }
    const amount = Number(expenseFormAmount);
    if (isNaN(amount) || amount <= 0) {
      Alert.alert('Số tiền không hợp lệ', 'Vui lòng nhập số tiền chi lớn hơn 0.');
      return;
    }

    try {
      setSubmittingExpense(true);
      if (editingExpense) {
        const updated = await tripsApi.updateExpense(tripId, editingExpense.id, {
          title,
          amount,
          category: expenseFormCategory,
          dayNumber: expenseFormDayNumber ?? undefined,
          note: expenseFormNote.trim() || undefined,
          payerName: expenseFormPayer.trim() || undefined,
        });
        setExpenses((prev) =>
          prev.map((e) => (e.id === updated.id ? updated : e))
        );
        Alert.alert('Thành công', 'Đã cập nhật khoản chi.');
      } else {
        const created = await tripsApi.createExpense(tripId, {
          title,
          amount,
          category: expenseFormCategory,
          dayNumber: expenseFormDayNumber ?? undefined,
          note: expenseFormNote.trim() || undefined,
          payerName: expenseFormPayer.trim() || undefined,
        });
        setExpenses((prev) => [created, ...prev]);
        Alert.alert('Thành công', 'Đã thêm khoản chi thực tế.');
      }
      setExpenseModalVisible(false);
    } catch (err: any) {
      Alert.alert('Lỗi', err?.response?.data?.message || err?.message || 'Không thể lưu khoản chi.');
    } finally {
      setSubmittingExpense(false);
    }
  };

  const handleDeleteExpense = (expenseId: number, title: string) => {
    if (!tripId) return;
    Alert.alert('Xóa khoản chi', `Bạn có chắc muốn xóa "${title}"?`, [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xóa',
        style: 'destructive',
        onPress: async () => {
          try {
            await tripsApi.deleteExpense(tripId, expenseId);
            setExpenses((prev) => prev.filter((e) => e.id !== expenseId));
          } catch (err: any) {
            Alert.alert('Lỗi', err?.response?.data?.message || 'Không thể xóa khoản chi.');
          }
        },
      },
    ]);
  };

  const handleCompleteTrip = () => {
    if (!trip) return;
    if (!trip.isOwner) {
      Alert.alert('Thông báo', 'Chỉ chủ chuyến đi mới có quyền đánh dấu hoàn thành chuyến đi.');
      return;
    }
    if (trip.status === 'COMPLETED') {
      Alert.alert('Thông báo', 'Chuyến đi này đã được hoàn thành trước đó.');
      return;
    }

    Alert.alert(
      'Hoàn thành chuyến đi',
      'Bạn có chắc muốn đánh dấu chuyến đi này là ĐÃ HOÀN THÀNH? Sau khi hoàn thành, bạn có thể chia sẻ lịch trình lên Cộng đồng WEGO.',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xác nhận hoàn thành',
          onPress: async () => {
            try {
              setCompleting(true);
              const updated = await tripsApi.completeTrip(trip.id);
              setTrip((prev) => (prev ? { ...prev, status: updated.status } : null));
              Alert.alert(
                '🎉 Chúc mừng!',
                'Bạn đã hoàn thành chuyến đi thành công. Bạn có muốn chia sẻ lịch trình này lên Cộng đồng WEGO ngay bây giờ không?',
                [
                  { text: 'Để sau', style: 'cancel' },
                  {
                    text: 'Chia sẻ ngay',
                    onPress: () => {
                      setPostTitle(trip.title);
                      setPostContent('');
                      setShareModalVisible(true);
                    },
                  },
                ]
              );
            } catch (err: any) {
              Alert.alert('Lỗi', err?.response?.data?.message || 'Không thể hoàn thành chuyến đi.');
            } finally {
              setCompleting(false);
            }
          },
        },
      ]
    );
  };

  const handleOpenShareModal = () => {
    if (!trip) return;
    if (!trip.isOwner) {
      Alert.alert('Thông báo', 'Chỉ chủ chuyến đi mới có quyền chia sẻ lịch trình lên cộng đồng.');
      return;
    }
    if (trip.status !== 'COMPLETED') {
      Alert.alert(
        'Chưa hoàn thành',
        'Chỉ những chuyến đi đã HOÀN THÀNH mới có thể chia sẻ lên Cộng đồng. Bạn có muốn đánh dấu hoàn thành chuyến đi này ngay không?',
        [
          { text: 'Hủy', style: 'cancel' },
          { text: 'Hoàn thành ngay', onPress: handleCompleteTrip },
        ]
      );
      return;
    }
    setPostTitle(trip.title);
    setPostContent('');
    setShareModalVisible(true);
  };

  const handleSubmitPost = async () => {
    if (!trip) return;
    if (!postContent.trim()) {
      Alert.alert('Lưu ý', 'Vui lòng nhập cảm nhận hoặc chia sẻ kinh nghiệm cho chuyến đi.');
      return;
    }
    try {
      setIsPublishing(true);
      await communityApi.createPost({
        tripId: trip.id,
        title: postTitle.trim() || trip.title,
        content: postContent.trim(),
        visibility: 'PUBLIC',
      });
      setShareModalVisible(false);
      Alert.alert(
        'Thành công! 🎉',
        'Lịch trình của bạn đã được đăng lên Cộng đồng WEGO thành công.',
        [
          { text: 'Đóng', style: 'cancel' },
          {
            text: 'Xem cộng đồng',
            onPress: () => router.push('/(main)/community' as any),
          },
        ]
      );
    } catch (err: any) {
      Alert.alert('Lỗi', err?.response?.data?.message || 'Không thể đăng bài lên cộng đồng.');
    } finally {
      setIsPublishing(false);
    }
  };

  const handleActionPress = async (actionId: string) => {
    if (!trip) return;

    if (actionId === 'ai-edit') {
      router.push({
        pathname: '/trip-ai-chat' as any,
        params: {
          tripId: String(trip.id),
          destination: params.destination || trip.title,
        },
      });
    } else if (actionId === 'invite' || actionId === 'share') {
      if (!trip.isOwner) {
        Alert.alert(
          'Thông báo',
          'Chỉ trưởng nhóm (người tạo chuyến đi) mới có quyền tạo liên kết mời thành viên.'
        );
        return;
      }
      try {
        setSharingInvite(true);
        const invite = await tripsApi.createInvite(trip.id, 10, 7);
        setInviteData(invite);
        setInviteModalVisible(true);
      } catch (err: any) {
        Alert.alert('Lỗi', err?.response?.data?.message || 'Không thể tạo mã mời.');
      } finally {
        setSharingInvite(false);
      }
    } else if (actionId === 'community-share') {
      handleOpenShareModal();
    }
  };

  const handleCopyInviteLink = async () => {
    if (!inviteData?.inviteUrl) return;
    try {
      await Clipboard.setStringAsync(inviteData.inviteUrl);
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    } catch {
      Alert.alert('Liên kết', inviteData.inviteUrl);
    }
  };

  const handleConfirmPlan = () => {
    if (!trip) return;
    if (trip.status !== 'DRAFT') {
      Alert.alert('Thông báo', 'Kế hoạch này đã được chốt từ trước.');
      return;
    }

    Alert.alert(
      'Chốt kế hoạch',
      'Bạn có chắc muốn chốt kế hoạch này để bắt đầu chuẩn bị chuyến đi?',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Chốt ngay',
          onPress: async () => {
            try {
              setConfirming(true);
              const updated = await tripsApi.confirmPlan(trip.id);
              setTrip((prev) => (prev ? { ...prev, status: updated.status } : null));
              Alert.alert('Thành công', 'Lịch trình đã được chốt chính thức!');
            } catch (err: any) {
              Alert.alert('Lỗi', err?.response?.data?.message || 'Không thể chốt kế hoạch.');
            } finally {
              setConfirming(false);
            }
          },
        },
      ]
    );
  };

  const handleDeletePlace = (placeId: number, placeName: string) => {
    if (!trip) return;
    if (!trip.isOwner) {
      Alert.alert('Thông báo', 'Chỉ chủ kế hoạch mới có quyền xóa địa điểm khỏi lịch trình.');
      return;
    }
    Alert.alert('Xóa địa điểm', `Bạn có chắc muốn xóa "${placeName}" khỏi lịch trình?`, [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xóa',
        style: 'destructive',
        onPress: async () => {
          try {
            await tripsApi.deletePlace(trip.id, placeId);
            const fresh = await tripsApi.getTripDetail(trip.id);
            setTrip(fresh);
            Alert.alert('Thành công', 'Đã xóa địa điểm khỏi lịch trình.');
          } catch (err: any) {
            const errorMsg =
              err?.body?.message ||
              err?.message ||
              err?.response?.data?.message ||
              'Không thể xóa địa điểm.';
            Alert.alert('Không thể xóa', typeof errorMsg === 'string' ? errorMsg : JSON.stringify(errorMsg));
          }
        },
      },
    ]);
  };

  const handleDeleteTrip = () => {
    if (!trip) return;
    Alert.alert(
      'Xóa chuyến đi',
      `Bạn có chắc chắn muốn xóa toàn bộ chuyến đi "${trip.title}"?`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa vĩnh viễn',
          style: 'destructive',
          onPress: async () => {
            try {
              await tripsApi.deleteTrip(trip.id);
              Alert.alert('Đã xóa', 'Chuyến đi đã được xóa thành công.');
              router.replace('/(main)/trip' as any);
            } catch (err: any) {
              Alert.alert('Lỗi', err?.response?.data?.message || 'Không thể xóa chuyến đi.');
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
        <View style={styles.header}>
          <Pressable style={styles.headerBtn} onPress={() => router.back()} hitSlop={10}>
            <Ionicons name="arrow-back" size={24} color="#0058A8" />
          </Pressable>
          <Text style={styles.headerTitle}>Chi tiết kế hoạch</Text>
          <View style={styles.headerBtn} />
        </View>
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#0060A9" />
          <Text style={styles.loadingText}>Đang tải chi tiết chuyến đi...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (error || !trip) {
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
        <View style={styles.header}>
          <Pressable style={styles.headerBtn} onPress={() => router.back()} hitSlop={10}>
            <Ionicons name="arrow-back" size={24} color="#0058A8" />
          </Pressable>
          <Text style={styles.headerTitle}>Chi tiết kế hoạch</Text>
          <View style={styles.headerBtn} />
        </View>
        <View style={styles.centerContainer}>
          <Ionicons name="alert-circle-outline" size={48} color="#EF4444" />
          <Text style={styles.errorTitle}>Lỗi tải dữ liệu</Text>
          <Text style={styles.errorSubtitle}>{error || 'Không tìm thấy chuyến đi.'}</Text>
          <Pressable style={styles.retryBtn} onPress={fetchTripDetail}>
            <Text style={styles.retryBtnText}>Thử lại</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const currentDay = trip.days?.[selectedDayIndex] || trip.days?.[0];
  const places = currentDay?.places || [];

  const timeRangeStr =
    trip.startDate && trip.endDate
      ? `${formatDateVN(trip.startDate)} - ${formatDateVN(trip.endDate)}`
      : trip.startDate
      ? `Khởi hành ${formatDateVN(trip.startDate)}`
      : 'Thời gian linh hoạt';

  const getDayDateStr = (index: number, rawDate?: string | null) => {
    let targetDate: Date | null = null;
    if (rawDate) {
      const d = new Date(rawDate);
      if (!isNaN(d.getTime())) targetDate = d;
    }
    if (!targetDate && trip?.startDate) {
      const base = new Date(trip.startDate);
      if (!isNaN(base.getTime())) {
        targetDate = new Date(base);
        targetDate.setDate(base.getDate() + index);
      }
    }
    if (targetDate) {
      return new Intl.DateTimeFormat('vi-VN', {
        weekday: 'long',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      }).format(targetDate);
    }
    return null;
  };

  const totalEstimatedCost = (trip?.days || []).reduce((acc: number, d: TripDayItem) => {
    const dayCost =
      d.estimatedCost != null && Number(d.estimatedCost) > 0
        ? Number(d.estimatedCost)
        : (d.places || []).reduce((sum, p) => sum + (Number(p.estimatedCost) || 0), 0);
    return acc + dayCost;
  }, 0);

  const estimatedBudget = trip?.estimatedBudget ? Number(trip.estimatedBudget) : 0;
  const totalActualSpent = expenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const remainingBudget = estimatedBudget > 0 ? estimatedBudget - totalActualSpent : null;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      {/* 1. Header */}
      <View style={styles.header}>
        <Pressable style={styles.headerBtn} onPress={() => router.back()} hitSlop={10}>
          <Ionicons name="arrow-back" size={24} color="#0058A8" />
        </Pressable>

        <Text style={styles.headerTitle} numberOfLines={1}>
          {trip.title}
        </Text>

        <Pressable
          style={styles.headerBtn}
          onPress={() => {
            Alert.alert('Tùy chọn', trip.title, [
              {
                text: 'Trò chuyện AI hỗ trợ',
                onPress: () =>
                  router.push({
                    pathname: '/trip-ai-chat' as any,
                    params: {
                      tripId: String(trip.id),
                      destination: params.destination || trip.title,
                    },
                  }),
              },
              { text: 'Xóa chuyến đi', style: 'destructive', onPress: handleDeleteTrip },
              { text: 'Đóng', style: 'cancel' },
            ]);
          }}
          hitSlop={10}
        >
          <Ionicons name="ellipsis-vertical" size={22} color="#0058A8" />
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* 2. Hero Trip Banner Card */}
        <View style={styles.heroBanner}>
          <SmartImage
            source={(trip as any).coverPhoto ? { uri: (trip as any).coverPhoto } : null}
            candidateUris={realPlacePhotos}
            isTripCover={true}
            destination={(trip as any).destination || trip.title}
            style={styles.heroImage}
            resizeMode="cover"
            showIllustrationBadge={true}
            badgePosition="top-left"
          />
          <LinearGradient
            colors={['rgba(0,0,0,0.1)', 'rgba(0,0,0,0.8)']}
            style={styles.heroGradient}
          />

          <View style={styles.heroContent}>
            <View style={styles.heroDateRow}>
              <Ionicons name="calendar-outline" size={14} color="#FFFFFF" />
              <Text style={styles.heroDateText}>{timeRangeStr}</Text>
            </View>

            <View style={styles.heroTitleRow}>
              <Text style={styles.heroTitle} numberOfLines={1}>
                {trip.title}
              </Text>
              <View
                style={[
                  styles.statusBadge,
                  trip.status === 'COMPLETED'
                    ? styles.statusBadgeCompleted
                    : trip.status === 'PLANNING' || trip.status === 'CONFIRMED'
                    ? styles.statusBadgePlanning
                    : styles.statusBadgeDraft,
                ]}
              >
                <Text style={styles.statusBadgeText}>
                  {trip.status === 'COMPLETED'
                    ? 'ĐÃ HOÀN THÀNH'
                    : trip.status === 'PLANNING' || trip.status === 'CONFIRMED'
                    ? 'ĐANG LÊN KẾ HOẠCH'
                    : trip.status === 'CANCELLED'
                    ? 'ĐÃ HỦY'
                    : 'BẢN NHÁP'}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* 2.1 Notice & Action Cards according to Trip Status */}
        {trip.status === 'DRAFT' && (
          <View style={styles.draftCard}>
            <View style={styles.draftCardIcon}>
              <Ionicons name="sparkles" size={20} color="#0060A9" />
            </View>
            <View style={styles.draftCardContent}>
              <Text style={styles.draftCardTitle}>Lịch trình nháp từ AI</Text>
              <Text style={styles.draftCardSubtitle}>
                Bạn có thể sửa đổi cùng AI hoặc chốt kế hoạch để bắt đầu khởi hành.
              </Text>
            </View>
            <Pressable
              style={[styles.confirmBtn, confirming && styles.confirmBtnDisabled]}
              onPress={handleConfirmPlan}
              disabled={confirming}
            >
              <Text style={styles.confirmBtnText}>
                {confirming ? 'Đang chốt...' : 'Chốt lịch'}
              </Text>
            </Pressable>
          </View>
        )}

        {(trip.status === 'PLANNING' || trip.status === 'CONFIRMED') && trip.isOwner && (
          <View style={[styles.draftCard, styles.planningCard]}>
            <View style={[styles.draftCardIcon, styles.planningCardIcon]}>
              <Ionicons name="checkmark-done" size={20} color="#16A34A" />
            </View>
            <View style={styles.draftCardContent}>
              <Text style={[styles.draftCardTitle, styles.planningCardTitle]}>Chuyến đi đã sẵn sàng</Text>
              <Text style={[styles.draftCardSubtitle, styles.planningCardSubtitle]}>
                Đánh dấu hoàn thành khi kết thúc để chia sẻ lên Cộng đồng WEGO.
              </Text>
            </View>
            <Pressable
              style={[styles.confirmBtn, styles.completeBtn, completing && styles.confirmBtnDisabled]}
              onPress={handleCompleteTrip}
              disabled={completing}
            >
              <Text style={styles.confirmBtnText}>
                {completing ? 'Đang lưu...' : 'Hoàn thành'}
              </Text>
            </Pressable>
          </View>
        )}

        {trip.status === 'COMPLETED' && trip.isOwner && (
          <View style={[styles.draftCard, styles.completedCard]}>
            <View style={[styles.draftCardIcon, styles.completedCardIcon]}>
              <Ionicons name="earth" size={20} color="#0284C7" />
            </View>
            <View style={styles.draftCardContent}>
              <Text style={[styles.draftCardTitle, styles.completedCardTitle]}>Chuyến đi đã hoàn thành 🎉</Text>
              <Text style={[styles.draftCardSubtitle, styles.completedCardSubtitle]}>
                Hãy chia sẻ kinh nghiệm và lịch trình này lên Cộng đồng WEGO.
              </Text>
            </View>
            <Pressable
              style={[styles.confirmBtn, styles.shareCommunityBtn]}
              onPress={handleOpenShareModal}
            >
              <Text style={styles.confirmBtnText}>Đăng bài</Text>
            </Pressable>
          </View>
        )}

        {/* 3. Quick Action Buttons */}
        <View style={styles.actionsRow}>
          {PLAN_ACTIONS.map((act) => {
            const isShareLoading = act.id === 'share' && sharingInvite;
            return (
              <Pressable
                key={act.id}
                style={styles.actionCard}
                onPress={() => handleActionPress(act.id)}
                disabled={isShareLoading}
              >
                <View style={styles.actionIconCircle}>
                  {isShareLoading ? (
                    <ActivityIndicator size="small" color="#0058A8" />
                  ) : (
                    <Ionicons name={act.icon} size={18} color="#0058A8" />
                  )}
                </View>
                <Text style={styles.actionCardLabel}>
                  {isShareLoading ? 'Đang tạo...' : act.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* 4. Tabs Navigation */}
        <View style={styles.tabsContainer}>
          {PLAN_TABS.map((tab) => {
            const isActive = activeTab === tab;
            return (
              <Pressable
                key={tab}
                style={[styles.tabBtn, isActive && styles.tabBtnActive]}
                onPress={() => setActiveTab(tab)}
              >
                <Text style={[styles.tabBtnText, isActive && styles.tabBtnTextActive]}>
                  {tab}
                </Text>
                {isActive && <View style={styles.tabIndicator} />}
              </Pressable>
            );
          })}
        </View>

        {/* TAB 1: TIMELINE */}
        {activeTab === 'Timeline' && (
          <View>
            {/* Day selector pills */}
            {trip.days && trip.days.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.daySelectorScroll}
              >
                {trip.days.map((day: TripDayItem, index: number) => {
                  const isSelected = selectedDayIndex === index;
                  return (
                    <Pressable
                      key={day.id || index}
                      style={[styles.dayPill, isSelected && styles.dayPillSelected]}
                      onPress={() => setSelectedDayIndex(index)}
                    >
                      <Text
                        style={[
                          styles.dayPillText,
                          isSelected && styles.dayPillTextSelected,
                        ]}
                      >
                        Ngày {day.dayNumber || index + 1}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}

            {/* Day Header Section */}
            <View style={styles.dayHeaderSection}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.daySectionTitle}>
                  {currentDay?.title || `Ngày ${selectedDayIndex + 1}`}
                </Text>
                {getDayDateStr(selectedDayIndex, currentDay?.date) ? (
                  <Text style={styles.dayDateSubtitle}>
                    {getDayDateStr(selectedDayIndex, currentDay?.date)}
                  </Text>
                ) : null}
              </View>
              <Text style={styles.dayPlacesCount}>{places.length} địa điểm</Text>
            </View>

            {/* Places Timeline */}
            <View style={styles.timelineSection}>
              {places.length === 0 ? (
                <View style={styles.emptyDayContainer}>
                  <Ionicons name="map-outline" size={36} color="#94A3B8" />
                  <Text style={styles.emptyDayText}>
                    Chưa có địa điểm nào trong ngày này.
                  </Text>
                  <Pressable
                    style={styles.addPlaceBtn}
                    onPress={() =>
                      router.push({
                        pathname: '/trip-ai-chat' as any,
                        params: {
                          tripId: String(trip.id),
                          destination: params.destination || trip.title,
                        },
                      })
                    }
                  >
                    <Ionicons name="sparkles" size={14} color="#FFFFFF" />
                    <Text style={styles.addPlaceBtnText}>Nhờ AI gợi ý thêm điểm</Text>
                  </Pressable>
                </View>
              ) : (
                places.map((place: TripPlaceItem, index: number) => {
                  const isFirst = index === 0;
                  const timeText = formatPlaceTime(place, index);
                  const placeName = place.placeCache?.name || place.aiPlaceName || 'Địa điểm tham quan';
                  const placeAddress = place.placeCache?.formattedAddress || place.aiDescription || place.note;
                  const rawPhotoUrl = place.placeCache?.photos?.[0]?.photoUrl;

                  return (
                    <View key={place.id} style={styles.timelineRow}>
                      <View style={styles.timelineTrackCol}>
                        <View
                          style={[
                            styles.timelineNode,
                            isFirst ? styles.timelineNodeActive : styles.timelineNodeMuted,
                          ]}
                        />
                        {index < places.length - 1 && <View style={styles.timelineLine} />}
                      </View>

                      <View style={styles.timelineContentCol}>
                        <View style={styles.timelineHeaderRow}>
                          <View
                            style={[
                              styles.timelineTimeBadge,
                              isFirst ? styles.timeBadgeActive : styles.timeBadgeMuted,
                            ]}
                          >
                            <Ionicons
                              name="time-outline"
                              size={12}
                              color={isFirst ? '#0052B4' : '#64748B'}
                              style={{ marginRight: 4 }}
                            />
                            <Text
                              style={[
                                styles.timelineTimeText,
                                isFirst ? styles.timeTextActive : styles.timeTextMuted,
                              ]}
                            >
                              {timeText}
                            </Text>
                          </View>

                          {trip.isOwner && (
                            <Pressable
                              style={styles.itemMenuBtn}
                              onPress={() =>
                                Alert.alert('Tùy chọn', placeName, [
                                  {
                                    text: 'Xóa địa điểm',
                                    style: 'destructive',
                                    onPress: () => handleDeletePlace(place.id, placeName),
                                  },
                                  { text: 'Đóng', style: 'cancel' },
                                ])
                              }
                              hitSlop={8}
                            >
                              <Ionicons name="ellipsis-vertical" size={16} color="#94A3B8" />
                            </Pressable>
                          )}
                        </View>

                        <Pressable
                          style={({ pressed }) => [
                            styles.activityCard,
                            pressed && { opacity: 0.88, backgroundColor: '#F8FAFC' },
                          ]}
                          onPress={() => {
                            const googlePlaceId = place.placeCache?.googlePlaceId;
                            if (googlePlaceId) {
                              router.push({
                                pathname: '/place-detail',
                                params: {
                                  googlePlaceId,
                                  id: place.placeCacheId ? String(place.placeCacheId) : undefined,
                                  name: placeName,
                                },
                              });
                            } else {
                              router.push({
                                pathname: '/(main)/search',
                                params: {
                                  query: placeName,
                                },
                              });
                            }
                          }}
                        >
                          <SmartImage
                            source={rawPhotoUrl ? { uri: rawPhotoUrl } : null}
                            categoryInfo={{
                              name: placeName,
                              primaryType: place.placeCache?.primaryType,
                            }}
                            style={styles.activityThumb}
                            resizeMode="cover"
                            showIllustrationBadge={true}
                            badgeSize="small"
                            badgePosition="top-left"
                          />
                          <View style={styles.activityInfo}>
                            <Text style={styles.activityTitle} numberOfLines={2}>
                              {placeName}
                            </Text>
                            {placeAddress ? (
                              <View style={styles.locationRow}>
                                <Ionicons name="location-outline" size={13} color="#64748B" />
                                <Text style={styles.locationText} numberOfLines={1}>
                                  {placeAddress}
                                </Text>
                              </View>
                            ) : null}
                            {place.note ? (
                              <Text style={styles.placeNoteText} numberOfLines={2}>
                                💡 {place.note}
                              </Text>
                            ) : null}
                          </View>
                          <View style={{ justifyContent: 'center', paddingRight: 2 }}>
                            <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
                          </View>
                        </Pressable>
                      </View>
                    </View>
                  );
                })
              )}
            </View>
          </View>
        )}

        {/* TAB 2: CHI PHÍ & GHI CHÉP THỰC TẾ */}
        {activeTab === 'Chi phí' && (
          <View style={styles.tabContentContainer}>
            {/* 1. Tổng quan ngân sách & Thực chi */}
            <View style={styles.expenseOverviewCard}>
              <View style={styles.budgetHeaderRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.budgetTitle}>Ngân sách dự kiến</Text>
                  <Text style={styles.budgetSubtitle}>
                    {trip.numberOfPeople ? `Dành cho cả đoàn (${trip.numberOfPeople} người)` : 'Cả chuyến đi'}
                  </Text>
                </View>
                <Text style={styles.budgetPrimaryAmount}>
                  {estimatedBudget > 0
                    ? `${estimatedBudget.toLocaleString('vi-VN')} đ`
                    : 'Chưa đặt ngân sách'}
                </Text>
              </View>

              {/* Progress bar so sánh Đã chi / Ngân sách */}
              {estimatedBudget > 0 && (
                <View style={styles.budgetProgressSection}>
                  <View style={styles.budgetProgressBarBg}>
                    <View
                      style={[
                        styles.budgetProgressBarFill,
                        {
                          width: `${Math.min(100, (totalActualSpent / estimatedBudget) * 100)}%`,
                          backgroundColor:
                            totalActualSpent > estimatedBudget
                              ? '#EF4444'
                              : (totalActualSpent / estimatedBudget) > 0.8
                              ? '#F59E0B'
                              : '#10B981',
                        },
                      ]}
                    />
                  </View>
                  <View style={styles.budgetProgressLabels}>
                    <Text style={styles.budgetProgressSub}>
                      Đã chi {((totalActualSpent / estimatedBudget) * 100).toFixed(0)}% ngân sách
                    </Text>
                    {remainingBudget !== null && (
                      <Text
                        style={[
                          styles.budgetRemainingText,
                          remainingBudget < 0 && styles.budgetOverspentText,
                        ]}
                      >
                        {remainingBudget >= 0
                          ? `Còn lại: ${remainingBudget.toLocaleString('vi-VN')} đ`
                          : `Vượt: ${Math.abs(remainingBudget).toLocaleString('vi-VN')} đ`}
                      </Text>
                    )}
                  </View>
                </View>
              )}

              {/* 2 Thẻ tóm tắt nhanh: Ước tính lịch trình AI - Đã chi thực tế */}
              <View style={styles.statTriplets}>
                <View style={styles.statTripletItem}>
                  <Text style={styles.statTripletLabel}>Ước tính lịch trình AI</Text>
                  <Text style={styles.statTripletValue}>
                    {totalEstimatedCost > 0
                      ? `${totalEstimatedCost.toLocaleString('vi-VN')} đ`
                      : '0 đ'}
                  </Text>
                  <Text style={styles.statTripletHint}>Các điểm ăn uống / vui chơi</Text>
                </View>

                <View style={styles.statTripletDivider} />

                <View style={styles.statTripletItem}>
                  <Text style={styles.statTripletLabel}>Đã chi thực tế</Text>
                  <Text
                    style={[
                      styles.statTripletValue,
                      { color: totalActualSpent > 0 ? '#0066CC' : '#64748B' },
                    ]}
                  >
                    {totalActualSpent > 0
                      ? `${totalActualSpent.toLocaleString('vi-VN')} đ`
                      : '0 đ'}
                  </Text>
                  <Text style={styles.statTripletHint}>
                    {expenses.length} khoản đã ghi
                  </Text>
                </View>
              </View>

              {/* Nút "+ Thêm khoản chi" */}
              <Pressable
                style={styles.addExpenseBtn}
                onPress={handleOpenAddExpense}
                hitSlop={6}
              >
                <Ionicons name="add-circle" size={18} color="#FFFFFF" />
                <Text style={styles.addExpenseBtnText}>+ Thêm khoản chi thực tế</Text>
              </Pressable>
            </View>

            {/* 2. Danh sách các khoản chi thực tế */}
            <View style={styles.expensesListSection}>
              <View style={styles.expensesSectionHeader}>
                <Text style={styles.expensesSectionTitle}>
                  Khoản chi thực tế ({expenses.length})
                </Text>
                {expenses.length > 0 && (
                  <Pressable onPress={handleOpenAddExpense} hitSlop={6}>
                    <Text style={styles.addMoreExpenseText}>+ Thêm mới</Text>
                  </Pressable>
                )}
              </View>

              {loadingExpenses ? (
                <View style={styles.expensesLoading}>
                  <ActivityIndicator size="small" color="#0058A8" />
                  <Text style={styles.expensesLoadingText}>Đang tải chi tiêu...</Text>
                </View>
              ) : expenses.length === 0 ? (
                <View style={styles.emptyExpensesCard}>
                  <View style={styles.emptyExpensesIconWrap}>
                    <Ionicons name="receipt-outline" size={26} color="#94A3B8" />
                  </View>
                  <Text style={styles.emptyExpensesTitle}>Chưa có khoản chi thực tế</Text>
                  <Text style={styles.emptyExpensesSubtitle}>
                    Ghi lại các khoản phát sinh (ăn uống, xăng xe, khách sạn...) để quản lý chi tiêu thuận tiện hơn.
                  </Text>
                  <Pressable
                    style={styles.emptyAddBtn}
                    onPress={handleOpenAddExpense}
                  >
                    <Ionicons name="add" size={16} color="#0058A8" />
                    <Text style={styles.emptyAddBtnText}>Ghi khoản chi đầu tiên</Text>
                  </Pressable>
                </View>
              ) : (
                <View style={styles.expensesListCard}>
                  {expenses.map((item, index) => {
                    const cfg = EXPENSE_CATEGORY_CONFIG[item.category] || EXPENSE_CATEGORY_CONFIG.OTHER;
                    return (
                      <View
                        key={item.id}
                        style={[
                          styles.expenseItemRow,
                          index < expenses.length - 1 && styles.expenseItemBorder,
                        ]}
                      >
                        <View
                          style={[
                            styles.expenseIconWrap,
                            { backgroundColor: cfg.bg },
                          ]}
                        >
                          <Ionicons name={cfg.icon} size={18} color={cfg.color} />
                        </View>

                        <View style={styles.expenseInfo}>
                          <Text style={styles.expenseTitle} numberOfLines={1}>
                            {item.title}
                          </Text>
                          <View style={styles.expenseMetaRow}>
                            <Text style={styles.expenseCategoryBadge}>
                              {cfg.label}
                            </Text>
                            {item.dayNumber ? (
                              <Text style={styles.expenseDayBadge}>
                                Ngày {item.dayNumber}
                              </Text>
                            ) : null}
                            {item.payerName ? (
                              <Text style={styles.expensePayerText} numberOfLines={1}>
                                • {item.payerName}
                              </Text>
                            ) : null}
                          </View>
                          {item.note ? (
                            <Text style={styles.expenseNoteText} numberOfLines={1}>
                              {item.note}
                            </Text>
                          ) : null}
                        </View>

                        <View style={styles.expenseRightCol}>
                          <Text style={styles.expenseAmountText}>
                            {Number(item.amount).toLocaleString('vi-VN')} đ
                          </Text>
                          <View style={styles.expenseActionsRow}>
                            <Pressable
                              style={styles.expenseActionBtn}
                              onPress={() => handleOpenEditExpense(item)}
                              hitSlop={6}
                            >
                              <Ionicons name="pencil" size={14} color="#0284C7" />
                            </Pressable>
                            <Pressable
                              style={styles.expenseActionBtn}
                              onPress={() => handleDeleteExpense(item.id, item.title)}
                              hitSlop={6}
                            >
                              <Ionicons name="trash-outline" size={14} color="#EF4444" />
                            </Pressable>
                          </View>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>

            {/* 3. Dự toán theo lịch trình AI (Chi phí ước tính các điểm) */}
            <View style={styles.costBreakdownList}>
              <View style={styles.itineraryCostHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.costListTitle}>Dự toán lịch trình AI</Text>
                  <Text style={styles.itineraryCostHint}>
                    Ước tính các điểm ăn uống, vé tham quan trong kế hoạch
                  </Text>
                </View>
                <Text style={styles.itineraryCostTotal}>
                  {totalEstimatedCost > 0
                    ? `${totalEstimatedCost.toLocaleString('vi-VN')} đ`
                    : '0 đ'}
                </Text>
              </View>

              {(trip.days || []).map((day: TripDayItem) => {
                const dayCost =
                  day.estimatedCost != null && Number(day.estimatedCost) > 0
                    ? Number(day.estimatedCost)
                    : (day.places || []).reduce(
                        (sum, p) => sum + (Number(p.estimatedCost) || 0),
                        0
                      );
                return (
                  <View key={day.id} style={styles.dayCostRow}>
                    <Text style={styles.dayCostTitle}>Ngày {day.dayNumber}</Text>
                    <Text style={styles.dayCostValue}>
                      {dayCost > 0 ? `${dayCost.toLocaleString('vi-VN')} đ` : '0 đ'}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {/* TAB 3: GHI CHÚ (Hiển thị các thông tin người dùng đã chọn trước khi tạo lịch bằng AI) */}
        {activeTab === 'Ghi chú' && (
          <View style={styles.tabContentContainer}>
            {/* 1. Tiêu chí người dùng đã chọn trước khi tạo lịch bằng AI */}
            <View style={styles.criteriaCard}>
              <View style={styles.criteriaCardHeader}>
                <View style={styles.criteriaHeaderIcon}>
                  <Ionicons name="options-outline" size={20} color="#0058A8" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.criteriaCardTitle}>Thông tin thiết lập trước khi tạo lịch</Text>
                  <Text style={styles.criteriaCardSubtitle}>Các tùy chọn bạn đã cung cấp cho AI</Text>
                </View>
              </View>

              <View style={styles.criteriaGrid}>
                {/* Điểm đến */}
                <View style={styles.criteriaItem}>
                  <View style={styles.criteriaItemIconWrap}>
                    <Ionicons name="location" size={16} color="#0058A8" />
                  </View>
                  <View style={styles.criteriaItemContent}>
                    <Text style={styles.criteriaItemLabel}>Điểm đến</Text>
                    <Text style={styles.criteriaItemValue} numberOfLines={1}>
                      {params.destination || trip.title}
                    </Text>
                  </View>
                </View>

                {/* Số ngày */}
                <View style={styles.criteriaItem}>
                  <View style={styles.criteriaItemIconWrap}>
                    <Ionicons name="calendar" size={16} color="#0284C7" />
                  </View>
                  <View style={styles.criteriaItemContent}>
                    <Text style={styles.criteriaItemLabel}>Số ngày</Text>
                    <Text style={styles.criteriaItemValue}>
                      {trip.days?.length || params.days || 1} ngày
                    </Text>
                  </View>
                </View>

                {/* Số người */}
                <View style={styles.criteriaItem}>
                  <View style={styles.criteriaItemIconWrap}>
                    <Ionicons name="people" size={16} color="#7C3AED" />
                  </View>
                  <View style={styles.criteriaItemContent}>
                    <Text style={styles.criteriaItemLabel}>Số người</Text>
                    <Text style={styles.criteriaItemValue}>
                      {trip.numberOfPeople || params.peopleCount || 1} người
                    </Text>
                  </View>
                </View>

                {/* Ngân sách */}
                <View style={styles.criteriaItem}>
                  <View style={styles.criteriaItemIconWrap}>
                    <Ionicons name="wallet" size={16} color="#16A34A" />
                  </View>
                  <View style={styles.criteriaItemContent}>
                    <Text style={styles.criteriaItemLabel}>Ngân sách</Text>
                    <Text style={styles.criteriaItemValue}>
                      {params.budget ||
                        (trip.estimatedBudget
                          ? `${Number(trip.estimatedBudget).toLocaleString('vi-VN')} đ`
                          : 'Linh hoạt')}
                    </Text>
                  </View>
                </View>

                {/* Phương tiện */}
                <View style={styles.criteriaItem}>
                  <View style={styles.criteriaItemIconWrap}>
                    <Ionicons name="car" size={16} color="#D97706" />
                  </View>
                  <View style={styles.criteriaItemContent}>
                    <Text style={styles.criteriaItemLabel}>Phương tiện</Text>
                    <Text style={styles.criteriaItemValue}>
                      {params.transport || 'Ô tô'}
                    </Text>
                  </View>
                </View>

                {/* Đồng hành / Phong cách */}
                <View style={styles.criteriaItem}>
                  <View style={styles.criteriaItemIconWrap}>
                    <Ionicons name="heart" size={16} color="#E11D48" />
                  </View>
                  <View style={styles.criteriaItemContent}>
                    <Text style={styles.criteriaItemLabel}>Đồng hành</Text>
                    <Text style={styles.criteriaItemValue}>
                      {params.companion || 'Bạn bè'}
                    </Text>
                  </View>
                </View>
              </View>

              {/* Nhu cầu & Sở thích */}
              <View style={styles.criteriaInterestsBox}>
                <View style={styles.criteriaItemIconWrap}>
                  <Ionicons name="sparkles" size={16} color="#0058A8" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.criteriaItemLabel}>Nhu cầu & Sở thích</Text>
                  <Text style={styles.criteriaInterestsText}>
                    {params.interests || 'Khám phá, Ẩm thực, Thư giãn & Chụp ảnh'}
                  </Text>
                </View>
              </View>
            </View>

            {/* 2. Ghi chú hành trình từ AI */}
            <View style={styles.noteCard}>
              <View style={styles.noteCardHeader}>
                <Ionicons name="document-text-outline" size={20} color="#0060A9" />
                <Text style={styles.noteCardTitle}>Ghi chú hành trình từ AI</Text>
              </View>
              <Text style={styles.noteContent}>
                {trip.description ||
                  'Lịch trình đã được AI cân bằng giữa thời gian di chuyển, chi phí và sở thích trải nghiệm của bạn. Hãy chuẩn bị hành lý và sẵn sàng cho chuyến đi tuyệt vời!'}
              </Text>
              <View style={styles.noteMetaRow}>
                <Text style={styles.noteMetaText}>
                  Thời gian: {timeRangeStr}
                </Text>
                <Text style={styles.noteMetaText}>
                  Chế độ hiển thị: {trip.visibility === 'PUBLIC' ? 'Công khai' : 'Riêng tư'}
                </Text>
                <Text style={styles.noteMetaText}>
                  Trạng thái: {trip.status === 'CONFIRMED' ? 'Đã chốt chính thức' : 'Bản nháp đang chỉnh sửa'}
                </Text>
              </View>
            </View>
          </View>
        )}

        <View style={{ height: Spacing.xl }} />
      </ScrollView>

      {/* Share / Invite Modal */}
      <Modal
        visible={inviteModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setInviteModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.inviteModalCard}>
            <LinearGradient
              colors={['#0052B4', '#0070E0']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.inviteModalHeader}
            >
              <View style={styles.inviteHeaderIconWrap}>
                <Ionicons name="people" size={20} color="#FFFFFF" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.inviteModalTitle}>Mời bạn bè tham gia</Text>
                <Text style={styles.inviteModalSubtitle}>Cùng lên kế hoạch và đi du lịch</Text>
              </View>
              <Pressable
                style={styles.inviteModalCloseBtn}
                onPress={() => setInviteModalVisible(false)}
                hitSlop={8}
              >
                <Ionicons name="close" size={20} color="#FFFFFF" />
              </Pressable>
            </LinearGradient>

            <View style={styles.inviteModalBody}>
              {inviteData?.qrCode ? (
                <View style={styles.qrCodeCard}>
                  <Image
                    source={{ uri: inviteData.qrCode }}
                    style={styles.qrCodeImage}
                    resizeMode="contain"
                  />
                  <Text style={styles.qrCodeHint}>Quét mã QR để tham gia ngay</Text>
                </View>
              ) : null}

              {inviteData?.token ? (
                <View style={styles.inviteTokenRow}>
                  <Text style={styles.inviteTokenLabel}>Mã mời:</Text>
                  <Text style={styles.inviteTokenBadge}>{inviteData.token}</Text>
                </View>
              ) : null}

              {inviteData?.inviteUrl ? (
                <View style={styles.inviteLinkContainer}>
                  <Text style={styles.inviteLinkText} numberOfLines={1} ellipsizeMode="middle">
                    {inviteData.inviteUrl}
                  </Text>
                  <Pressable
                    style={[styles.copyBtn, copySuccess && styles.copyBtnSuccess]}
                    onPress={handleCopyInviteLink}
                  >
                    <Ionicons
                      name={copySuccess ? 'checkmark' : 'copy-outline'}
                      size={14}
                      color="#FFFFFF"
                    />
                    <Text style={styles.copyBtnText}>
                      {copySuccess ? 'Đã sao chép' : 'Sao chép'}
                    </Text>
                  </Pressable>
                </View>
              ) : null}

              {inviteData?.expiresAt ? (
                <View style={styles.inviteMetaRow}>
                  <Ionicons name="time-outline" size={13} color="#64748B" />
                  <Text style={styles.inviteMetaText}>
                    Hết hạn: {formatDateVN(inviteData.expiresAt)} • Tối đa 10 người
                  </Text>
                </View>
              ) : null}

              <Pressable
                style={styles.doneBtn}
                onPress={() => setInviteModalVisible(false)}
              >
                <Text style={styles.doneBtnText}>Xong</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* --- SHARE TO COMMUNITY MODAL --- */}
      <Modal
        visible={shareModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setShareModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.shareModalSheet}>
            <View style={styles.modalHeaderRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={styles.shareHeaderIconCircle}>
                  <Ionicons name="earth" size={18} color="#0060A9" />
                </View>
                <Text style={styles.modalTitle}>Chia sẻ lên Cộng đồng</Text>
              </View>
              <Pressable
                style={styles.modalCloseBtn}
                onPress={() => setShareModalVisible(false)}
                hitSlop={10}
              >
                <Ionicons name="close" size={20} color="#64748B" />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 420 }}>
              {/* Trip Preview Box */}
              <View style={styles.shareTripPreviewCard}>
                <SmartImage
                  source={(trip as any).coverPhoto ? { uri: (trip as any).coverPhoto } : null}
                  candidateUris={realPlacePhotos}
                  isTripCover={true}
                  destination={(trip as any).destination || trip.title}
                  style={styles.shareTripPreviewThumb}
                  resizeMode="cover"
                  showIllustrationBadge={false}
                />
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={styles.shareTripPreviewTitle} numberOfLines={1}>
                    {trip.title}
                  </Text>
                  <Text style={styles.shareTripPreviewSubtitle}>
                    {trip.days?.length || 1} ngày • {trip.days?.reduce((acc, d) => acc + (d.places?.length || 0), 0) || 0} địa điểm
                  </Text>
                  <Text style={styles.shareTripPreviewDate}>
                    {timeRangeStr}
                  </Text>
                </View>
              </View>

              {/* Post Title Input */}
              <View style={styles.shareInputGroup}>
                <Text style={styles.shareInputLabel}>Tiêu đề bài viết</Text>
                <TextInput
                  style={styles.shareTextInput}
                  value={postTitle}
                  onChangeText={setPostTitle}
                  placeholder="Tiêu đề bài viết chia sẻ..."
                  placeholderTextColor="#94A3B8"
                  maxLength={150}
                />
              </View>

              {/* Post Content / Caption */}
              <View style={styles.shareInputGroup}>
                <Text style={styles.shareInputLabel}>
                  Cảm nhận & Kinh nghiệm chuyến đi <Text style={{ color: '#EF4444' }}>*</Text>
                </Text>
                <TextInput
                  style={[styles.shareTextInput, styles.shareTextArea]}
                  value={postContent}
                  onChangeText={setPostContent}
                  placeholder="Chia sẻ cảm nhận, lịch trình nổi bật, mẹo du lịch, lưu ý chi phí cho cộng đồng..."
                  placeholderTextColor="#94A3B8"
                  multiline
                  numberOfLines={4}
                  textAlignVertical="top"
                />
              </View>

              {/* Visibility note */}
              <View style={styles.shareVisibilityNote}>
                <Ionicons name="globe-outline" size={14} color="#0284C7" />
                <Text style={styles.shareVisibilityNoteText}>
                  Bài viết sẽ được đăng công khai trên tab Cộng đồng WEGO để mọi người cùng học hỏi lịch trình.
                </Text>
              </View>
            </ScrollView>

            {/* Bottom Actions */}
            <View style={styles.shareModalActionsRow}>
              <Pressable
                style={styles.shareCancelBtn}
                onPress={() => setShareModalVisible(false)}
                disabled={isPublishing}
              >
                <Text style={styles.shareCancelBtnText}>Hủy</Text>
              </Pressable>

              <Pressable
                style={[styles.shareSubmitBtn, isPublishing && styles.shareSubmitBtnDisabled]}
                onPress={handleSubmitPost}
                disabled={isPublishing}
              >
                {isPublishing ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="paper-plane" size={16} color="#FFFFFF" />
                    <Text style={styles.shareSubmitBtnText}>Đăng ngay</Text>
                  </>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* --- MODAL THÊM / SỬA KHOẢN CHI THỰC TẾ --- */}
      <Modal
        visible={expenseModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setExpenseModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalBackdrop}
        >
          <View style={styles.expenseModalSheet}>
            <View style={styles.modalHeaderRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={styles.expenseHeaderIconCircle}>
                  <Ionicons name="wallet" size={18} color="#0058A8" />
                </View>
                <Text style={styles.modalTitleText}>
                  {editingExpense ? 'Sửa khoản chi' : 'Thêm khoản chi thực tế'}
                </Text>
              </View>
              <Pressable onPress={() => setExpenseModalVisible(false)} hitSlop={10}>
                <Ionicons name="close" size={22} color="#64748B" />
              </Pressable>
            </View>

            <ScrollView style={styles.expenseModalScroll} showsVerticalScrollIndicator={false}>
              {/* Tên khoản chi */}
              <View style={styles.shareInputGroup}>
                <Text style={styles.shareInputLabel}>
                  Tên khoản chi <Text style={{ color: '#EF4444' }}>*</Text>
                </Text>
                <TextInput
                  style={styles.shareTextInput}
                  value={expenseFormTitle}
                  onChangeText={setExpenseFormTitle}
                  placeholder="Ví dụ: Ăn trưa hải sản, Thuê xe máy..."
                  placeholderTextColor="#94A3B8"
                />
              </View>

              {/* Số tiền */}
              <View style={styles.shareInputGroup}>
                <Text style={styles.shareInputLabel}>
                  Số tiền (VNĐ) <Text style={{ color: '#EF4444' }}>*</Text>
                </Text>
                <TextInput
                  style={[styles.shareTextInput, { fontSize: 18, fontWeight: '700', color: '#0F172A' }]}
                  value={expenseFormAmount}
                  onChangeText={(text) => {
                    const clean = text.replace(/[^0-9]/g, '');
                    setExpenseFormAmount(clean);
                  }}
                  keyboardType="numeric"
                  placeholder="0"
                  placeholderTextColor="#94A3B8"
                />
                {expenseFormAmount ? (
                  <Text style={styles.expenseAmountHelper}>
                    = {Number(expenseFormAmount).toLocaleString('vi-VN')} đ
                  </Text>
                ) : null}
              </View>

              {/* Danh mục */}
              <View style={styles.shareInputGroup}>
                <Text style={styles.shareInputLabel}>Danh mục chi tiêu</Text>
                <View style={styles.categoryChipsWrap}>
                  {(Object.keys(EXPENSE_CATEGORY_CONFIG) as ExpenseCategory[]).map((cat) => {
                    const cfg = EXPENSE_CATEGORY_CONFIG[cat];
                    const selected = expenseFormCategory === cat;
                    return (
                      <Pressable
                        key={cat}
                        style={[
                          styles.categoryChip,
                          selected && { backgroundColor: cfg.color, borderColor: cfg.color },
                        ]}
                        onPress={() => setExpenseFormCategory(cat)}
                      >
                        <Ionicons
                          name={cfg.icon}
                          size={14}
                          color={selected ? '#FFFFFF' : cfg.color}
                        />
                        <Text
                          style={[
                            styles.categoryChipText,
                            selected && { color: '#FFFFFF', fontWeight: '700' },
                          ]}
                        >
                          {cfg.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Thuộc ngày mấy */}
              {trip?.days && trip.days.length > 0 && (
                <View style={styles.shareInputGroup}>
                  <Text style={styles.shareInputLabel}>Thuộc ngày</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexDirection: 'row' }}>
                    <Pressable
                      style={[
                        styles.dayChip,
                        expenseFormDayNumber === null && styles.dayChipSelected,
                      ]}
                      onPress={() => setExpenseFormDayNumber(null)}
                    >
                      <Text
                        style={[
                          styles.dayChipText,
                          expenseFormDayNumber === null && styles.dayChipTextSelected,
                        ]}
                      >
                        Chung
                      </Text>
                    </Pressable>
                    {trip.days.map((d) => (
                      <Pressable
                        key={d.id}
                        style={[
                          styles.dayChip,
                          expenseFormDayNumber === d.dayNumber && styles.dayChipSelected,
                        ]}
                        onPress={() => setExpenseFormDayNumber(d.dayNumber)}
                      >
                        <Text
                          style={[
                            styles.dayChipText,
                            expenseFormDayNumber === d.dayNumber && styles.dayChipTextSelected,
                          ]}
                        >
                          Ngày {d.dayNumber}
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                </View>
              )}

              {/* Ghi chú */}
              <View style={styles.shareInputGroup}>
                <Text style={styles.shareInputLabel}>Ghi chú (tùy chọn)</Text>
                <TextInput
                  style={[styles.shareTextInput, { height: 60, textAlignVertical: 'top' }]}
                  value={expenseFormNote}
                  onChangeText={setExpenseFormNote}
                  placeholder="Ví dụ: Tên quán, chia đôi với bạn..."
                  placeholderTextColor="#94A3B8"
                  multiline
                />
              </View>

              {/* Người thanh toán (tùy chọn) */}
              <View style={styles.shareInputGroup}>
                <Text style={styles.shareInputLabel}>Người chi trả (tùy chọn)</Text>
                <TextInput
                  style={styles.shareTextInput}
                  value={expenseFormPayer}
                  onChangeText={setExpenseFormPayer}
                  placeholder="Tên người trả tiền (mặc định là bạn)"
                  placeholderTextColor="#94A3B8"
                />
              </View>
            </ScrollView>

            {/* Bottom Actions */}
            <View style={styles.shareModalActionsRow}>
              <Pressable
                style={styles.shareCancelBtn}
                onPress={() => setExpenseModalVisible(false)}
                disabled={submittingExpense}
              >
                <Text style={styles.shareCancelBtnText}>Hủy</Text>
              </Pressable>

              <Pressable
                style={[styles.shareSubmitBtn, submittingExpense && styles.shareSubmitBtnDisabled]}
                onPress={handleSaveExpense}
                disabled={submittingExpense}
              >
                {submittingExpense ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                    <Text style={styles.shareSubmitBtnText}>Lưu khoản chi</Text>
                  </>
                )}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Bottom Navigation Bar */}
      <BottomNavBar activeTab="trip" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: 'transparent',
  },
  headerBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: FontSize.lg,
    fontWeight: '800',
    color: '#0058A8',
    flex: 1,
    textAlign: 'center',
    marginHorizontal: Spacing.sm,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.xxl,
  },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
    gap: 12,
  },
  loadingText: {
    fontSize: FontSize.sm,
    color: '#64748B',
    marginTop: 8,
  },
  errorTitle: {
    fontSize: FontSize.md,
    fontWeight: '700',
    color: '#0F172A',
  },
  errorSubtitle: {
    fontSize: FontSize.sm,
    color: '#64748B',
    textAlign: 'center',
  },
  retryBtn: {
    backgroundColor: '#0060A9',
    paddingHorizontal: Spacing.lg,
    paddingVertical: 10,
    borderRadius: BorderRadius.md,
    marginTop: 8,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: FontSize.sm,
  },

  // 2. Hero Banner Card
  heroBanner: {
    height: 180,
    borderRadius: 20,
    overflow: 'hidden',
    position: 'relative',
    marginTop: Spacing.xs,
    marginBottom: Spacing.sm,
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  heroGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  heroContent: {
    position: 'absolute',
    bottom: 14,
    left: 14,
    right: 14,
    gap: 6,
  },
  heroDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  heroDateText: {
    fontSize: FontSize.xs,
    color: '#FFFFFF',
    fontWeight: '500',
  },
  heroTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  heroTitle: {
    fontSize: FontSize.lg,
    fontWeight: '800',
    color: '#FFFFFF',
    flex: 1,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  statusBadgeConfirmed: {
    backgroundColor: '#16A34A',
  },
  statusBadgePlanning: {
    backgroundColor: '#2563EB',
  },
  statusBadgeCompleted: {
    backgroundColor: '#16A34A',
  },
  statusBadgeCancelled: {
    backgroundColor: '#64748B',
  },
  statusBadgeDraft: {
    backgroundColor: '#D97706',
  },
  statusBadgeText: {
    fontSize: 10,
    color: '#FFFFFF',
    fontWeight: '800',
  },

  // Draft Banner
  draftCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    gap: 10,
    marginBottom: Spacing.sm,
  },
  draftCardIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  draftCardContent: {
    flex: 1,
  },
  draftCardTitle: {
    fontSize: FontSize.xs + 1,
    fontWeight: '700',
    color: '#1E3A8A',
  },
  draftCardSubtitle: {
    fontSize: 11,
    color: '#3B82F6',
    marginTop: 2,
  },
  confirmBtn: {
    backgroundColor: '#0060A9',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  confirmBtnDisabled: {
    opacity: 0.6,
  },
  confirmBtnText: {
    color: '#FFFFFF',
    fontSize: FontSize.xs,
    fontWeight: '700',
  },

  // Planning card
  planningCard: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  planningCardIcon: {
    backgroundColor: '#DCFCE7',
  },
  planningCardTitle: {
    color: '#15803D',
  },
  planningCardSubtitle: {
    color: '#16A34A',
  },
  completeBtn: {
    backgroundColor: '#16A34A',
  },

  // Completed card
  completedCard: {
    backgroundColor: '#F0F9FF',
    borderColor: '#BAE6FD',
  },
  completedCardIcon: {
    backgroundColor: '#E0F2FE',
  },
  completedCardTitle: {
    color: '#0369A1',
  },
  completedCardSubtitle: {
    color: '#0284C7',
  },
  shareCommunityBtn: {
    backgroundColor: '#0284C7',
  },

  // Share Modal Styles
  shareModalSheet: {
    width: '92%',
    maxHeight: '85%',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: Spacing.lg,
    gap: Spacing.sm,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 8,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: Spacing.xs,
  },
  modalTitle: {
    fontSize: FontSize.md,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareHeaderIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#E0F2FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareTripPreviewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: Spacing.sm,
  },
  shareTripPreviewThumb: {
    width: 56,
    height: 56,
    borderRadius: 10,
    backgroundColor: '#E2E8F0',
  },
  shareTripPreviewTitle: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: '#0F172A',
  },
  shareTripPreviewSubtitle: {
    fontSize: FontSize.xs,
    color: '#0284C7',
    fontWeight: '600',
  },
  shareTripPreviewDate: {
    fontSize: 11,
    color: '#64748B',
  },
  shareInputGroup: {
    gap: 6,
    marginBottom: Spacing.sm,
  },
  shareInputLabel: {
    fontSize: FontSize.xs + 0.5,
    fontWeight: '700',
    color: '#334155',
  },
  shareTextInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: FontSize.sm,
    color: '#0F172A',
  },
  shareTextArea: {
    minHeight: 90,
  },
  shareVisibilityNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F0F9FF',
    borderRadius: 10,
    padding: 10,
    marginVertical: 4,
  },
  shareVisibilityNoteText: {
    fontSize: 11,
    color: '#0369A1',
    flex: 1,
    lineHeight: 16,
  },
  shareModalActionsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: Spacing.sm,
  },
  shareCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F1F5F9',
  },
  shareCancelBtnText: {
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: '#64748B',
  },
  shareSubmitBtn: {
    flex: 2,
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0060A9',
  },
  shareSubmitBtnDisabled: {
    opacity: 0.6,
  },
  shareSubmitBtnText: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  // 3. Quick Action Buttons
  actionsRow: {
    flexDirection: 'row',
    gap: 12,
    marginVertical: Spacing.sm,
  },
  actionCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    elevation: 1,
  },
  actionIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#E8F1FC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionCardLabel: {
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: '#334155',
  },

  // 4. Tabs
  tabsContainer: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    marginVertical: Spacing.sm,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    position: 'relative',
  },
  tabBtnActive: {},
  tabBtnText: {
    fontSize: FontSize.sm,
    fontWeight: '500',
    color: '#64748B',
  },
  tabBtnTextActive: {
    color: '#0058A8',
    fontWeight: '700',
  },
  tabIndicator: {
    position: 'absolute',
    bottom: -1,
    height: 2.5,
    width: '80%',
    backgroundColor: '#0058A8',
    borderRadius: 2,
  },

  // Day selector
  daySelectorScroll: {
    gap: 8,
    paddingVertical: 6,
  },
  dayPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  dayPillSelected: {
    backgroundColor: '#0060A9',
    borderColor: '#0060A9',
  },
  dayPillText: {
    fontSize: FontSize.xs + 0.5,
    fontWeight: '600',
    color: '#475569',
  },
  dayPillTextSelected: {
    color: '#FFFFFF',
  },

  // 5. Day Header
  dayHeaderSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: Spacing.xs + 4,
  },
  daySectionTitle: {
    fontSize: FontSize.md,
    fontWeight: '800',
    color: '#0F172A',
    flex: 1,
  },
  dayPlacesCount: {
    fontSize: FontSize.xs,
    color: '#64748B',
    fontWeight: '500',
  },

  // 6. Timeline
  timelineSection: {
    marginTop: Spacing.xs,
    gap: Spacing.xs,
  },
  emptyDayContainer: {
    alignItems: 'center',
    paddingVertical: Spacing.xl,
    gap: 8,
  },
  emptyDayText: {
    fontSize: FontSize.sm,
    color: '#94A3B8',
  },
  addPlaceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0060A9',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    gap: 6,
    marginTop: 4,
  },
  addPlaceBtnText: {
    color: '#FFFFFF',
    fontSize: FontSize.xs,
    fontWeight: '700',
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  timelineTrackCol: {
    width: 24,
    alignItems: 'center',
  },
  timelineNode: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginTop: 4,
  },
  timelineNodeActive: {
    backgroundColor: '#0060A9',
  },
  timelineNodeMuted: {
    backgroundColor: '#CBD5E1',
  },
  timelineLine: {
    width: 1.5,
    backgroundColor: '#E2E8F0',
    flex: 1,
    marginTop: 4,
    minHeight: 60,
  },
  timelineContentCol: {
    flex: 1,
    paddingLeft: 8,
    gap: 8,
    paddingBottom: 14,
  },
  timelineHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dayDateSubtitle: {
    fontSize: FontSize.xs,
    color: '#0060A9',
    fontWeight: '600',
  },
  timelineTimeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
  },
  timeBadgeActive: {
    backgroundColor: '#EBF3FE',
  },
  timeBadgeMuted: {
    backgroundColor: '#F1F5F9',
  },
  timelineTimeText: {
    fontSize: FontSize.xs,
    fontWeight: '700',
  },
  timeTextActive: {
    color: '#0052B4',
  },
  timeTextMuted: {
    color: '#64748B',
  },
  itemMenuBtn: {
    padding: 2,
  },
  activityCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
    elevation: 1,
  },
  activityThumb: {
    width: 68,
    height: 68,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
  },
  activityInfo: {
    flex: 1,
    justifyContent: 'center',
    gap: 4,
  },
  activityTitle: {
    fontSize: FontSize.sm + 0.5,
    fontWeight: '700',
    color: '#0F172A',
    lineHeight: 19,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  locationText: {
    fontSize: FontSize.xs,
    color: '#64748B',
    flex: 1,
  },
  placeNoteText: {
    fontSize: 11,
    color: '#475569',
    fontStyle: 'italic',
  },

  // 7. Members Section
  membersSection: {
    marginTop: Spacing.sm,
    gap: 10,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionHeading: {
    fontSize: FontSize.md,
    fontWeight: '800',
    color: '#0F172A',
  },
  addMemberBtn: {
    padding: 4,
  },
  membersCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  leaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  leaderAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  avatarPlaceholder: {
    backgroundColor: '#0060A9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 18,
  },
  avatarLetterSmall: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  leaderInfo: {
    flex: 1,
    gap: 2,
  },
  leaderName: {
    fontSize: FontSize.base,
    fontWeight: '700',
    color: '#0F172A',
  },
  leaderRole: {
    fontSize: FontSize.xs,
    color: '#0058A8',
    fontWeight: '600',
  },
  memberDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
  },
  otherMemberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  memberAvatarSmall: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  otherMemberRole: {
    fontSize: FontSize.xs,
    color: '#64748B',
  },
  onlyLeaderText: {
    fontSize: FontSize.xs,
    color: '#94A3B8',
    textAlign: 'center',
    paddingVertical: 8,
  },

  // Tab 3 & 4
  tabContentContainer: {
    marginTop: Spacing.sm,
    gap: Spacing.md,
  },
  costSummaryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    gap: 4,
  },
  costSummaryLabel: {
    fontSize: FontSize.xs,
    color: '#64748B',
    fontWeight: '600',
  },
  costSummaryAmount: {
    fontSize: FontSize.xl,
    fontWeight: '800',
    color: '#16A34A',
  },
  costBreakdownList: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  costListTitle: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 4,
  },
  dayCostRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  dayCostTitle: {
    fontSize: FontSize.xs + 1,
    color: '#475569',
  },
  dayCostValue: {
    fontSize: FontSize.xs + 1,
    fontWeight: '700',
    color: '#0F172A',
  },
  noteCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  noteCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  noteCardTitle: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: '#0F172A',
  },
  noteContent: {
    fontSize: FontSize.sm,
    color: '#475569',
    lineHeight: 20,
  },
  noteMetaRow: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 4,
  },
  noteMetaText: {
    fontSize: FontSize.xs,
    color: '#64748B',
  },

  // Criteria Card Styles
  criteriaCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 14,
  },
  criteriaCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  criteriaHeaderIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  criteriaCardTitle: {
    fontSize: FontSize.sm + 1,
    fontWeight: '700',
    color: '#0F172A',
  },
  criteriaCardSubtitle: {
    fontSize: FontSize.xs,
    color: '#64748B',
    marginTop: 2,
  },
  criteriaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
  },
  criteriaItem: {
    width: '48%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 10,
    gap: 8,
  },
  criteriaItemIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  criteriaItemContent: {
    flex: 1,
  },
  criteriaItemLabel: {
    fontSize: FontSize.xs - 1,
    color: '#64748B',
    fontWeight: '500',
  },
  criteriaItemValue: {
    fontSize: FontSize.xs + 1,
    color: '#0F172A',
    fontWeight: '700',
    marginTop: 1,
  },
  criteriaInterestsBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0F9FF',
    borderRadius: 12,
    padding: 12,
    gap: 10,
    borderWidth: 1,
    borderColor: '#BAE6FD',
  },
  criteriaInterestsText: {
    fontSize: FontSize.xs + 1,
    color: '#0369A1',
    fontWeight: '600',
    marginTop: 2,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.lg,
  },
  inviteModalCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 10,
  },
  inviteModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md + 2,
    gap: 12,
  },
  inviteHeaderIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inviteModalTitle: {
    fontSize: FontSize.md,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  inviteModalSubtitle: {
    fontSize: FontSize.xs,
    color: 'rgba(255, 255, 255, 0.85)',
    marginTop: 1,
  },
  inviteModalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inviteModalBody: {
    padding: Spacing.lg,
    alignItems: 'center',
  },
  qrCodeCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    padding: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: Spacing.md,
  },
  qrCodeImage: {
    width: 170,
    height: 170,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
  },
  qrCodeHint: {
    fontSize: FontSize.xs,
    color: '#64748B',
    marginTop: 8,
    fontWeight: '500',
  },
  inviteTokenRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: Spacing.md,
  },
  inviteTokenLabel: {
    fontSize: FontSize.sm,
    color: '#64748B',
    fontWeight: '500',
  },
  inviteTokenBadge: {
    fontSize: FontSize.md,
    fontWeight: '800',
    color: '#0052B4',
    letterSpacing: 2,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 8,
  },
  inviteLinkContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    paddingLeft: 12,
    paddingRight: 4,
    paddingVertical: 4,
    width: '100%',
    marginBottom: Spacing.sm,
  },
  inviteLinkText: {
    flex: 1,
    fontSize: FontSize.xs,
    color: '#475569',
    marginRight: 8,
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0052B4',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 4,
  },
  copyBtnSuccess: {
    backgroundColor: '#16A34A',
  },
  copyBtnText: {
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  inviteMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: Spacing.lg,
  },
  inviteMetaText: {
    fontSize: FontSize.xs,
    color: '#64748B',
  },
  doneBtn: {
    width: '100%',
    backgroundColor: '#0052B4',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  doneBtnText: {
    fontSize: FontSize.sm + 1,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  // --- Chi phí & Khoản chi thực tế ---
  expenseOverviewCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: Spacing.md,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
    marginBottom: Spacing.md,
  },
  budgetHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: Spacing.sm,
  },
  budgetTitle: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: '#0F172A',
  },
  budgetSubtitle: {
    fontSize: FontSize.xs,
    color: '#64748B',
    marginTop: 2,
  },
  budgetPrimaryAmount: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0058A8',
  },
  budgetProgressSection: {
    marginTop: 4,
    marginBottom: 12,
  },
  budgetProgressBarBg: {
    height: 8,
    backgroundColor: '#E2E8F0',
    borderRadius: 4,
    overflow: 'hidden',
  },
  budgetProgressBarFill: {
    height: '100%',
    borderRadius: 4,
  },
  budgetProgressLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  budgetProgressSub: {
    fontSize: FontSize.xs,
    color: '#64748B',
  },
  budgetRemainingText: {
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: '#059669',
  },
  budgetOverspentText: {
    color: '#DC2626',
  },
  statTriplets: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  statTripletItem: {
    flex: 1,
    alignItems: 'center',
  },
  statTripletLabel: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
  },
  statTripletValue: {
    fontSize: FontSize.sm + 1,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 2,
  },
  statTripletHint: {
    fontSize: 10,
    color: '#94A3B8',
    marginTop: 2,
  },
  statTripletDivider: {
    width: 1,
    height: 36,
    backgroundColor: '#E2E8F0',
    marginHorizontal: 8,
  },
  addExpenseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0058A8',
    borderRadius: 12,
    paddingVertical: 11,
    gap: 8,
  },
  addExpenseBtnText: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  expensesListSection: {
    marginTop: 8,
  },
  expensesSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  expensesSectionTitle: {
    fontSize: FontSize.md,
    fontWeight: '700',
    color: '#0F172A',
  },
  addMoreExpenseText: {
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: '#0058A8',
  },
  expensesLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
    gap: 8,
  },
  expensesLoadingText: {
    fontSize: FontSize.xs,
    color: '#64748B',
  },
  emptyExpensesCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyExpensesIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  emptyExpensesTitle: {
    fontSize: FontSize.sm + 1,
    fontWeight: '700',
    color: '#334155',
  },
  emptyExpensesSubtitle: {
    fontSize: FontSize.xs,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 12,
    lineHeight: 18,
  },
  emptyAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EFF6FF',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
  },
  emptyAddBtnText: {
    fontSize: FontSize.xs + 1,
    fontWeight: '700',
    color: '#0058A8',
  },
  expensesListCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  expenseItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
  },
  expenseItemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  expenseIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  expenseInfo: {
    flex: 1,
    marginRight: 8,
  },
  expenseTitle: {
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: '#0F172A',
  },
  expenseMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 3,
  },
  expenseCategoryBadge: {
    fontSize: 11,
    color: '#475569',
    fontWeight: '500',
  },
  expenseDayBadge: {
    fontSize: 11,
    color: '#0284C7',
    backgroundColor: '#E0F2FE',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
    fontWeight: '600',
  },
  expensePayerText: {
    fontSize: 11,
    color: '#64748B',
  },
  expenseNoteText: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
    fontStyle: 'italic',
  },
  expenseRightCol: {
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  expenseAmountText: {
    fontSize: FontSize.sm + 1,
    fontWeight: '700',
    color: '#0F172A',
  },
  expenseActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  expenseActionBtn: {
    padding: 4,
  },
  itineraryCostHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  itineraryCostHint: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  itineraryCostTotal: {
    fontSize: FontSize.md,
    fontWeight: '800',
    color: '#0058A8',
  },

  // Modal thêm / sửa khoản chi
  expenseModalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '85%',
    padding: Spacing.lg,
    width: '100%',
  },
  expenseHeaderIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#E0F2FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitleText: {
    fontSize: FontSize.md,
    fontWeight: '700',
    color: '#0F172A',
  },
  expenseModalScroll: {
    maxHeight: 420,
  },
  expenseAmountHelper: {
    fontSize: FontSize.xs,
    color: '#059669',
    fontWeight: '600',
    marginTop: 4,
  },
  categoryChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
  },
  categoryChipText: {
    fontSize: 12,
    color: '#475569',
    fontWeight: '500',
  },
  dayChip: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  dayChipSelected: {
    backgroundColor: '#0058A8',
    borderColor: '#0058A8',
  },
  dayChipText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  dayChipTextSelected: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
});
