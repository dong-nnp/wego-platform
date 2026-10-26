import { getTripPlaceDetailHref } from '@/lib/place-navigation';
import { useResponsiveStyles, useThemeColor } from '@/lib/theme-provider';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  Share,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from '@/lib/navigation';
import { TripPlanDetailSkeleton } from '@/components/ui/SkeletonPlaceholder';
import { SmartImage } from '@/components/SmartImage';
import { UserAvatar } from '@/components/UserAvatar';
import { InviteQrCode } from '@/components/InviteQrCode';
import { toast } from '@/components/ui/Toast';
import { Colors, BorderRadius, FontSize, Shadow, Spacing } from '@/lib/theme';
import { ConfirmModal, type ConfirmVariant } from '@/components/ui/ConfirmModal';
import { tripsApi, type TripInviteResponse } from '@/features/trips/api/trips.api';
import { communityApi } from '@/features/community/api/community.api';
import {
  hasTripPublication,
  rememberTripPublication,
} from '@/features/community/lib/trip-publication';
import { PostRatingPicker } from '@/features/community/components/PostRatingPicker';
import {
  PostMediaUploader,
  type LocalMediaItem,
} from '@/features/community/components/PostMediaUploader';
import { TripDayMapView } from '@/features/trips/components/TripDayMapView';
import { getFriendlyErrorMessage } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-store';
import type {
  ExpenseCategory,
  TripDayItem,
  TripDetailResponse,
  TripExpenseItem,
  TripPlaceItem,
  TripMemberItem,
  TripSuggestionItem,
  TripSuggestionStatus,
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

function getCalendarMonthTitle(monthOffset: number): string {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() + monthOffset);
  return `Tháng ${d.getMonth() + 1}, ${d.getFullYear()}`;
}

function getCalendarDays(
  monthOffset: number,
): Array<{ dayNum?: number; dateStr?: string; isToday?: boolean }> {
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  const d = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  const year = d.getFullYear();
  const month = d.getMonth();

  const firstDay = (d.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells: Array<{ dayNum?: number; dateStr?: string; isToday?: boolean }> = [];

  for (let i = 0; i < firstDay; i++) {
    cells.push({});
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const isToday = dateStr === todayStr;
    cells.push({ dayNum: day, dateStr, isToday });
  }

  return cells;
}

export default function TripPlanDetailScreen() {
  const styles = useResponsiveStyles(baseStyles, compactStyles);
  const themeColor = useThemeColor();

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
  const insets = useSafeAreaInsets();
  const isTripCompleted = trip?.status === 'COMPLETED';
  const canSendSuggestions = trip?.status === 'DRAFT' || trip?.status === 'PLANNING';
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<(typeof PLAN_TABS)[number]>('Timeline');
  const [selectedDayIndex, setSelectedDayIndex] = useState(0);
  const [timelineViewMode, setTimelineViewMode] = useState<'timeline' | 'map'>('timeline');
  const [confirming, setConfirming] = useState(false);
  const [inviteModalVisible, setInviteModalVisible] = useState(false);
  const [inviteData, setInviteData] = useState<TripInviteResponse | null>(null);
  const [sharingInvite, setSharingInvite] = useState(false);
  const [copySuccess, setCopySuccess] = useState(false);
  const [copyTokenSuccess, setCopyTokenSuccess] = useState(false);

  // Custom Confirm Modal & Header Menu
  const [confirmModal, setConfirmModal] = useState<{
    visible: boolean;
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    variant?: ConfirmVariant;
    icon?: keyof typeof Ionicons.glyphMap;
    onConfirm: () => void | Promise<void>;
  } | null>(null);
  const [confirmModalLoading, setConfirmModalLoading] = useState(false);
  const [headerMenuVisible, setHeaderMenuVisible] = useState(false);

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
  const [postRating, setPostRating] = useState<number | null>(null);
  const [postMediaList, setPostMediaList] = useState<LocalMediaItem[]>([]);
  const [isPublishing, setIsPublishing] = useState(false);
  const publishingRef = useRef(false);
  const publicationRequestRef = useRef(0);
  const [publication, setPublication] = useState<{
    tripId: number;
    status: 'checking' | 'available' | 'published' | 'error';
  } | null>(null);
  const publicationStatus = publication?.tripId === tripId ? publication.status : 'checking';
  const publicationUserId = trip?.userId;
  const canCheckPublication = Boolean(trip?.isOwner && trip.status === 'COMPLETED');

  const refreshPublication = useCallback(async () => {
    if (!tripId || !publicationUserId || !canCheckPublication) return 'error';
    const requestId = ++publicationRequestRef.current;
    setPublication({ tripId, status: 'checking' });
    try {
      const published = await hasTripPublication(publicationUserId, tripId);
      const status = published ? 'published' : 'available';
      if (requestId !== publicationRequestRef.current) return 'error';
      setPublication({ tripId, status });
      return status;
    } catch {
      if (requestId === publicationRequestRef.current) setPublication({ tripId, status: 'error' });
      return 'error';
    }
  }, [tripId, publicationUserId, canCheckPublication]);

  useFocusEffect(
    useCallback(() => {
      void refreshPublication();
      return () => {
        publicationRequestRef.current += 1;
      };
    }, [refreshPublication]),
  );

  // Edit Trip Dates directly (không cần AI)
  const [editDateModalVisible, setEditDateModalVisible] = useState(false);
  const [editStartDate, setEditStartDate] = useState('');
  const [editEndDate, setEditEndDate] = useState('');
  const [editTargetField, setEditTargetField] = useState<'START' | 'END'>('END');
  const [editMonthOffset, setEditMonthOffset] = useState(0);
  const [isSavingDates, setIsSavingDates] = useState(false);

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

  // --- DISCUSSION & MEMBERS STATES ---
  const { user } = useAuth();
  const [members, setMembers] = useState<TripMemberItem[]>([]);
  const [suggestions, setSuggestions] = useState<TripSuggestionItem[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [suggestionInput, setSuggestionInput] = useState('');
  const [submittingSuggestion, setSubmittingSuggestion] = useState(false);
  const [suggestionFilter, setSuggestionFilter] = useState<'ALL' | 'PENDING' | 'APPLIED'>('ALL');

  const fetchMembersAndSuggestions = useCallback(async () => {
    if (!tripId) return;
    try {
      setLoadingSuggestions(true);
      const [membersData, suggestionsData] = await Promise.all([
        tripsApi.getMembers(tripId).catch(() => []),
        tripsApi.getSuggestions(tripId).catch(() => []),
      ]);
      setMembers(membersData);
      setSuggestions(suggestionsData);
    } catch {
      // ignore
    } finally {
      setLoadingSuggestions(false);
    }
  }, [tripId]);

  useFocusEffect(
    useCallback(() => {
      fetchTripDetail();
      fetchExpenses();
      fetchMembersAndSuggestions();
    }, [fetchTripDetail, fetchExpenses, fetchMembersAndSuggestions]),
  );

  const handleOpenAddExpense = () => {
    if (isTripCompleted) return;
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
    if (!editingExpense && isTripCompleted) return;
    const title = expenseFormTitle.trim();
    if (!title) {
      toast.warning('Vui lòng nhập tên khoản chi.', 'Thiếu thông tin');
      return;
    }
    const amount = Number(expenseFormAmount);
    if (isNaN(amount) || amount <= 0) {
      toast.warning('Vui lòng nhập số tiền chi lớn hơn 0.', 'Số tiền không hợp lệ');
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
        setExpenses((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
        toast.success('Đã cập nhật khoản chi.');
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
        toast.success('Đã thêm khoản chi thực tế.');
      }
      setExpenseModalVisible(false);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Không thể lưu khoản chi.');
    } finally {
      setSubmittingExpense(false);
    }
  };

  const handleDeleteExpense = (expenseId: number, title: string) => {
    if (!tripId) return;
    setConfirmModal({
      visible: true,
      title: 'Xóa khoản chi',
      message: `Bạn có chắc muốn xóa "${title}"? Thao tác này sẽ cập nhật lại tổng ngân sách.`,
      confirmText: 'Xóa',
      cancelText: 'Hủy',
      variant: 'danger',
      icon: 'trash-outline',
      onConfirm: async () => {
        try {
          setConfirmModalLoading(true);
          await tripsApi.deleteExpense(tripId, expenseId);
          setExpenses((prev) => prev.filter((e) => e.id !== expenseId));
          toast.success('Đã xóa khoản chi.');
          setConfirmModal(null);
        } catch (err: any) {
          toast.error(getFriendlyErrorMessage(err) || err?.message || 'Không thể xóa khoản chi.');
        } finally {
          setConfirmModalLoading(false);
        }
      },
    });
  };

  const getTripEndDate = (t: TripDetailResponse): Date | null => {
    if (t.endDate) return new Date(t.endDate);
    if (t.startDate) {
      const numDays = t.days && t.days.length > 0 ? t.days.length : 1;
      const start = new Date(t.startDate);
      // ngày kết thúc: ngày bắt đầu + số ngày - 1
      start.setDate(start.getDate() + (numDays - 1));
      return start;
    }
    return null;
  };

  const executeCompleteTrip = async () => {
    if (!trip) return;
    try {
      setCompleting(true);
      const updated = await tripsApi.completeTrip(trip.id);
      setTrip((prev) => (prev ? { ...prev, status: updated.status } : null));
      setConfirmModal({
        visible: true,
        title: '🎉 Chúc mừng!',
        message:
          'Bạn đã hoàn thành chuyến đi thành công. Bạn có muốn chia sẻ trải nghiệm này lên Cộng đồng WEGO ngay bây giờ không?',
        confirmText: 'Chia sẻ ngay',
        cancelText: 'Để sau',
        variant: 'primary',
        icon: 'share-social-outline',
        onConfirm: () => {
          setConfirmModal(null);
          setPostTitle(trip.title);
          setPostContent('');
          setShareModalVisible(true);
        },
      });
    } catch (err: any) {
      toast.error(
        getFriendlyErrorMessage(err) || err?.message || 'Không thể hoàn thành chuyến đi.',
      );
    } finally {
      setCompleting(false);
    }
  };

  const handleOpenEditDateModal = () => {
    if (!trip) return;
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const startStr = trip.startDate
      ? new Date(trip.startDate).toISOString().split('T')[0]
      : todayStr;
    const endObj = getTripEndDate(trip);
    const endStr = endObj
      ? `${endObj.getFullYear()}-${String(endObj.getMonth() + 1).padStart(2, '0')}-${String(endObj.getDate()).padStart(2, '0')}`
      : todayStr;

    setEditStartDate(startStr);
    setEditEndDate(endStr);
    setEditTargetField('END');
    setEditMonthOffset(0);
    setEditDateModalVisible(true);
  };

  const handleSaveNewDates = async () => {
    if (!trip) return;
    if (editStartDate && editEndDate && editEndDate < editStartDate) {
      toast.warning('Ngày kết thúc không thể trước ngày bắt đầu.', 'Lưu ý');
      return;
    }
    try {
      setIsSavingDates(true);
      const updated = await tripsApi.updateTrip(trip.id, {
        startDate: editStartDate,
        endDate: editEndDate,
      });
      setTrip((prev) =>
        prev
          ? {
              ...prev,
              startDate: updated.startDate,
              endDate: updated.endDate,
            }
          : null,
      );
      setEditDateModalVisible(false);
      toast.success('Đã cập nhật lại ngày của chuyến đi thành công!');
    } catch (err: any) {
      toast.error(getFriendlyErrorMessage(err) || 'Không thể cập nhật ngày chuyến đi.');
    } finally {
      setIsSavingDates(false);
    }
  };

  const handleCompleteTrip = () => {
    if (!trip) return;
    if (!trip.isOwner) {
      toast.info('Chỉ chủ chuyến đi mới có quyền đánh dấu hoàn thành chuyến đi.');
      return;
    }
    if (trip.status === 'COMPLETED') {
      toast.info('Chuyến đi này đã được hoàn thành trước đó.');
      return;
    }

    const tripEndDate = getTripEndDate(trip);
    if (tripEndDate) {
      const today = new Date();
      const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      const endStr = `${tripEndDate.getFullYear()}-${String(tripEndDate.getMonth() + 1).padStart(2, '0')}-${String(tripEndDate.getDate()).padStart(2, '0')}`;

      if (todayStr < endStr) {
        // Trước ngày kết thúc
        const dayFormatted = `${String(tripEndDate.getDate()).padStart(2, '0')}/${String(tripEndDate.getMonth() + 1).padStart(2, '0')}`;
        setConfirmModal({
          visible: true,
          title: 'Xác nhận hoàn thành',
          message: `Theo kế hoạch, chuyến đi kết thúc ngày ${dayFormatted}. Bạn vẫn muốn đánh dấu chuyến đi này đã hoàn thành?`,
          confirmText: 'Hoàn thành ngay',
          cancelText: 'Đóng',
          variant: 'primary',
          icon: 'calendar-outline',
          onConfirm: () => {
            setConfirmModal(null);
            executeCompleteTrip();
          },
        });
        return;
      }
    }

    // Đúng hoặc sau ngày kết thúc (hoặc không có ngày)
    setConfirmModal({
      visible: true,
      title: 'Hoàn thành chuyến đi',
      message:
        'Bạn muốn đánh dấu chuyến đi đã hoàn thành để lưu lại kỷ niệm và chia sẻ cùng cộng đồng?',
      confirmText: 'Hoàn thành',
      cancelText: 'Hủy',
      variant: 'primary',
      icon: 'checkmark-circle-outline',
      onConfirm: () => {
        setConfirmModal(null);
        executeCompleteTrip();
      },
    });
  };

  const handleOpenShareModal = async () => {
    if (!trip) return;
    if (!trip.isOwner) {
      toast.info('Chỉ chủ chuyến đi mới có quyền chia sẻ lịch trình lên cộng đồng.');
      return;
    }
    if (trip.status !== 'COMPLETED') {
      toast.info('Chỉ chuyến đi đã hoàn thành mới được đăng lên cộng đồng.');
      return;
    }
    const publicationResult = await refreshPublication();
    if (publicationResult !== 'available') {
      toast.info(
        publicationResult === 'published'
          ? 'Chuyến đi này đã được đăng lên cộng đồng.'
          : 'Chưa kiểm tra được bài đăng của chuyến đi. Vui lòng thử lại.',
      );
      return;
    }
    setPostTitle(trip.title);
    setPostContent('');
    setPostRating(null);
    setPostMediaList([]);
    setShareModalVisible(true);
  };

  const handleSubmitPost = async () => {
    if (!trip || publishingRef.current) return;
    if (!trip.isOwner) {
      toast.info('Chỉ chủ chuyến đi mới có quyền chia sẻ lịch trình lên cộng đồng.');
      return;
    }
    if (trip.status !== 'COMPLETED') {
      toast.info('Chỉ chuyến đi đã hoàn thành mới được đăng lên cộng đồng.');
      return;
    }
    if (!postContent.trim()) {
      toast.warning('Vui lòng nhập cảm nhận hoặc chia sẻ kinh nghiệm cho chuyến đi.', 'Lưu ý');
      return;
    }

    if (postMediaList.some((m) => m.isUploading)) {
      toast.info('Vui lòng đợi các hình ảnh/video tải lên hoàn tất trước khi đăng bài.');
      return;
    }

    const successfulMedia = postMediaList
      .filter((m) => Boolean(m.remoteUrl))
      .map((m, idx) => ({
        url: m.remoteUrl!,
        mediaType: m.type,
        publicId: m.publicId,
        orderIndex: idx,
        thumbnailUrl: m.thumbnailUrl,
      }));

    try {
      publishingRef.current = true;
      setIsPublishing(true);
      const publicationResult = await refreshPublication();
      if (publicationResult !== 'available') {
        toast.info(
          publicationResult === 'published'
            ? 'Chuyến đi này đã được đăng lên cộng đồng.'
            : 'Chưa kiểm tra được bài đăng của chuyến đi. Vui lòng thử lại.',
        );
        return;
      }
      await communityApi.createPost({
        tripId: trip.id,
        title: postTitle.trim() || trip.title,
        content: postContent.trim(),
        experienceRating: postRating,
        media: successfulMedia.length > 0 ? successfulMedia : undefined,
        visibility: 'PUBLIC',
      });
      publicationRequestRef.current += 1;
      await rememberTripPublication(trip.userId, trip.id);
      setPublication({ tripId: trip.id, status: 'published' });
      setShareModalVisible(false);
      setPostMediaList([]);
      setPostRating(null);
      toast.success('Lịch trình của bạn đã được đăng lên Cộng đồng WEGO thành công.');
    } catch (err: any) {
      toast.error(
        getFriendlyErrorMessage(err) || err?.message || 'Không thể đăng bài lên cộng đồng.',
      );
    } finally {
      publishingRef.current = false;
      setIsPublishing(false);
    }
  };

  const handleActionPress = async (actionId: string) => {
    if (!trip) return;

    if (actionId === 'ai-edit') {
      if (!trip.isOwner || isTripCompleted) return;
      router.push({
        pathname: '/trip-ai-chat' as any,
        params: {
          tripId: String(trip.id),
          destination: params.destination || trip.title,
        },
      });
    } else if (actionId === 'invite' || actionId === 'share') {
      if (isTripCompleted) return;
      const isOwner = trip.isOwner || (user?.id && trip.userId === user.id);
      if (!isOwner) {
        toast.info(
          'Chỉ trưởng nhóm (người tạo chuyến đi) mới có quyền tạo liên kết mời thành viên.',
        );
        return;
      }
      try {
        setSharingInvite(true);
        const invite = await tripsApi.createInvite(trip.id, 7);
        setInviteData(invite);
        setInviteModalVisible(true);
      } catch (err: any) {
        toast.error(getFriendlyErrorMessage(err) || err?.message || 'Không thể tạo mã mời.');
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
      toast.success('Đã sao chép liên kết mời vào bộ nhớ tạm.');
      setTimeout(() => setCopySuccess(false), 2000);
    } catch {
      toast.error('Không thể sao chép liên kết.');
    }
  };

  const handleCopyToken = async () => {
    if (!inviteData?.token) return;
    try {
      await Clipboard.setStringAsync(inviteData.token);
      setCopyTokenSuccess(true);
      toast.success('Đã sao chép mã mời vào bộ nhớ tạm.');
      setTimeout(() => setCopyTokenSuccess(false), 2000);
    } catch {
      toast.error('Không thể sao chép mã mời.');
    }
  };

  const handleShareNative = async () => {
    if (!inviteData?.inviteUrl) return;
    try {
      await Share.share({
        title: `Mời tham gia chuyến đi: ${trip?.title || 'WEGO'}`,
        message: `Cùng tham gia chuyến đi "${trip?.title || 'này'}" trên WEGO nhé!\n👉 Nhấp vào link: ${inviteData.inviteUrl}\nHoặc nhập mã mời: ${inviteData.token}`,
        url: inviteData.inviteUrl,
      });
    } catch {
      // ignore
    }
  };

  const handleOpenInviteModal = () => handleActionPress('invite');

  const handleMemberPress = (m: TripMemberItem) => {
    if (!trip) return;
    const isOwner = trip.isOwner || (user?.id && trip.userId === user.id);
    const isSelf = user?.id === m.userId;
    const isMemberLeader = m.role === 'OWNER';

    if (isOwner && !isMemberLeader) {
      setConfirmModal({
        visible: true,
        title: 'Xóa thành viên',
        message: `Bạn có muốn xóa ${m.user?.fullName || 'thành viên này'} khỏi chuyến đi không?`,
        confirmText: 'Xóa khỏi đoàn',
        cancelText: 'Hủy',
        variant: 'danger',
        icon: 'person-remove-outline',
        onConfirm: async () => {
          try {
            setConfirmModalLoading(true);
            await tripsApi.removeMember(trip.id, m.id);
            toast.success('Đã xóa thành viên khỏi chuyến đi.');
            fetchMembersAndSuggestions();
            setConfirmModal(null);
          } catch (err: any) {
            toast.error(
              getFriendlyErrorMessage(err) || err?.message || 'Không thể xóa thành viên.',
            );
          } finally {
            setConfirmModalLoading(false);
          }
        },
      });
    } else if (!isOwner && isSelf) {
      setConfirmModal({
        visible: true,
        title: 'Rời chuyến đi',
        message: 'Bạn có chắc chắn muốn rời khỏi chuyến đi này không?',
        confirmText: 'Rời đi',
        cancelText: 'Ở lại',
        variant: 'danger',
        icon: 'exit-outline',
        onConfirm: async () => {
          try {
            setConfirmModalLoading(true);
            await tripsApi.leaveTrip(trip.id);
            toast.info('Bạn đã rời khỏi chuyến đi.');
            setConfirmModal(null);
            router.replace('/(main)/trip' as any);
          } catch (err: any) {
            toast.error(getFriendlyErrorMessage(err) || err?.message || 'Không thể rời chuyến đi.');
          } finally {
            setConfirmModalLoading(false);
          }
        },
      });
    } else {
      toast.info(
        `Vai trò: ${isMemberLeader ? 'Trưởng nhóm 👑' : 'Thành viên'}`,
        m.user?.fullName || 'Thành viên',
      );
    }
  };

  const handleSendSuggestion = async () => {
    if (!canSendSuggestions) return;
    if (!tripId || !suggestionInput.trim() || submittingSuggestion) return;
    try {
      setSubmittingSuggestion(true);
      await tripsApi.createSuggestion(tripId, { content: suggestionInput.trim() });
      setSuggestionInput('');
      const updated = await tripsApi.getSuggestions(tripId);
      setSuggestions(updated);
      toast.success('Đã gửi góp ý của bạn tới đoàn!');
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Không thể gửi góp ý.';
      toast.error(typeof msg === 'string' ? msg : 'Không thể gửi góp ý.');
    } finally {
      setSubmittingSuggestion(false);
    }
  };

  const handleUpdateSuggestionStatus = async (
    suggestionId: number,
    status: 'APPLIED' | 'DISMISSED',
  ) => {
    if (!tripId) return;
    try {
      await tripsApi.updateSuggestionStatus(tripId, suggestionId, status);
      setSuggestions((prev) => prev.map((s) => (s.id === suggestionId ? { ...s, status } : s)));
      if (status === 'APPLIED') {
        toast.success('Đã đánh dấu tiếp thu góp ý này vào kế hoạch!');
      }
    } catch (err: any) {
      toast.error(getFriendlyErrorMessage(err) || err?.message || 'Không thể cập nhật trạng thái.');
    }
  };

  const handleDeleteSuggestion = (suggestionId: number) => {
    if (!tripId) return;
    setConfirmModal({
      visible: true,
      title: 'Rút lại góp ý',
      message: 'Bạn có chắc muốn rút lại góp ý này không?',
      confirmText: 'Rút lại',
      cancelText: 'Hủy',
      variant: 'danger',
      icon: 'trash-outline',
      onConfirm: async () => {
        try {
          setConfirmModalLoading(true);
          await tripsApi.deleteSuggestion(tripId, suggestionId);
          setSuggestions((prev) => prev.filter((s) => s.id !== suggestionId));
          toast.success('Đã rút lại góp ý thành công.');
          setConfirmModal(null);
        } catch (err: any) {
          toast.error(getFriendlyErrorMessage(err) || err?.message || 'Không thể xóa góp ý.');
        } finally {
          setConfirmModalLoading(false);
        }
      },
    });
  };

  const handleSendSuggestionToAi = (item: TripSuggestionItem) => {
    if (!trip?.isOwner || isTripCompleted) return;
    if (!trip) return;
    router.push({
      pathname: '/trip-ai-chat' as any,
      params: {
        tripId: String(trip.id),
        destination: trip.title,
        initialPrompt: `Góp ý từ ${item.user?.fullName || 'thành viên'}: "${item.content}". Bạn xem xét và điều chỉnh lịch trình phù hợp giúp mình nhé.`,
      },
    });
  };

  const filteredSuggestions = useMemo(() => {
    if (suggestionFilter === 'ALL') return suggestions;
    return suggestions.filter((s) => s.status === suggestionFilter);
  }, [suggestions, suggestionFilter]);

  const handleConfirmPlan = () => {
    if (!trip) return;
    if (!trip.isOwner) return;
    if (trip.status !== 'DRAFT') {
      toast.info('Kế hoạch này đã được chốt từ trước.');
      return;
    }

    setConfirmModal({
      visible: true,
      title: 'Chốt kế hoạch',
      message: 'Bạn có chắc muốn chốt kế hoạch này để bắt đầu chuẩn bị chuyến đi?',
      confirmText: 'Chốt ngay',
      cancelText: 'Hủy',
      variant: 'primary',
      icon: 'checkmark-done-circle-outline',
      onConfirm: async () => {
        try {
          setConfirmModalLoading(true);
          const updated = await tripsApi.confirmPlan(trip.id);
          setTrip((prev) => (prev ? { ...prev, status: updated.status } : null));
          toast.success('Lịch trình đã được chốt chính thức!');
          setConfirmModal(null);
        } catch (err: any) {
          toast.error(getFriendlyErrorMessage(err) || err?.message || 'Không thể chốt kế hoạch.');
        } finally {
          setConfirmModalLoading(false);
        }
      },
    });
  };

  const handleDeletePlace = (placeId: number, placeName: string) => {
    if (!trip) return;
    if (!trip.isOwner) {
      toast.info('Chỉ chủ kế hoạch mới có quyền xóa địa điểm khỏi lịch trình.');
      return;
    }
    setConfirmModal({
      visible: true,
      title: 'Xóa địa điểm',
      message: `Bạn có chắc muốn xóa "${placeName}" khỏi lịch trình?`,
      confirmText: 'Xóa',
      cancelText: 'Hủy',
      variant: 'danger',
      icon: 'trash-outline',
      onConfirm: async () => {
        try {
          setConfirmModalLoading(true);
          await tripsApi.deletePlace(trip.id, placeId);
          const fresh = await tripsApi.getTripDetail(trip.id);
          setTrip(fresh);
          toast.success('Đã xóa địa điểm khỏi lịch trình.');
          setConfirmModal(null);
        } catch (err: any) {
          const errorMsg =
            err?.body?.message ||
            err?.message ||
            err?.response?.data?.message ||
            'Không thể xóa địa điểm.';
          toast.error(typeof errorMsg === 'string' ? errorMsg : 'Không thể xóa địa điểm.');
        } finally {
          setConfirmModalLoading(false);
        }
      },
    });
  };

  const handleDeleteTrip = () => {
    if (!trip) return;
    setConfirmModal({
      visible: true,
      title: 'Xóa chuyến đi',
      message: `Bạn có chắc chắn muốn xóa toàn bộ chuyến đi "${trip.title}"? Dữ liệu lịch trình và chi tiêu sẽ bị xóa vĩnh viễn.`,
      confirmText: 'Xóa vĩnh viễn',
      cancelText: 'Hủy',
      variant: 'danger',
      icon: 'trash-outline',
      onConfirm: async () => {
        try {
          setConfirmModalLoading(true);
          await tripsApi.deleteTrip(trip.id);
          toast.success('Chuyến đi đã được xóa thành công.');
          setConfirmModal(null);
          router.replace('/(main)/trip' as any);
        } catch (err: any) {
          toast.error(getFriendlyErrorMessage(err) || err?.message || 'Không thể xóa chuyến đi.');
        } finally {
          setConfirmModalLoading(false);
        }
      },
    });
  };

  if (loading) {
    return <TripPlanDetailSkeleton />;
  }

  if (error || !trip) {
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
        <View style={styles.header}>
          <Pressable style={styles.headerBtn} onPress={() => router.back()} hitSlop={10}>
            <Ionicons name="arrow-back" size={24} color={themeColor('#0058A8')} />
          </Pressable>
          <Text style={styles.headerTitle}>Chi tiết kế hoạch</Text>
          <View style={styles.headerBtn} />
        </View>
        <View style={styles.centerContainer}>
          <Ionicons name="alert-circle-outline" size={48} color={themeColor('#EF4444')} />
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
          <Ionicons name="arrow-back" size={24} color={themeColor('#0058A8')} />
        </Pressable>

        <Text style={styles.headerTitle} numberOfLines={1}>
          {trip.title}
        </Text>

        <Pressable style={styles.headerBtn} onPress={() => setHeaderMenuVisible(true)} hitSlop={10}>
          <Ionicons name="ellipsis-vertical" size={22} color={themeColor('#0058A8')} />
        </Pressable>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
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
                <Ionicons name="calendar-outline" size={14} color={themeColor('#FFFFFF')} />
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
                <Ionicons name="sparkles" size={20} color={themeColor('#0060A9')} />
              </View>
              <View style={styles.draftCardContent}>
                <Text style={styles.draftCardTitle}>Lịch trình nháp từ AI</Text>
                <Text style={styles.draftCardSubtitle}>
                  {trip.isOwner
                    ? 'Bạn có thể sửa đổi cùng AI hoặc chốt kế hoạch để bắt đầu khởi hành.'
                    : 'Chủ nhóm đang chuẩn bị lịch trình và sẽ chốt kế hoạch khi sẵn sàng.'}
                </Text>
              </View>
              {trip.isOwner && (
                <Pressable
                  style={[styles.confirmBtn, confirming && styles.confirmBtnDisabled]}
                  onPress={handleConfirmPlan}
                  disabled={confirming}
                >
                  <Text style={styles.confirmBtnText}>
                    {confirming ? 'Đang chốt...' : 'Chốt lịch'}
                  </Text>
                </Pressable>
              )}
            </View>
          )}

          {(trip.status === 'PLANNING' || trip.status === 'CONFIRMED') && trip.isOwner && (
            <View style={[styles.draftCard, styles.planningCard]}>
              <View style={[styles.draftCardIcon, styles.planningCardIcon]}>
                <Ionicons name="checkmark-done" size={20} color={themeColor('#16A34A')} />
              </View>
              <View style={styles.draftCardContent}>
                <Text style={[styles.draftCardTitle, styles.planningCardTitle]}>
                  Chuyến đi đã sẵn sàng
                </Text>
                <Text style={[styles.draftCardSubtitle, styles.planningCardSubtitle]}>
                  Đánh dấu hoàn thành khi kết thúc để chia sẻ lên Cộng đồng WEGO.
                </Text>
              </View>
              <Pressable
                style={[
                  styles.confirmBtn,
                  styles.completeBtn,
                  completing && styles.confirmBtnDisabled,
                ]}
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
                <Ionicons name="earth" size={20} color={themeColor('#0284C7')} />
              </View>
              <View style={styles.draftCardContent}>
                <Text style={[styles.draftCardTitle, styles.completedCardTitle]}>
                  Chuyến đi đã hoàn thành 🎉
                </Text>
                <Text style={[styles.draftCardSubtitle, styles.completedCardSubtitle]}>
                  {publicationStatus === 'published'
                    ? 'Chuyến đi này đã được chia sẻ lên Cộng đồng WEGO.'
                    : 'Hãy chia sẻ kinh nghiệm và lịch trình này lên Cộng đồng WEGO.'}
                </Text>
              </View>
              <Pressable
                style={[styles.confirmBtn, styles.shareCommunityBtn]}
                onPress={handleOpenShareModal}
                disabled={publicationStatus === 'checking' || publicationStatus === 'published'}
              >
                <Text style={styles.confirmBtnText}>
                  {publicationStatus === 'published'
                    ? 'Đã đăng'
                    : publicationStatus === 'checking'
                      ? 'Đang kiểm tra...'
                      : publicationStatus === 'error'
                        ? 'Kiểm tra lại'
                        : 'Đăng bài'}
                </Text>
              </Pressable>
            </View>
          )}

          {/* 3. Quick Action Buttons */}
          {trip.isOwner && (
            <View style={styles.actionsRow}>
              {PLAN_ACTIONS.filter(
                (act) =>
                  (act.id !== 'ai-edit' || !isTripCompleted) &&
                  (act.id !== 'invite' || !isTripCompleted) &&
                  (act.id !== 'community-share' ||
                    (trip.isOwner &&
                      trip.status === 'COMPLETED' &&
                      publicationStatus === 'available')),
              ).map((act) => {
                const isShareLoading = (act.id === 'invite' || act.id === 'share') && sharingInvite;
                return (
                  <Pressable
                    key={act.id}
                    style={styles.actionCard}
                    onPress={() => handleActionPress(act.id)}
                    disabled={isShareLoading}
                  >
                    <View style={styles.actionIconCircle}>
                      {isShareLoading ? (
                        <ActivityIndicator size="small" color={themeColor('#0058A8')} />
                      ) : (
                        <Ionicons name={act.icon} size={18} color={themeColor('#0058A8')} />
                      )}
                    </View>
                    <Text style={styles.actionCardLabel}>
                      {isShareLoading ? 'Đang tạo...' : act.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}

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
                          style={[styles.dayPillText, isSelected && styles.dayPillTextSelected]}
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

              {/* View Mode Toggle: Lịch trình vs Bản đồ */}
              <View style={styles.viewModeToggleRow}>
                <Text style={styles.viewModeHintText}>
                  {timelineViewMode === 'timeline'
                    ? 'Xem theo dòng thời gian'
                    : 'Xem vị trí trực quan trên bản đồ'}
                </Text>
                <View style={styles.viewModeToggle}>
                  <Pressable
                    style={[
                      styles.viewModeBtn,
                      timelineViewMode === 'timeline' && styles.viewModeBtnActive,
                    ]}
                    onPress={() => setTimelineViewMode('timeline')}
                  >
                    <Ionicons
                      name="list-outline"
                      size={14}
                      color={themeColor(timelineViewMode === 'timeline' ? '#FFFFFF' : '#64748B')}
                    />
                    <Text
                      style={[
                        styles.viewModeBtnText,
                        timelineViewMode === 'timeline' && styles.viewModeBtnTextActive,
                      ]}
                    >
                      Lịch trình
                    </Text>
                  </Pressable>

                  <Pressable
                    style={[
                      styles.viewModeBtn,
                      timelineViewMode === 'map' && styles.viewModeBtnActive,
                    ]}
                    onPress={() => setTimelineViewMode('map')}
                  >
                    <Ionicons
                      name="map-outline"
                      size={14}
                      color={themeColor(timelineViewMode === 'map' ? '#FFFFFF' : '#64748B')}
                    />
                    <Text
                      style={[
                        styles.viewModeBtnText,
                        timelineViewMode === 'map' && styles.viewModeBtnTextActive,
                      ]}
                    >
                      Bản đồ
                    </Text>
                  </Pressable>
                </View>
              </View>

              {timelineViewMode === 'map' ? (
                <TripDayMapView
                  places={places}
                  dayNumber={selectedDayIndex + 1}
                  dayTitle={currentDay?.title || undefined}
                  onSwitchToTimeline={() => setTimelineViewMode('timeline')}
                  onOpenPlaceDetail={(place) => {
                    const href = getTripPlaceDetailHref(place, params.destination);
                    if (href) router.push(href);
                  }}
                />
              ) : (
                /* Places Timeline */
                <View style={styles.timelineSection}>
                  {places.length === 0 ? (
                    <View style={styles.emptyDayContainer}>
                      <Ionicons name="map-outline" size={36} color={themeColor('#94A3B8')} />
                      <Text style={styles.emptyDayText}>Chưa có địa điểm nào trong ngày này.</Text>
                      {trip.isOwner && !isTripCompleted && (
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
                          <Ionicons name="sparkles" size={14} color={themeColor('#FFFFFF')} />
                          <Text style={styles.addPlaceBtnText}>Nhờ AI gợi ý thêm điểm</Text>
                        </Pressable>
                      )}
                    </View>
                  ) : (
                    places.map((place: TripPlaceItem, index: number) => {
                      const isFirst = index === 0;
                      const timeText = formatPlaceTime(place, index);
                      const isActivity = place.itemType === 'ACTIVITY';
                      const isUnspecified = isActivity && place.locationMode === 'UNSPECIFIED';
                      const isStayAtPrevious =
                        isActivity && place.locationMode === 'STAY_AT_PREVIOUS';
                      const isLinkedActivity = isActivity && place.locationMode === 'LINKED';
                      const hasPlaceDetail = Boolean(
                        getTripPlaceDetailHref(place, params.destination),
                      );

                      let displayName = '';
                      let displaySubtitle = '';
                      let displayLocation = '';
                      let locationIconName:
                        'location-outline' | 'help-circle-outline' | 'bed-outline' =
                        'location-outline';

                      if (isUnspecified) {
                        displayName =
                          place.activityTitle ||
                          place.note ||
                          place.aiPlaceName ||
                          'Thời gian tự do';
                        displayLocation = 'Chưa chốt địa điểm';
                        locationIconName = 'help-circle-outline';
                      } else if (isStayAtPrevious) {
                        displayName = place.activityTitle || 'Nghỉ tại chỗ';
                        const prevPlace = index > 0 ? places[index - 1] : null;
                        const prevPlaceName =
                          place.placeCache?.name ||
                          prevPlace?.placeCache?.name ||
                          prevPlace?.aiPlaceName;
                        displayLocation = prevPlaceName
                          ? `Nghỉ tại: ${prevPlaceName}`
                          : 'Nghỉ tại điểm trước';
                        locationIconName = 'bed-outline';
                      } else if (isLinkedActivity) {
                        displayName = place.activityTitle || place.aiPlaceName || 'Hoạt động';
                        displaySubtitle = place.placeCache?.name || '';
                        displayLocation = place.placeCache?.formattedAddress || '';
                      } else {
                        displayName =
                          place.placeCache?.name || place.aiPlaceName || 'Địa điểm tham quan';
                        displayLocation = place.placeCache?.formattedAddress || '';
                      }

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
                                  color={themeColor(isFirst ? '#0052B4' : '#64748B')}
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
                                  onPress={() => handleDeletePlace(place.id, displayName)}
                                  hitSlop={8}
                                  accessibilityLabel={`Xóa địa điểm ${displayName}`}
                                >
                                  <Ionicons
                                    name="trash-outline"
                                    size={16}
                                    color={themeColor('#94A3B8')}
                                  />
                                </Pressable>
                              )}
                            </View>

                            <Pressable
                              style={({ pressed }) => [
                                styles.activityCard,
                                pressed && {
                                  opacity: 0.88,
                                  backgroundColor: themeColor('#F8FAFC', 'background'),
                                },
                                isUnspecified && {
                                  borderStyle: 'dashed',
                                  borderColor: themeColor('#CBD5E1', 'border'),
                                },
                              ]}
                              onPress={() => {
                                const href = getTripPlaceDetailHref(place, params.destination);
                                if (href) router.push(href);
                              }}
                            >
                              <SmartImage
                                source={rawPhotoUrl ? { uri: rawPhotoUrl } : null}
                                categoryInfo={{
                                  name: place.placeCache?.name || displayName,
                                  primaryType: place.placeCache?.primaryType,
                                }}
                                style={styles.activityThumb}
                                resizeMode="cover"
                                showIllustrationBadge={true}
                                badgeSize="small"
                                badgePosition="top-left"
                              />
                              <View style={styles.activityInfo}>
                                {isActivity && (
                                  <View style={styles.activityBadge}>
                                    <Ionicons
                                      name={
                                        isStayAtPrevious
                                          ? 'bed-outline'
                                          : isUnspecified
                                            ? 'time-outline'
                                            : 'walk-outline'
                                      }
                                      size={11}
                                      color={themeColor('#0052B4')}
                                    />
                                    <Text style={styles.activityBadgeText}>
                                      {isStayAtPrevious
                                        ? 'Nghỉ tại chỗ'
                                        : isUnspecified
                                          ? 'Thời gian tự do'
                                          : 'Hoạt động'}
                                    </Text>
                                  </View>
                                )}
                                <Text style={styles.activityTitle} numberOfLines={2}>
                                  {displayName}
                                </Text>
                                {displaySubtitle ? (
                                  <Text style={styles.activitySubtitle} numberOfLines={1}>
                                    📍 {displaySubtitle}
                                  </Text>
                                ) : null}
                                {displayLocation ? (
                                  <View style={styles.locationRow}>
                                    <Ionicons
                                      name={locationIconName}
                                      size={13}
                                      color={themeColor(isUnspecified ? '#94A3B8' : '#64748B')}
                                    />
                                    <Text
                                      style={[
                                        styles.locationText,
                                        isUnspecified && {
                                          fontStyle: 'italic',
                                          color: themeColor('#94A3B8'),
                                        },
                                      ]}
                                      numberOfLines={1}
                                    >
                                      {displayLocation}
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
                                {hasPlaceDetail && (
                                  <Ionicons
                                    name="chevron-forward"
                                    size={16}
                                    color={themeColor('#94A3B8')}
                                  />
                                )}
                              </View>
                            </Pressable>
                          </View>
                        </View>
                      );
                    })
                  )}
                </View>
              )}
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
                      {trip.numberOfPeople
                        ? `Dành cho cả đoàn (${trip.numberOfPeople} người)`
                        : 'Cả chuyến đi'}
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
                            backgroundColor: themeColor(
                              totalActualSpent > estimatedBudget
                                ? '#EF4444'
                                : totalActualSpent / estimatedBudget > 0.8
                                  ? '#F59E0B'
                                  : '#10B981',
                              'background',
                            ),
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
                        { color: themeColor(totalActualSpent > 0 ? '#0066CC' : '#64748B') },
                      ]}
                    >
                      {totalActualSpent > 0
                        ? `${totalActualSpent.toLocaleString('vi-VN')} đ`
                        : '0 đ'}
                    </Text>
                    <Text style={styles.statTripletHint}>{expenses.length} khoản đã ghi</Text>
                  </View>
                </View>

                {/* Nút "+ Thêm khoản chi" */}
                {!isTripCompleted && (
                  <Pressable
                    style={styles.addExpenseBtn}
                    onPress={handleOpenAddExpense}
                    hitSlop={6}
                  >
                    <Ionicons name="add-circle" size={18} color={themeColor('#FFFFFF')} />
                    <Text style={styles.addExpenseBtnText}>+ Thêm khoản chi thực tế</Text>
                  </Pressable>
                )}
              </View>

              {/* 2. Danh sách các khoản chi thực tế */}
              <View style={styles.expensesListSection}>
                <View style={styles.expensesSectionHeader}>
                  <Text style={styles.expensesSectionTitle}>
                    Khoản chi thực tế ({expenses.length})
                  </Text>
                  {expenses.length > 0 && !isTripCompleted && (
                    <Pressable onPress={handleOpenAddExpense} hitSlop={6}>
                      <Text style={styles.addMoreExpenseText}>+ Thêm mới</Text>
                    </Pressable>
                  )}
                </View>

                {loadingExpenses ? (
                  <View style={styles.expensesLoading}>
                    <ActivityIndicator size="small" color={themeColor('#0058A8')} />
                    <Text style={styles.expensesLoadingText}>Đang tải chi tiêu...</Text>
                  </View>
                ) : expenses.length === 0 ? (
                  <View style={styles.emptyExpensesCard}>
                    <View style={styles.emptyExpensesIconWrap}>
                      <Ionicons name="receipt-outline" size={26} color={themeColor('#94A3B8')} />
                    </View>
                    <Text style={styles.emptyExpensesTitle}>Chưa có khoản chi thực tế</Text>
                    <Text style={styles.emptyExpensesSubtitle}>
                      Ghi lại các khoản phát sinh (ăn uống, xăng xe, khách sạn...) để quản lý chi
                      tiêu thuận tiện hơn.
                    </Text>
                    {!isTripCompleted && (
                      <Pressable style={styles.emptyAddBtn} onPress={handleOpenAddExpense}>
                        <Ionicons name="add" size={16} color={themeColor('#0058A8')} />
                        <Text style={styles.emptyAddBtnText}>Ghi khoản chi đầu tiên</Text>
                      </Pressable>
                    )}
                  </View>
                ) : (
                  <View style={styles.expensesListCard}>
                    {expenses.map((item, index) => {
                      const cfg =
                        EXPENSE_CATEGORY_CONFIG[item.category] || EXPENSE_CATEGORY_CONFIG.OTHER;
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
                              { backgroundColor: themeColor(cfg.bg, 'background') },
                            ]}
                          >
                            <Ionicons name={cfg.icon} size={18} color={themeColor(cfg.color)} />
                          </View>

                          <View style={styles.expenseInfo}>
                            <Text style={styles.expenseTitle} numberOfLines={1}>
                              {item.title}
                            </Text>
                            <View style={styles.expenseMetaRow}>
                              <Text style={styles.expenseCategoryBadge}>{cfg.label}</Text>
                              {item.dayNumber ? (
                                <Text style={styles.expenseDayBadge}>Ngày {item.dayNumber}</Text>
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
                                <Ionicons name="pencil" size={14} color={themeColor('#0284C7')} />
                              </Pressable>
                              <Pressable
                                style={styles.expenseActionBtn}
                                onPress={() => handleDeleteExpense(item.id, item.title)}
                                hitSlop={6}
                              >
                                <Ionicons
                                  name="trash-outline"
                                  size={14}
                                  color={themeColor('#EF4444')}
                                />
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
                          0,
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

          {/* TAB 3: THẢO LUẬN & GÓP Ý KẾ HOẠCH */}
          {activeTab === 'Thảo luận' && (
            <View style={styles.tabContentContainer}>
              {/* 1. Danh sách thành viên trong đoàn */}
              <View style={styles.discussionMembersCard}>
                <View style={styles.discussionSectionHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View style={styles.discussionHeaderIconCircle}>
                      <Ionicons name="people" size={16} color={themeColor('#0058A8')} />
                    </View>
                    <Text style={styles.discussionSectionTitle}>
                      Thành viên ({members.length > 0 ? members.length : trip.members?.length || 1}{' '}
                      người)
                    </Text>
                  </View>
                  {trip.isOwner && !isTripCompleted && (
                    <Pressable
                      style={styles.discussionInviteBtn}
                      onPress={handleOpenInviteModal}
                      hitSlop={6}
                    >
                      <Ionicons name="person-add" size={13} color={themeColor('#0058A8')} />
                      <Text style={styles.discussionInviteBtnText}>+ Mời bạn</Text>
                    </Pressable>
                  )}
                </View>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.membersHorizontalList}
                >
                  {(members.length > 0 ? members : trip.members || []).map((m) => {
                    const isLeader = m.role === 'OWNER';
                    return (
                      <Pressable
                        key={m.id}
                        style={styles.memberAvatarCol}
                        onPress={() => handleMemberPress(m)}
                      >
                        <View style={styles.memberAvatarWrap}>
                          <UserAvatar
                            url={m.user?.id === user?.id ? user?.avatarUrl : m.user?.avatarUrl}
                            name={m.user?.fullName}
                            size={36}
                            style={styles.memberAvatarImg}
                          />
                          {isLeader && (
                            <View style={styles.memberCrownBadge}>
                              <Text style={styles.memberCrownText}>👑</Text>
                            </View>
                          )}
                        </View>
                        <Text style={styles.memberNameText} numberOfLines={1}>
                          {m.user?.fullName || 'Thành viên'}
                        </Text>
                        <Text
                          style={[
                            styles.memberRoleBadge,
                            isLeader ? styles.memberRoleLeader : styles.memberRoleMember,
                          ]}
                        >
                          {isLeader ? 'Trưởng nhóm' : 'Thành viên'}
                        </Text>
                      </Pressable>
                    );
                  })}

                  {/* Nút mời thêm bạn bè */}
                  {trip.isOwner && !isTripCompleted && (
                    <Pressable style={styles.addMemberDashedCard} onPress={handleOpenInviteModal}>
                      <View style={styles.addMemberDashedIcon}>
                        <Ionicons name="add" size={20} color={themeColor('#0058A8')} />
                      </View>
                      <Text style={styles.addMemberDashedText}>Mời thêm</Text>
                    </Pressable>
                  )}
                </ScrollView>
              </View>

              {/* 2. Thảo luận & Góp ý */}
              <View style={styles.discussionFeedCard}>
                <View style={styles.discussionSectionHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View style={styles.discussionHeaderIconCircle}>
                      <Ionicons name="chatbubbles" size={16} color={themeColor('#0058A8')} />
                    </View>
                    <Text style={styles.discussionSectionTitle}>
                      Góp ý lịch trình ({filteredSuggestions.length})
                    </Text>
                  </View>

                  {/* Filter chips */}
                  <View style={styles.suggestionFilterRow}>
                    {(['ALL', 'PENDING', 'APPLIED'] as const).map((filter) => (
                      <Pressable
                        key={filter}
                        style={[
                          styles.suggestionFilterChip,
                          suggestionFilter === filter && styles.suggestionFilterChipActive,
                        ]}
                        onPress={() => setSuggestionFilter(filter)}
                      >
                        <Text
                          style={[
                            styles.suggestionFilterChipText,
                            suggestionFilter === filter && styles.suggestionFilterChipTextActive,
                          ]}
                        >
                          {filter === 'ALL'
                            ? 'Tất cả'
                            : filter === 'PENDING'
                              ? 'Chờ duyệt'
                              : 'Đã nhận'}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>

                {loadingSuggestions ? (
                  <View style={styles.discussionLoading}>
                    <ActivityIndicator size="small" color={themeColor('#0058A8')} />
                    <Text style={styles.discussionLoadingText}>Đang tải góp ý...</Text>
                  </View>
                ) : filteredSuggestions.length === 0 ? (
                  <View style={styles.emptyDiscussionBox}>
                    <View style={styles.emptyDiscussionIconWrap}>
                      <Ionicons
                        name="chatbubble-ellipses-outline"
                        size={28}
                        color={themeColor('#94A3B8')}
                      />
                    </View>
                    <Text style={styles.emptyDiscussionTitle}>
                      {suggestionFilter === 'ALL'
                        ? 'Chưa có góp ý nào'
                        : 'Không có góp ý nào ở mục này'}
                    </Text>
                    <Text style={styles.emptyDiscussionSubtitle}>
                      {trip.isOwner
                        ? 'Mời bạn bè vào chuyến đi để cùng thảo luận, chia sẻ địa điểm yêu thích và thống nhất lịch trình.'
                        : 'Chia sẻ địa điểm yêu thích và góp ý để cùng thống nhất lịch trình với mọi người.'}
                    </Text>
                  </View>
                ) : (
                  <View style={styles.suggestionsList}>
                    {filteredSuggestions.map((item) => {
                      const isAuthor = user?.id === item.userId;
                      const isPending = item.status === 'PENDING';
                      const isApplied = item.status === 'APPLIED';
                      const isDismissed = item.status === 'DISMISSED';

                      return (
                        <View key={item.id} style={styles.suggestionItemCard}>
                          {/* Header: User avatar + name + status badge */}
                          <View style={styles.suggestionItemHeader}>
                            <View style={styles.suggestionUserRow}>
                              <UserAvatar
                                url={isAuthor ? user?.avatarUrl : item.user?.avatarUrl}
                                name={item.user?.fullName}
                                size={32}
                                style={styles.suggestionUserAvatar}
                              />
                              <View style={{ gap: 2 }}>
                                <Text style={styles.suggestionUserName}>
                                  {item.user?.fullName || 'Thành viên'}
                                  {isAuthor ? ' (Bạn)' : ''}
                                </Text>
                                <Text style={styles.suggestionTimeText}>
                                  {formatDateVN(item.createdAt)}
                                </Text>
                              </View>
                            </View>

                            <View
                              style={[
                                styles.suggestionStatusBadge,
                                isPending && styles.suggestionStatusPending,
                                isApplied && styles.suggestionStatusApplied,
                                isDismissed && styles.suggestionStatusDismissed,
                              ]}
                            >
                              <Ionicons
                                name={
                                  isPending
                                    ? 'time-outline'
                                    : isApplied
                                      ? 'checkmark-circle-outline'
                                      : 'close-circle-outline'
                                }
                                size={12}
                                color={themeColor(
                                  isPending ? '#D97706' : isApplied ? '#059669' : '#6B7280',
                                )}
                              />
                              <Text
                                style={[
                                  styles.suggestionStatusText,
                                  isPending && { color: themeColor('#D97706') },
                                  isApplied && { color: themeColor('#059669') },
                                  isDismissed && { color: themeColor('#6B7280') },
                                ]}
                              >
                                {isPending ? 'Chờ xử lý' : isApplied ? 'Đã tiếp thu' : 'Bỏ qua'}
                              </Text>
                            </View>
                          </View>

                          {/* Content */}
                          <Text style={styles.suggestionContentText}>{item.content}</Text>

                          {/* Action Buttons */}
                          <View style={styles.suggestionActionsRow}>
                            {trip.isOwner && isPending && (
                              <>
                                <Pressable
                                  style={styles.suggestionApplyBtn}
                                  onPress={() => handleUpdateSuggestionStatus(item.id, 'APPLIED')}
                                >
                                  <Ionicons
                                    name="checkmark"
                                    size={13}
                                    color={themeColor('#059669')}
                                  />
                                  <Text style={styles.suggestionApplyBtnText}>Tiếp thu</Text>
                                </Pressable>

                                {!isTripCompleted && (
                                  <Pressable
                                    style={styles.suggestionAiBtn}
                                    onPress={() => handleSendSuggestionToAi(item)}
                                  >
                                    <Ionicons
                                      name="sparkles"
                                      size={13}
                                      color={themeColor('#0058A8')}
                                    />
                                    <Text style={styles.suggestionAiBtnText}>Sửa với AI</Text>
                                  </Pressable>
                                )}

                                <Pressable
                                  style={styles.suggestionDismissBtn}
                                  onPress={() => handleUpdateSuggestionStatus(item.id, 'DISMISSED')}
                                >
                                  <Text style={styles.suggestionDismissBtnText}>Bỏ qua</Text>
                                </Pressable>
                              </>
                            )}

                            {isAuthor && isPending && (
                              <Pressable
                                style={styles.suggestionDeleteBtn}
                                onPress={() => handleDeleteSuggestion(item.id)}
                              >
                                <Ionicons
                                  name="trash-outline"
                                  size={13}
                                  color={themeColor('#EF4444')}
                                />
                                <Text style={styles.suggestionDeleteBtnText}>Rút lại</Text>
                              </Pressable>
                            )}
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
            </View>
          )}

          <View style={{ height: Spacing.xl }} />
        </ScrollView>
        {activeTab === 'Thảo luận' && canSendSuggestions && (
          <View
            style={[
              styles.discussionComposer,
              { paddingBottom: Math.max(insets.bottom, Spacing.sm) },
            ]}
          >
            {/* Khung nhập góp ý */}
            <View style={styles.discussionInputBox}>
              <TextInput
                style={styles.discussionTextInput}
                value={suggestionInput}
                onChangeText={setSuggestionInput}
                placeholder={
                  trip.status === 'DRAFT'
                    ? 'Góp ý cho bản nháp trước khi chủ nhóm chốt lịch...'
                    : 'Góp ý đổi quán, đổi điểm check-in, thêm giờ...'
                }
                placeholderTextColor={themeColor(Colors.textMuted)}
                multiline
                maxLength={500}
              />
              <Pressable
                style={[
                  styles.discussionSendBtn,
                  (!suggestionInput.trim() || submittingSuggestion) &&
                    styles.discussionSendBtnDisabled,
                ]}
                onPress={handleSendSuggestion}
                disabled={!suggestionInput.trim() || submittingSuggestion}
              >
                {submittingSuggestion ? (
                  <ActivityIndicator size="small" color={themeColor('#FFFFFF')} />
                ) : (
                  <Ionicons name="paper-plane" size={16} color={themeColor('#FFFFFF')} />
                )}
              </Pressable>
            </View>
          </View>
        )}
      </KeyboardAvoidingView>

      {/* Share / Invite Modal */}
      <Modal
        visible={inviteModalVisible && !isTripCompleted}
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
                <Ionicons name="people" size={20} color={themeColor('#FFFFFF')} />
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
                <Ionicons name="close" size={20} color={themeColor('#FFFFFF')} />
              </Pressable>
            </LinearGradient>

            <View style={styles.inviteModalBody}>
              {inviteData?.inviteUrl ? (
                <View style={styles.qrCodeCard}>
                  <InviteQrCode value={inviteData.inviteUrl} />
                  <Text style={styles.qrCodeHint}>Quét mã QR để tham gia ngay</Text>
                </View>
              ) : null}

              {inviteData?.token ? (
                <View style={styles.inviteTokenCard}>
                  <View style={styles.inviteTokenTopRow}>
                    <Text style={styles.inviteTokenLabel}>Mã mời tham gia</Text>
                    <Pressable
                      style={[
                        styles.inviteTokenCopySmall,
                        copyTokenSuccess && styles.copyBtnSuccess,
                      ]}
                      onPress={handleCopyToken}
                      hitSlop={6}
                    >
                      <Ionicons
                        name={copyTokenSuccess ? 'checkmark' : 'copy-outline'}
                        size={12}
                        color={themeColor(copyTokenSuccess ? '#FFFFFF' : '#0058A8')}
                      />
                      <Text
                        style={[
                          styles.inviteTokenCopySmallText,
                          copyTokenSuccess && styles.copyBtnSuccessText,
                        ]}
                      >
                        {copyTokenSuccess ? 'Đã chép' : 'Sao chép'}
                      </Text>
                    </Pressable>
                  </View>
                  <View style={styles.inviteTokenBadgeWrap}>
                    <Text
                      style={styles.inviteTokenCode}
                      selectable
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.7}
                    >
                      {inviteData.token}
                    </Text>
                  </View>
                </View>
              ) : null}

              {inviteData?.inviteUrl ? (
                <>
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
                        color={themeColor('#FFFFFF')}
                      />
                      <Text style={styles.copyBtnText}>{copySuccess ? 'Đã chép' : 'Sao chép'}</Text>
                    </Pressable>
                  </View>

                  <Pressable style={styles.shareNativeBtn} onPress={handleShareNative}>
                    <Ionicons name="share-social-outline" size={16} color={themeColor('#0058A8')} />
                    <Text style={styles.shareNativeBtnText}>Chia sẻ qua Zalo, Messenger...</Text>
                  </Pressable>
                </>
              ) : null}

              {inviteData?.expiresAt ? (
                <View style={styles.inviteMetaRow}>
                  <Ionicons name="time-outline" size={13} color={themeColor('#64748B')} />
                  <Text style={styles.inviteMetaText}>
                    Hết hạn: {formatDateVN(inviteData.expiresAt)}
                  </Text>
                </View>
              ) : null}

              <Pressable style={styles.doneBtn} onPress={() => setInviteModalVisible(false)}>
                <Text style={styles.doneBtnText}>Xong</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* --- SHARE TO COMMUNITY MODAL --- */}
      <Modal
        visible={
          shareModalVisible &&
          trip.isOwner &&
          trip.status === 'COMPLETED' &&
          publicationStatus !== 'published'
        }
        transparent
        animationType="slide"
        onRequestClose={() => setShareModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.shareModalSheet}>
            <View style={styles.modalHeaderRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={styles.shareHeaderIconCircle}>
                  <Ionicons name="earth" size={18} color={themeColor('#0060A9')} />
                </View>
                <Text style={styles.modalTitle}>Chia sẻ lên Cộng đồng</Text>
              </View>
              <Pressable
                style={styles.modalCloseBtn}
                onPress={() => setShareModalVisible(false)}
                hitSlop={10}
              >
                <Ionicons name="close" size={20} color={themeColor('#64748B')} />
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
                    {trip.days?.length || 1} ngày •{' '}
                    {trip.days?.reduce((acc, d) => acc + (d.places?.length || 0), 0) || 0} địa điểm
                  </Text>
                  <Text style={styles.shareTripPreviewDate}>{timeRangeStr}</Text>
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
                  placeholderTextColor={themeColor(Colors.textMuted)}
                  maxLength={150}
                />
              </View>

              {/* Post Content / Caption */}
              <View style={styles.shareInputGroup}>
                <Text style={styles.shareInputLabel}>
                  Cảm nhận & Kinh nghiệm chuyến đi{' '}
                  <Text style={{ color: themeColor('#EF4444') }}>*</Text>
                </Text>
                <TextInput
                  style={[styles.shareTextInput, styles.shareTextArea]}
                  value={postContent}
                  onChangeText={setPostContent}
                  placeholder="Chia sẻ cảm nhận, lịch trình nổi bật, mẹo du lịch, lưu ý chi phí cho cộng đồng..."
                  placeholderTextColor={themeColor(Colors.textMuted)}
                  multiline
                  numberOfLines={4}
                  textAlignVertical="top"
                />
              </View>

              {/* Chấm điểm trải nghiệm (1-5 sao, tùy chọn) */}
              <PostRatingPicker value={postRating} onChange={setPostRating} />

              {/* Tải lên ảnh / video thực tế */}
              <PostMediaUploader mediaItems={postMediaList} onChangeMedia={setPostMediaList} />

              {/* Visibility note */}
              <View style={styles.shareVisibilityNote}>
                <Ionicons name="globe-outline" size={14} color={themeColor('#0284C7')} />
                <Text style={styles.shareVisibilityNoteText}>
                  Bài viết sẽ được đăng công khai trên tab Cộng đồng WEGO để mọi người cùng học hỏi
                  lịch trình.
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
                  <ActivityIndicator size="small" color={themeColor('#FFFFFF')} />
                ) : (
                  <>
                    <Ionicons name="paper-plane" size={16} color={themeColor('#FFFFFF')} />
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
        visible={expenseModalVisible && (Boolean(editingExpense) || !isTripCompleted)}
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
                  <Ionicons name="wallet" size={18} color={themeColor('#0058A8')} />
                </View>
                <Text style={styles.modalTitleText}>
                  {editingExpense ? 'Sửa khoản chi' : 'Thêm khoản chi thực tế'}
                </Text>
              </View>
              <Pressable onPress={() => setExpenseModalVisible(false)} hitSlop={10}>
                <Ionicons name="close" size={22} color={themeColor('#64748B')} />
              </Pressable>
            </View>

            <ScrollView style={styles.expenseModalScroll} showsVerticalScrollIndicator={false}>
              {/* Tên khoản chi */}
              <View style={styles.shareInputGroup}>
                <Text style={styles.shareInputLabel}>
                  Tên khoản chi <Text style={{ color: themeColor('#EF4444') }}>*</Text>
                </Text>
                <TextInput
                  style={styles.shareTextInput}
                  value={expenseFormTitle}
                  onChangeText={setExpenseFormTitle}
                  placeholder="Ví dụ: Ăn trưa hải sản, Thuê xe máy..."
                  placeholderTextColor={themeColor(Colors.textMuted)}
                />
              </View>

              {/* Số tiền */}
              <View style={styles.shareInputGroup}>
                <Text style={styles.shareInputLabel}>
                  Số tiền (VNĐ) <Text style={{ color: themeColor('#EF4444') }}>*</Text>
                </Text>
                <TextInput
                  style={[
                    styles.shareTextInput,
                    { fontSize: 18, fontWeight: '700', color: themeColor('#0F172A') },
                  ]}
                  value={expenseFormAmount}
                  onChangeText={(text) => {
                    const clean = text.replace(/[^0-9]/g, '');
                    setExpenseFormAmount(clean);
                  }}
                  keyboardType="numeric"
                  placeholder="0"
                  placeholderTextColor={themeColor(Colors.textMuted)}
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
                          selected && {
                            backgroundColor: themeColor(cfg.color, 'background'),
                            borderColor: themeColor(cfg.color, 'border'),
                          },
                        ]}
                        onPress={() => setExpenseFormCategory(cat)}
                      >
                        <Ionicons
                          name={cfg.icon}
                          size={14}
                          color={themeColor(selected ? '#FFFFFF' : cfg.color)}
                        />
                        <Text
                          style={[
                            styles.categoryChipText,
                            selected && { color: themeColor('#FFFFFF'), fontWeight: '700' },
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
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={{ flexDirection: 'row' }}
                  >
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
                  placeholderTextColor={themeColor(Colors.textMuted)}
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
                  placeholderTextColor={themeColor(Colors.textMuted)}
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
                  <ActivityIndicator size="small" color={themeColor('#FFFFFF')} />
                ) : (
                  <>
                    <Ionicons name="checkmark" size={16} color={themeColor('#FFFFFF')} />
                    <Text style={styles.shareSubmitBtnText}>Lưu khoản chi</Text>
                  </>
                )}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal Chỉnh Sửa Ngày Chuyến Đi Trực Tiếp (Không qua AI) */}
      <Modal
        visible={editDateModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setEditDateModalVisible(false)}
      >
        <View style={styles.calendarModalOverlay}>
          <View style={styles.calendarModalContent}>
            {/* Header */}
            <View style={styles.calendarModalHeader}>
              <View>
                <Text style={styles.calendarModalTitle}>Chỉnh sửa thời gian</Text>
                <Text style={styles.calendarModalSub}>
                  Cập nhật ngày bắt đầu / kết thúc của chuyến đi
                </Text>
              </View>
              <Pressable
                onPress={() => setEditDateModalVisible(false)}
                style={styles.calendarModalCloseIcon}
              >
                <Ionicons name="close" size={22} color={themeColor('#64748B')} />
              </Pressable>
            </View>

            {/* Target Field Switcher: START or END */}
            <View style={styles.editDateToggleRow}>
              <Pressable
                style={[
                  styles.editDateToggleBtn,
                  editTargetField === 'START' && styles.editDateToggleBtnActive,
                ]}
                onPress={() => setEditTargetField('START')}
              >
                <Text style={styles.editDateToggleLabel}>Bắt đầu</Text>
                <Text
                  style={[
                    styles.editDateToggleValue,
                    editTargetField === 'START' && styles.editDateToggleValueActive,
                  ]}
                >
                  {editStartDate ? formatDateVN(editStartDate) : 'Chưa đặt'}
                </Text>
              </Pressable>

              <View style={styles.editDateArrow}>
                <Ionicons name="arrow-forward" size={16} color={themeColor('#94A3B8')} />
              </View>

              <Pressable
                style={[
                  styles.editDateToggleBtn,
                  editTargetField === 'END' && styles.editDateToggleBtnActive,
                ]}
                onPress={() => setEditTargetField('END')}
              >
                <Text style={styles.editDateToggleLabel}>Kết thúc</Text>
                <Text
                  style={[
                    styles.editDateToggleValue,
                    editTargetField === 'END' && styles.editDateToggleValueActive,
                  ]}
                >
                  {editEndDate ? formatDateVN(editEndDate) : 'Chưa đặt'}
                </Text>
              </Pressable>
            </View>

            {/* Calendar Controls */}
            <View style={styles.calendarNavRow}>
              <Pressable
                onPress={() => setEditMonthOffset((m) => Math.max(-12, m - 1))}
                style={styles.calendarNavBtn}
              >
                <Ionicons name="chevron-back" size={18} color={themeColor('#0058A8')} />
              </Pressable>
              <Text style={styles.calendarMonthTitle}>
                {getCalendarMonthTitle(editMonthOffset)}
              </Text>
              <Pressable
                onPress={() => setEditMonthOffset((m) => Math.min(12, m + 1))}
                style={styles.calendarNavBtn}
              >
                <Ionicons name="chevron-forward" size={18} color={themeColor('#0058A8')} />
              </Pressable>
            </View>

            {/* Week days header */}
            <View style={styles.calendarWeekDaysRow}>
              {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((d) => (
                <Text key={d} style={styles.calendarWeekDayText}>
                  {d}
                </Text>
              ))}
            </View>

            {/* Days Grid */}
            <View style={styles.calendarDaysGrid}>
              {getCalendarDays(editMonthOffset).map((dayObj, i) => {
                if (!dayObj.dateStr) {
                  return <View key={i} style={styles.calendarDayCell} />;
                }
                const isSelectedStart = editStartDate === dayObj.dateStr;
                const isSelectedEnd = editEndDate === dayObj.dateStr;
                const isInRange =
                  editStartDate &&
                  editEndDate &&
                  dayObj.dateStr > editStartDate &&
                  dayObj.dateStr < editEndDate;

                return (
                  <Pressable
                    key={i}
                    style={[
                      styles.calendarDayCell,
                      (isSelectedStart || isSelectedEnd) && styles.calendarDayCellSelected,
                      isInRange && styles.calendarDayCellInRange,
                    ]}
                    onPress={() => {
                      if (editTargetField === 'START') {
                        setEditStartDate(dayObj.dateStr!);
                        if (editEndDate && dayObj.dateStr! > editEndDate) {
                          setEditEndDate(dayObj.dateStr!);
                        }
                      } else {
                        if (editStartDate && dayObj.dateStr! < editStartDate) {
                          setEditStartDate(dayObj.dateStr!);
                        }
                        setEditEndDate(dayObj.dateStr!);
                      }
                    }}
                  >
                    <Text
                      style={[
                        styles.calendarDayText,
                        (isSelectedStart || isSelectedEnd) && styles.calendarDayTextSelected,
                        isInRange && styles.calendarDayTextInRange,
                        dayObj.isToday &&
                          !(isSelectedStart || isSelectedEnd) && {
                            color: themeColor('#0058A8'),
                            fontWeight: '700',
                          },
                      ]}
                    >
                      {dayObj.dayNum}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Modal Actions */}
            <View style={styles.calendarModalActionsRow}>
              <Pressable
                style={styles.calendarCancelBtn}
                onPress={() => setEditDateModalVisible(false)}
                disabled={isSavingDates}
              >
                <Text style={styles.calendarCancelBtnText}>Hủy</Text>
              </Pressable>

              <Pressable
                style={[styles.calendarSaveBtn, isSavingDates && styles.calendarSaveBtnDisabled]}
                onPress={handleSaveNewDates}
                disabled={isSavingDates}
              >
                {isSavingDates ? (
                  <ActivityIndicator size="small" color={themeColor('#FFFFFF')} />
                ) : (
                  <>
                    <Ionicons name="checkmark" size={16} color={themeColor('#FFFFFF')} />
                    <Text style={styles.calendarSaveBtnText}>Lưu thay đổi</Text>
                  </>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Header Menu Options Modal */}
      <Modal
        visible={headerMenuVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setHeaderMenuVisible(false)}
      >
        <Pressable style={styles.menuOverlay} onPress={() => setHeaderMenuVisible(false)}>
          <Pressable style={styles.menuCard} onPress={(e) => e.stopPropagation()}>
            <View style={styles.menuHeader}>
              <Text style={styles.menuTitle}>Tùy chọn chuyến đi</Text>
              <Pressable onPress={() => setHeaderMenuVisible(false)} hitSlop={8}>
                <Ionicons name="close" size={20} color={themeColor('#64748B')} />
              </Pressable>
            </View>

            {trip.isOwner && !isTripCompleted && (
              <Pressable
                style={styles.menuItem}
                onPress={() => {
                  setHeaderMenuVisible(false);
                  router.push({
                    pathname: '/trip-ai-chat' as any,
                    params: {
                      tripId: String(trip.id),
                      destination: params.destination || trip.title,
                    },
                  });
                }}
              >
                <View
                  style={[
                    styles.menuItemIcon,
                    { backgroundColor: themeColor('#EFF6FF', 'background') },
                  ]}
                >
                  <Ionicons name="chatbubbles-outline" size={20} color={themeColor('#0058A8')} />
                </View>
                <View style={styles.menuItemContent}>
                  <Text style={styles.menuItemLabel}>Trò chuyện AI hỗ trợ</Text>
                  <Text style={styles.menuItemHint}>Hỏi đáp lịch trình, gợi ý điểm đến</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={themeColor('#94A3B8')} />
              </Pressable>
            )}

            {trip.isOwner && (
              <Pressable
                style={styles.menuItem}
                onPress={() => {
                  setHeaderMenuVisible(false);
                  handleDeleteTrip();
                }}
              >
                <View
                  style={[
                    styles.menuItemIcon,
                    { backgroundColor: themeColor('#FEE2E2', 'background') },
                  ]}
                >
                  <Ionicons name="trash-outline" size={20} color={themeColor('#DC2626')} />
                </View>
                <View style={styles.menuItemContent}>
                  <Text style={[styles.menuItemLabel, { color: themeColor('#DC2626') }]}>
                    Xóa chuyến đi
                  </Text>
                  <Text style={styles.menuItemHint}>Xóa vĩnh viễn toàn bộ dữ liệu</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={themeColor('#94A3B8')} />
              </Pressable>
            )}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Global Confirm Modal */}
      {confirmModal && (
        <ConfirmModal
          visible={confirmModal.visible}
          title={confirmModal.title}
          message={confirmModal.message}
          confirmText={confirmModal.confirmText}
          cancelText={confirmModal.cancelText}
          variant={confirmModal.variant}
          icon={confirmModal.icon}
          loading={confirmModalLoading}
          onConfirm={confirmModal.onConfirm}
          onCancel={() => {
            if (!confirmModalLoading) setConfirmModal(null);
          }}
        />
      )}
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  menuOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  menuCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 8,
    gap: 12,
  },
  menuHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  menuTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 12,
    gap: 12,
  },
  menuItemIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  menuItemContent: {
    flex: 1,
  },
  menuItemLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E293B',
  },
  menuItemHint: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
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
    flexShrink: 1,
    textAlign: 'center',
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
    gap: 8,
    flexWrap: 'wrap',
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

  // View Mode Toggle (Lịch trình / Bản đồ)
  viewModeToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
    gap: Spacing.xs,
  },
  viewModeHintText: {
    fontSize: 11,
    color: '#64748B',
    flex: 1,
  },
  viewModeToggle: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: BorderRadius.full,
    padding: 3,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  viewModeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
  },
  viewModeBtnActive: {
    backgroundColor: '#0058A8',
    ...Shadow.card,
  },
  viewModeBtnText: {
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: '#64748B',
  },
  viewModeBtnTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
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
    minWidth: 0,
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
    minWidth: 0,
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
  activityBadge: {
    maxWidth: '100%',
    alignSelf: 'flex-start',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: '#EFF6FF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 2,
  },
  activityBadgeText: {
    flexShrink: 1,
    fontSize: 10,
    fontWeight: '700',
    color: '#0052B4',
    textTransform: 'uppercase',
  },
  activitySubtitle: {
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: '#334155',
  },
  linkPlaceChip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: '#FEF3C7',
    borderWidth: 0.5,
    borderColor: '#F59E0B',
    marginTop: 4,
  },
  linkPlaceChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#B45309',
  },

  // 7. Members Section
  membersSection: {
    marginTop: Spacing.sm,
    gap: 10,
  },
  sectionHeaderRow: {
    gap: 8,
    flexWrap: 'wrap',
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
  qrCodeHint: {
    fontSize: FontSize.xs,
    color: '#64748B',
    marginTop: 8,
    fontWeight: '500',
  },
  inviteTokenCard: {
    width: '100%',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    marginBottom: Spacing.sm,
  },
  inviteTokenTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  inviteTokenLabel: {
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  inviteTokenCopySmall: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  inviteTokenCopySmallText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0058A8',
  },
  inviteTokenBadgeWrap: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingVertical: 8,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inviteTokenCode: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0052B4',
    letterSpacing: 0.5,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    textAlign: 'center',
    width: '100%',
  },
  copyBtnSuccessText: {
    color: '#FFFFFF',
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
  shareNativeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingVertical: 10,
    paddingHorizontal: 16,
    gap: 6,
    marginBottom: Spacing.md,
    width: '100%',
  },
  shareNativeBtnText: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: '#0058A8',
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
    gap: 8,
    flexWrap: 'wrap',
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
    gap: 6,
    flexWrap: 'wrap',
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
    gap: 8,
    flexWrap: 'wrap',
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
    minWidth: 0,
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

  // --- Thảo luận & Góp ý Kế hoạch ---
  discussionMembersCard: {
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
  discussionSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  discussionHeaderIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#E0F2FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  discussionSectionTitle: {
    fontSize: FontSize.sm + 1,
    fontWeight: '700',
    color: '#0F172A',
  },
  discussionInviteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EFF6FF',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  discussionInviteBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0058A8',
  },
  membersHorizontalList: {
    paddingVertical: 4,
    gap: 12,
    alignItems: 'center',
  },
  memberAvatarCol: {
    alignItems: 'center',
    width: 68,
  },
  memberAvatarWrap: {
    position: 'relative',
    width: 44,
    height: 44,
    borderRadius: 22,
    marginBottom: 4,
  },
  memberAvatarImg: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  memberAvatarFallback: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  memberAvatarInitial: {
    fontSize: 16,
    fontWeight: '700',
    color: '#475569',
  },
  memberCrownBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    width: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#FCD34D',
  },
  memberCrownText: {
    fontSize: 10,
  },
  memberNameText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#1E293B',
    textAlign: 'center',
    maxWidth: 66,
  },
  memberRoleBadge: {
    fontSize: 10,
    marginTop: 2,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
    fontWeight: '600',
  },
  memberRoleLeader: {
    color: '#D97706',
    backgroundColor: '#FEF3C7',
  },
  memberRoleMember: {
    color: '#64748B',
    backgroundColor: '#F1F5F9',
  },
  addMemberDashedCard: {
    width: 60,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 4,
  },
  addMemberDashedIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: '#93C5FD',
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F0F9FF',
    marginBottom: 4,
  },
  addMemberDashedText: {
    fontSize: 11,
    color: '#0058A8',
    fontWeight: '600',
  },
  discussionFeedCard: {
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
  },
  suggestionFilterRow: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    gap: 6,
  },
  suggestionFilterChip: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
  },
  suggestionFilterChipActive: {
    backgroundColor: '#0058A8',
  },
  suggestionFilterChipText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
  },
  suggestionFilterChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  discussionLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
    gap: 8,
  },
  discussionLoadingText: {
    fontSize: FontSize.xs,
    color: '#64748B',
  },
  emptyDiscussionBox: {
    paddingVertical: 28,
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  emptyDiscussionIconWrap: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  emptyDiscussionTitle: {
    fontSize: FontSize.sm + 1,
    fontWeight: '700',
    color: '#334155',
  },
  emptyDiscussionSubtitle: {
    fontSize: FontSize.xs,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 18,
  },
  suggestionsList: {
    gap: 10,
    marginTop: 4,
    marginBottom: 16,
  },
  suggestionItemCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
  },
  suggestionItemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  suggestionUserRow: {
    minWidth: 0,
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  suggestionUserAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  suggestionAvatarFallback: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  suggestionAvatarInitial: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },
  suggestionUserName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  suggestionTimeText: {
    fontSize: 11,
    color: '#94A3B8',
  },
  suggestionStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 6,
  },
  suggestionStatusPending: {
    backgroundColor: '#FEF3C7',
  },
  suggestionStatusApplied: {
    backgroundColor: '#D1FAE5',
  },
  suggestionStatusDismissed: {
    backgroundColor: '#F3F4F6',
  },
  suggestionStatusText: {
    fontSize: 11,
    fontWeight: '600',
  },
  suggestionContentText: {
    fontSize: FontSize.sm,
    color: '#334155',
    lineHeight: 20,
  },
  suggestionActionsRow: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  suggestionApplyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  suggestionApplyBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#059669',
  },
  suggestionAiBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  suggestionAiBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0058A8',
  },
  suggestionDismissBtn: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  suggestionDismissBtnText: {
    fontSize: 11,
    color: '#94A3B8',
    fontWeight: '500',
  },
  suggestionDeleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  suggestionDeleteBtnText: {
    fontSize: 11,
    color: '#EF4444',
    fontWeight: '600',
  },
  discussionComposer: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    backgroundColor: '#F8FAFC',
  },
  discussionInputBox: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: '#F1F5F9',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 6,
    gap: 8,
  },
  discussionTextInput: {
    flex: 1,
    maxHeight: 80,
    fontSize: FontSize.sm,
    color: '#0F172A',
    paddingVertical: 6,
  },
  discussionSendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#0058A8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  discussionSendBtnDisabled: {
    backgroundColor: '#CBD5E1',
  },

  // --- Edit Date Modal styles ---
  calendarModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.md,
  },
  calendarModalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    width: '100%',
    maxWidth: 380,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 8,
  },
  calendarModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  calendarModalTitle: {
    fontSize: FontSize.md + 1,
    fontWeight: '800',
    color: '#0F172A',
  },
  calendarModalSub: {
    fontSize: FontSize.xs,
    color: '#64748B',
    marginTop: 2,
  },
  calendarModalCloseIcon: {
    padding: 4,
  },
  editDateToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 14,
    padding: 4,
    marginBottom: 16,
  },
  editDateToggleBtn: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  editDateToggleBtnActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  editDateToggleLabel: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
    marginBottom: 2,
  },
  editDateToggleValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  editDateToggleValueActive: {
    color: '#0058A8',
  },
  editDateArrow: {
    paddingHorizontal: 6,
  },
  calendarNavRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  calendarNavBtn: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: '#EFF6FF',
  },
  calendarMonthTitle: {
    fontSize: FontSize.sm + 1,
    fontWeight: '700',
    color: '#0F172A',
  },
  calendarWeekDaysRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  calendarWeekDayText: {
    width: '14.28%',
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '700',
    color: '#94A3B8',
  },
  calendarDaysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-around',
    marginBottom: 16,
  },
  calendarDayCell: {
    aspectRatio: 1,
    width: '14.28%',
    height: undefined,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: 2,
  },
  calendarDayCellSelected: {
    backgroundColor: '#0058A8',
  },
  calendarDayCellInRange: {
    backgroundColor: '#E0F2FE',
    borderRadius: 6,
  },
  calendarDayText: {
    fontSize: 13,
    color: '#334155',
    fontWeight: '500',
  },
  calendarDayTextSelected: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  calendarDayTextInRange: {
    color: '#0369A1',
    fontWeight: '600',
  },
  calendarModalActionsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 6,
  },
  calendarCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
  },
  calendarCancelBtnText: {
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: '#64748B',
  },
  calendarSaveBtn: {
    flex: 2,
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0058A8',
  },
  calendarSaveBtnDisabled: {
    opacity: 0.6,
  },
  calendarSaveBtnText: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});

const compactStyles = StyleSheet.create({
  header: { paddingHorizontal: 16 },
  scrollContent: { paddingHorizontal: 16 },
  activityThumb: { width: 48, height: 48 },
  activityCard: { gap: 8, padding: 8 },
  expenseItemRow: { flexWrap: 'wrap', gap: 8 },
  expenseRightCol: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  draftCard: { flexWrap: 'wrap' },
});
