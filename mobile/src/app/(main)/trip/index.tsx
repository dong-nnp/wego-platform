import { useResponsiveStyles, useThemeColor } from '@/lib/theme-provider';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import { router } from '@/lib/navigation';
import { parseTripInviteToken } from '@/lib/trip-invite';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  FlatList,
  KeyboardAvoidingView,
  Keyboard,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MainTopBar } from '@/components/MainTopBar';
import { BorderRadius, Colors, FontSize, Shadow, Spacing } from '@/lib/theme';
import { useAuth } from '@/lib/auth-store';
import { tripsApi } from '@/features/trips/api/trips.api';
import { toast } from '@/components/ui/Toast';
import { placesApi } from '@/features/places/api/places.api';
import { SmartImage } from '@/components/SmartImage';
import type { PlaceSearchResultItem, TripSummaryItem } from '@/lib/types/api.types';
import { getFriendlyErrorMessage } from '@/lib/api-client';
import { RequestTimeoutError } from '@/lib/request-timeout';
import { TRAVEL_NEEDS, TRAVEL_COMPANIONS, TRANSPORTATION_OPTIONS } from './data';
import { TripListSkeleton } from '@/components/ui/SkeletonPlaceholder';
import { ConfirmModal, type ConfirmVariant } from '@/components/ui/ConfirmModal';
import { InviteQrScanner } from '@/features/trips/components/InviteQrScanner';
import type { TripLoadingParams } from '@/features/trips/lib/trip-form-navigation';

const TRIP_FORM_PARAMS = [
  'destination',
  'tripName',
  'googlePlaceId',
  'placeCacheId',
  'days',
  'budget',
  'numberOfPeople',
  'travelCompanion',
  'transportations',
  'arrivalTime',
  'returnDepartureTime',
  'interests',
  'startDate',
  'selectedPlaceIds',
  'suggestedPlaceNames',
  'failed',
  'failReason',
] as const;

function formatDisplayDate(dateStr: string): string {
  try {
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      const days = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
      const dayName = days[d.getDay()];
      return `${dayName}, ${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return dateStr;
  } catch {
    return dateStr;
  }
}

function getTodayStr(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function getRelativeDateStr(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getCalendarMonthTitle(monthOffset: number): string {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() + monthOffset);
  return `Tháng ${d.getMonth() + 1}, ${d.getFullYear()}`;
}

function getCalendarDays(
  monthOffset: number,
): Array<{ dayNum?: number; dateStr?: string; isToday?: boolean; isPast?: boolean }> {
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  const d = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  const year = d.getFullYear();
  const month = d.getMonth();

  const firstDay = (d.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells: Array<{ dayNum?: number; dateStr?: string; isToday?: boolean; isPast?: boolean }> =
    [];

  for (let i = 0; i < firstDay; i++) {
    cells.push({});
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const isPast = dateStr < todayStr;
    const isToday = dateStr === todayStr;
    cells.push({ dayNum: day, dateStr, isToday, isPast });
  }

  return cells;
}

export interface SelectedTripPlace {
  id: string | number;
  googlePlaceId: string;
  name: string;
  image: string;
  address?: string;
}

export default function TripScreen() {
  const styles = useResponsiveStyles(baseStyles, compactStyles);
  const themeColor = useThemeColor();
  const { height: windowHeight } = useWindowDimensions();

  const { user, updateUser, refreshProfile } = useAuth();
  const userId = user?.id;
  const navigation = useNavigation<{
    setParams(params: Record<string, string | undefined>): void;
  }>();
  const params = useLocalSearchParams<{
    destination?: string;
    tripName?: string;
    transportations?: string;
    arrivalTime?: string;
    returnDepartureTime?: string;
    googlePlaceId?: string;
    placeCacheId?: string;
    days?: string;
    budget?: string;
    view?: 'my-trips' | 'create';
    numberOfPeople?: string;
    travelCompanion?: string;
    interests?: string;
    startDate?: string;
    selectedPlaceIds?: string;
    suggestedPlaceNames?: string;
    failed?: string;
    failReason?: string;
  }>();

  const [viewMode, setViewMode] = useState<'my-trips' | 'create'>('my-trips');

  // --- MY TRIPS STATE ---
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'OWNER' | 'MEMBER'>('ALL');
  const [myTrips, setMyTrips] = useState<TripSummaryItem[]>([]);
  const [loadingTrips, setLoadingTrips] = useState(true);
  const [refreshingTrips, setRefreshingTrips] = useState(false);
  const [tripsError, setTripsError] = useState('');

  // --- FAILURE BANNER STATE ---
  const [failedTripNotice, setFailedTripNotice] = useState<{
    destination?: string;
    reason?: string;
  } | null>(null);
  const prevGeneratingIdsRef = useRef<number[]>([]);

  // --- JOIN TRIP STATE ---
  const [joinModalVisible, setJoinModalVisible] = useState(false);
  const [joinInput, setJoinInput] = useState('');
  const [joiningTrip, setJoiningTrip] = useState(false);
  const [scanQrVisible, setScanQrVisible] = useState(false);
  const joinInFlightRef = useRef(false);

  useFocusEffect(
    useCallback(
      () => () => {
        setScanQrVisible(false);
        setJoinModalVisible(false);
      },
      [],
    ),
  );

  // --- CUSTOM CONFIRM MODAL ---
  const [confirmModal, setConfirmModal] = useState<{
    visible: boolean;
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    variant?: ConfirmVariant;
    icon?: keyof typeof Ionicons.glyphMap;
    loading?: boolean;
    onConfirm: () => void | Promise<void>;
  } | null>(null);
  const [confirmModalLoading, setConfirmModalLoading] = useState(false);

  // --- CREATE TRIP STATE ---
  const [tripName, setTripName] = useState('');
  const [numberOfDays, setNumberOfDays] = useState(3);
  const [startDateStr, setStartDateStr] = useState(getTodayStr());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [calendarMonthOffset, setCalendarMonthOffset] = useState(0);
  const [peopleCount, setPeopleCount] = useState(2);
  const [budget, setBudget] = useState(10); // 10 Million VNĐ
  const [sliderWidth, setSliderWidth] = useState(300);
  const sliderWidthRef = useRef(300);
  const safeBudget =
    typeof budget === 'number' && !isNaN(budget) && budget >= 1
      ? Math.min(30, Math.round(budget))
      : 10;

  const updateBudgetFromX = useCallback((clientXOrLocationX: number) => {
    const width = sliderWidthRef.current > 0 ? sliderWidthRef.current : 300;
    const ratio = Math.max(0, Math.min(1, clientXOrLocationX / width));
    const val = Math.max(1, Math.min(30, Math.round(ratio * 30)));
    if (!isNaN(val)) {
      setBudget(val);
    }
  }, []);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => {
        const ne = evt.nativeEvent as any;
        const x = typeof ne.locationX === 'number' ? ne.locationX : ne.offsetX;
        if (typeof x === 'number' && !isNaN(x)) {
          updateBudgetFromX(x);
        }
      },
      onPanResponderMove: (evt) => {
        const ne = evt.nativeEvent as any;
        const x = typeof ne.locationX === 'number' ? ne.locationX : ne.offsetX;
        if (typeof x === 'number' && !isNaN(x)) {
          updateBudgetFromX(x);
        }
      },
    }),
  ).current;

  const handleSliderPress = (e: any) => {
    let clickX: number | undefined;

    // Hỗ trợ Web: lấy tọa độ chuẩn từ getBoundingClientRect
    if (Platform.OS === 'web') {
      const rect = e.currentTarget?.getBoundingClientRect?.();
      const clientX = e.nativeEvent?.clientX ?? e.clientX;
      if (rect && typeof clientX === 'number' && !isNaN(clientX)) {
        clickX = clientX - rect.left;
      }
    }

    // Fallback cho native hoặc khi không lấy được rect
    if (clickX === undefined || isNaN(clickX)) {
      const ne = e.nativeEvent || {};
      clickX = typeof ne.locationX === 'number' ? ne.locationX : ne.offsetX;
    }

    if (typeof clickX === 'number' && !isNaN(clickX)) {
      updateBudgetFromX(clickX);
    }
  };
  const [selectedPlaces, setSelectedPlaces] = useState<SelectedTripPlace[]>([]);
  const [selectedNeeds, setSelectedNeeds] = useState<string[]>([]);
  const [selectedCompanion, setSelectedCompanion] = useState<string>('COUPLE');
  const [selectedTransports, setSelectedTransports] = useState<string[]>(['PLANE']);
  const [arrivalTime, setArrivalTime] = useState('');
  const [returnDepartureTime, setReturnDepartureTime] = useState('');
  const [showAdvancedTimes, setShowAdvancedTimes] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSubmittingPlanRef = useRef(false);
  const [submittedTripParams, setSubmittedTripParams] = useState<TripLoadingParams | null>(null);

  // Search Places Modal state
  const [searchModalVisible, setSearchModalVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PlaceSearchResultItem[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const searchDebounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchReqSeqRef = useRef<number>(0);

  const resetSubmittedForm = () => {
    searchReqSeqRef.current++;
    if (searchDebounceTimerRef.current) clearTimeout(searchDebounceTimerRef.current);
    searchDebounceTimerRef.current = null;
    setTripName('');
    setNumberOfDays(3);
    setStartDateStr(getTodayStr());
    setShowDatePicker(false);
    setCalendarMonthOffset(0);
    setPeopleCount(2);
    setBudget(10);
    setSelectedPlaces([]);
    setSelectedNeeds([]);
    setSelectedCompanion('COUPLE');
    setSelectedTransports(['PLANE']);
    setArrivalTime('');
    setReturnDepartureTime('');
    setShowAdvancedTimes(false);
    setSearchModalVisible(false);
    setSearchQuery('');
    setSearchResults([]);
    setSearchLoading(false);
    setFailedTripNotice(null);
    setViewMode('my-trips');
    // Clear old AI/retry params as well, so returning to this route cannot refill the form.
    const clearedParams: Record<string, string | undefined> = { view: 'my-trips' };
    for (const key of TRIP_FORM_PARAMS) clearedParams[key] = undefined;
    navigation.setParams(clearedParams);
  };

  const hasPrefillParams = TRIP_FORM_PARAMS.some((key) => Boolean(params[key]));
  useEffect(() => {
    if (!submittedTripParams || params.view !== 'my-trips' || hasPrefillParams) return;
    // Let the cleared route commit to navigation history before opening the loading screen.
    const timer = setTimeout(() => {
      setSubmittedTripParams(null);
      router.push({ pathname: '/trip-loading', params: submittedTripParams });
    }, 0);
    return () => clearTimeout(timer);
  }, [submittedTripParams, params.view, hasPrefillParams]);

  useEffect(() => {
    return () => {
      searchReqSeqRef.current++;
      if (searchDebounceTimerRef.current) {
        clearTimeout(searchDebounceTimerRef.current);
      }
    };
  }, []);

  // Pre-fill from navigation params (e.g., from AI Chatbot draft)
  useEffect(() => {
    if (
      params.destination ||
      params.days ||
      params.budget ||
      params.view === 'create' ||
      params.numberOfPeople ||
      params.travelCompanion ||
      params.interests ||
      params.startDate ||
      params.selectedPlaceIds ||
      params.suggestedPlaceNames
    ) {
      setViewMode('create');
      if (params.tripName) {
        setTripName(params.tripName);
      } else if (params.destination) {
        setTripName((prev) => (prev.trim() ? prev : `Chuyến đi ${params.destination}`));
      }
      if (params.days && !isNaN(Number(params.days))) {
        setNumberOfDays(Math.max(1, Math.min(14, Number(params.days))));
      }
      if (params.budget && !isNaN(Number(params.budget))) {
        setBudget(Math.max(1, Number(params.budget)));
      }
      if (params.numberOfPeople && !isNaN(Number(params.numberOfPeople))) {
        setPeopleCount(Math.max(1, Number(params.numberOfPeople)));
      }
      if (params.startDate) {
        setStartDateStr(params.startDate);
      }
      if (params.transportations) {
        const available = new Set(TRANSPORTATION_OPTIONS.map((item) => item.id));
        const transports = params.transportations
          .split(',')
          .filter((value) => available.has(value));
        if (transports.length > 0) setSelectedTransports(transports);
      }
      if (params.arrivalTime !== undefined) setArrivalTime(params.arrivalTime);
      if (params.returnDepartureTime !== undefined)
        setReturnDepartureTime(params.returnDepartureTime);
      if (params.travelCompanion) {
        const comp = params.travelCompanion.toLowerCase();
        if (
          comp.includes('cặp') ||
          comp.includes('người yêu') ||
          comp.includes('vợ chồng') ||
          comp.includes('couple')
        ) {
          setSelectedCompanion('COUPLE');
        } else if (
          comp.includes('già') ||
          comp.includes('lớn tuổi') ||
          comp.includes('cao tuổi') ||
          comp.includes('elderly')
        ) {
          setSelectedCompanion('FAMILY_WITH_ELDERLY');
        } else if (
          comp.includes('trẻ') ||
          comp.includes('con') ||
          comp.includes('kids') ||
          comp.includes('nhỏ')
        ) {
          setSelectedCompanion('FAMILY_WITH_KIDS');
        } else if (comp.includes('gia đình') || comp.includes('family')) {
          setSelectedCompanion('FAMILY_WITH_KIDS');
        } else if (
          comp.includes('bạn') ||
          comp.includes('nhóm') ||
          comp.includes('friends') ||
          comp.includes('group')
        ) {
          setSelectedCompanion('FRIENDS');
        } else if (comp.includes('một mình') || comp.includes('đơn') || comp.includes('solo')) {
          setSelectedCompanion('SOLO');
        }
      }
      if (params.interests) {
        const interList = params.interests.split(',').map((s) => s.trim().toLowerCase());
        const mappedNeeds: string[] = [];
        for (const inter of interList) {
          if (
            inter.includes('ăn') ||
            inter.includes('ẩm thực') ||
            inter.includes('food') ||
            inter.includes('dining') ||
            inter.includes('quán')
          ) {
            mappedNeeds.push('dining');
          }
          if (
            inter.includes('tham quan') ||
            inter.includes('ngắm') ||
            inter.includes('sight') ||
            inter.includes('danh lam') ||
            inter.includes('thắng cảnh')
          ) {
            mappedNeeds.push('sightseeing');
          }
          if (
            inter.includes('chụp ảnh') ||
            inter.includes('chụp hình') ||
            inter.includes('photo') ||
            inter.includes('check-in') ||
            inter.includes('sống ảo') ||
            inter.includes('view đẹp')
          ) {
            mappedNeeds.push('photography');
          }
          if (
            inter.includes('thư giãn') ||
            inter.includes('nghỉ ngơi') ||
            inter.includes('relax') ||
            inter.includes('chill') ||
            inter.includes('yên tĩnh')
          ) {
            mappedNeeds.push('relaxation');
          }
          if (
            inter.includes('trải nghiệm') ||
            inter.includes('chơi') ||
            inter.includes('explore') ||
            inter.includes('hoạt động') ||
            inter.includes('phượt') ||
            inter.includes('khám phá') ||
            inter.includes('workshop') ||
            inter.includes('tour') ||
            inter.includes('giải trí')
          ) {
            mappedNeeds.push('experience');
          }
          if (
            inter.includes('văn hóa') ||
            inter.includes('lịch sử') ||
            inter.includes('bảo tàng') ||
            inter.includes('di tích') ||
            inter.includes('làng nghề') ||
            inter.includes('culture')
          ) {
            mappedNeeds.push('culture');
          }
        }
        if (mappedNeeds.length > 0) {
          setSelectedNeeds(Array.from(new Set(mappedNeeds)));
        }
      }
    }
  }, [
    params.destination,
    params.tripName,
    params.transportations,
    params.arrivalTime,
    params.returnDepartureTime,
    params.days,
    params.budget,
    params.view,
    params.numberOfPeople,
    params.travelCompanion,
    params.interests,
    params.startDate,
    params.selectedPlaceIds,
    params.suggestedPlaceNames,
  ]);

  // Load pre-selected places from AI draft (by ID or by name)
  useEffect(() => {
    let isCancelled = false;

    const loadAiSuggestedPlaces = async () => {
      const placeIds = params.selectedPlaceIds
        ? params.selectedPlaceIds
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [];
      if (params.googlePlaceId && !placeIds.includes(params.googlePlaceId)) {
        placeIds.push(params.googlePlaceId);
      }
      if (params.placeCacheId && !placeIds.includes(params.placeCacheId)) {
        placeIds.push(params.placeCacheId);
      }
      const placeNames = params.suggestedPlaceNames
        ? params.suggestedPlaceNames
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [];

      if (placeIds.length === 0 && placeNames.length === 0) return;

      const loaded: SelectedTripPlace[] = [];

      // 1. Load by Google Place IDs / Place Cache IDs
      if (placeIds.length > 0) {
        const idResults = await Promise.allSettled(
          placeIds.map((pid) => placesApi.getPlaceDetail(pid)),
        );
        idResults.forEach((res, idx) => {
          if (res.status === 'fulfilled' && res.value) {
            const p = res.value;
            const primaryPhoto = p.photos?.[0]?.photoUrl || (p as any).primaryPhoto?.url || '';
            loaded.push({
              id: p.id || placeIds[idx],
              googlePlaceId: p.googlePlaceId || placeIds[idx],
              name: p.name || 'Địa điểm',
              image: primaryPhoto,
              address: p.formattedAddress,
            });
          }
        });
      }

      // 2. Load by search for place names
      if (placeNames.length > 0) {
        const existingNames = new Set(loaded.map((p) => p.name.toLowerCase()));
        for (const name of placeNames) {
          if (existingNames.has(name.toLowerCase())) continue;
          try {
            const searchResults = await placesApi.searchPlaces(name, 1);
            if (searchResults && searchResults.length > 0) {
              const p = searchResults[0];
              const photoUrl = p.primaryPhoto?.url || p.photos?.[0]?.photoUrl || '';
              loaded.push({
                id: p.id || p.googlePlaceId,
                googlePlaceId: p.googlePlaceId,
                name: p.name,
                image: photoUrl,
                address: p.formattedAddress,
              });
              existingNames.add(p.name.toLowerCase());
            }
          } catch (err) {
            console.warn('[TripScreen] Could not search place by name:', name, err);
          }
        }
      }

      if (!isCancelled && loaded.length > 0) {
        setSelectedPlaces((prev) => {
          const map = new Map<string, SelectedTripPlace>();
          const nameSet = new Set<string>();
          prev.forEach((p) => {
            const key = p.googlePlaceId || String(p.id);
            map.set(key, p);
            if (p.name) nameSet.add(p.name.toLowerCase().trim());
          });
          loaded.forEach((p) => {
            const key = p.googlePlaceId || String(p.id);
            const lowerName = (p.name || '').toLowerCase().trim();
            if (!map.has(key) && !nameSet.has(lowerName)) {
              map.set(key, p);
              if (lowerName) nameSet.add(lowerName);
            }
          });
          return Array.from(map.values());
        });
      }
    };

    loadAiSuggestedPlaces();

    return () => {
      isCancelled = true;
    };
  }, [
    params.selectedPlaceIds,
    params.suggestedPlaceNames,
    params.googlePlaceId,
    params.placeCacheId,
  ]);

  // Fetch My Trips
  const fetchTrips = useCallback(async () => {
    setTripsError('');
    try {
      const res = await tripsApi.getMyTrips({ role: roleFilter });
      const currentTrips = res.data || [];

      // Kiểm tra nếu có chuyến đi đang GENERATING ở lần tải trước nhưng biến mất khỏi danh sách
      const currentGenerating = currentTrips.filter((t) => t.status === 'GENERATING');
      const currentGeneratingIds = currentGenerating.map((t) => t.id);

      const missingGeneratingIds = prevGeneratingIdsRef.current.filter(
        (id) => !currentTrips.some((t) => t.id === id),
      );

      if (missingGeneratingIds.length > 0) {
        for (const missingId of missingGeneratingIds) {
          try {
            const statusRes = await tripsApi.getGenerateTripStatus(missingId);
            const status = (
              statusRes?.status ||
              (statusRes as any)?.data?.status ||
              ''
            ).toUpperCase();

            if (status === 'GENERATION_FAILED') {
              setFailedTripNotice({
                reason:
                  'Hệ thống AI gặp sự cố kết nối hoặc quá tải tạm thời. WEGO đã tự động hoàn lại 1 lượt tạo vào tài khoản của bạn.',
              });
              if (userId) {
                void refreshProfile();
              }
              break;
            }
          } catch {
            // non-blocking
          }
        }
      }

      prevGeneratingIdsRef.current = currentGeneratingIds;
      setMyTrips(currentTrips);
    } catch (err) {
      setTripsError(getFriendlyErrorMessage(err));
    }
  }, [roleFilter, userId, refreshProfile]);

  // Bắt thông báo lỗi chuyển hướng từ màn hình trip-loading
  useEffect(() => {
    if (params.failed === '1') {
      setFailedTripNotice({
        destination: params.destination,
        reason:
          params.failReason ||
          'Hệ thống AI gặp sự cố kết nối hoặc quá tải tạm thời. WEGO đã tự động hoàn lại 1 lượt tạo vào tài khoản của bạn.',
      });
      if (userId) {
        void refreshProfile();
      }
    }
  }, [params.failed, params.destination, params.failReason, userId, refreshProfile]);

  useFocusEffect(
    useCallback(() => {
      if (userId) void refreshProfile();
    }, [userId, refreshProfile]),
  );

  useEffect(() => {
    if (viewMode === 'my-trips') {
      setLoadingTrips(true);
      fetchTrips().finally(() => setLoadingTrips(false));
    }
  }, [viewMode, fetchTrips]);

  const onRefreshTrips = useCallback(async () => {
    setRefreshingTrips(true);
    await Promise.all([fetchTrips(), refreshProfile()]);
    setRefreshingTrips(false);
  }, [fetchTrips, refreshProfile]);

  // Tự động làm mới khi app active trở lại
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && viewMode === 'my-trips') {
        fetchTrips();
      }
    });
    return () => sub.remove();
  }, [viewMode, fetchTrips]);

  // Polling nhẹ (8s) tự động cập nhật nếu trong danh sách có chuyến đi đang GENERATING
  useEffect(() => {
    const hasGenerating = myTrips.some((t) => t.status === 'GENERATING');
    if (!hasGenerating || viewMode !== 'my-trips') return;

    const interval = setInterval(() => {
      fetchTrips();
    }, 8000);

    return () => clearInterval(interval);
  }, [myTrips, viewMode, fetchTrips]);

  const handleJoinTrip = async (input = joinInput) => {
    if (joinInFlightRef.current) return;
    const raw = input.trim();
    if (!raw) {
      toast.warning('Vui lòng nhập mã mời hoặc dán liên kết mời.');
      return;
    }
    const token = parseTripInviteToken(raw);
    if (!token) {
      toast.warning('Mã mời hoặc liên kết mời không hợp lệ.');
      return;
    }
    if (!user) {
      setJoinModalVisible(false);
      setScanQrVisible(false);
      router.push({ pathname: '/(auth)/login', params: { inviteToken: token } });
      return;
    }
    joinInFlightRef.current = true;
    try {
      setJoiningTrip(true);
      const res = await tripsApi.acceptInvite(token);
      setJoinModalVisible(false);
      setJoinInput('');
      toast.success(res.message || 'Bạn đã tham gia chuyến đi thành công.');
      fetchTrips();
      router.push({
        pathname: '/trip-plan-detail' as any,
        params: { tripId: String(res.tripId) },
      });
    } catch (err: unknown) {
      toast.error(getFriendlyErrorMessage(err), 'Không thể tham gia');
    } finally {
      joinInFlightRef.current = false;
      setJoiningTrip(false);
    }
  };

  const handleDeleteTrip = (tripId: number, title: string) => {
    setConfirmModal({
      visible: true,
      title: 'Xóa chuyến đi?',
      message: `Bạn có chắc chắn muốn xóa chuyến đi "${title}"? Thao tác này không thể hoàn tác.`,
      confirmText: 'Xác nhận xóa',
      cancelText: 'Hủy',
      variant: 'danger',
      icon: 'trash-outline',
      onConfirm: async () => {
        try {
          setConfirmModalLoading(true);
          await tripsApi.deleteTrip(tripId);
          setMyTrips((prev) => prev.filter((t) => t.id !== tripId));
          toast.success('Đã xóa chuyến đi thành công!');
          setConfirmModal(null);
        } catch (err) {
          toast.error(getFriendlyErrorMessage(err));
        } finally {
          setConfirmModalLoading(false);
        }
      },
    });
  };

  const removePlace = (id: string | number) => {
    setSelectedPlaces((prev) => prev.filter((place) => place.id !== id));
  };

  const handleStepper = (type: 'inc' | 'dec') => {
    if (type === 'inc') {
      setPeopleCount((prev) => prev + 1);
    } else if (type === 'dec' && peopleCount > 1) {
      setPeopleCount((prev) => prev - 1);
    }
  };

  const toggleNeed = (id: string) => {
    setSelectedNeeds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleTransport = (id: string) => {
    setSelectedTransports((prev) =>
      prev.includes(id)
        ? prev.length > 1
          ? prev.filter((item) => item !== id)
          : prev
        : [...prev, id],
    );
  };

  const executeSearchPlaces = async (text: string, seq = ++searchReqSeqRef.current) => {
    const trimmed = text.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      setSearchLoading(false);
      return;
    }

    setSearchLoading(true);
    try {
      const results = await placesApi.searchPlaces(trimmed, 15);
      // Chỉ cập nhật kết quả nếu đây là request mới nhất (tránh race condition)
      if (seq === searchReqSeqRef.current) {
        setSearchResults(Array.isArray(results) ? results : []);
      }
    } catch {
      if (seq === searchReqSeqRef.current) {
        setSearchResults([]);
      }
    } finally {
      if (seq === searchReqSeqRef.current) {
        setSearchLoading(false);
      }
    }
  };

  const handleSearchPlaces = (queryText: string) => {
    setSearchQuery(queryText);
    const seq = ++searchReqSeqRef.current;

    // Hủy timer debounce trước đó
    if (searchDebounceTimerRef.current) {
      clearTimeout(searchDebounceTimerRef.current);
      searchDebounceTimerRef.current = null;
    }

    const trimmed = queryText.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      setSearchLoading(false);
      return;
    }

    // Đặt lịch tìm kiếm sau 400ms không gõ thêm
    setSearchLoading(true);
    searchDebounceTimerRef.current = setTimeout(() => {
      void executeSearchPlaces(trimmed, seq);
    }, 400);
  };

  const handleAddPlace = () => {
    setSearchModalVisible(true);
    const dest = tripName.trim() || params.destination || '';
    if (dest && searchResults.length === 0) {
      setSearchQuery(dest);
      void executeSearchPlaces(dest);
    }
  };

  const handleToggleSelectPlace = (item: PlaceSearchResultItem) => {
    const isAlreadySelected = selectedPlaces.some(
      (p) => (p.googlePlaceId && p.googlePlaceId === item.googlePlaceId) || p.name === item.name,
    );

    if (isAlreadySelected) {
      setSelectedPlaces((prev) =>
        prev.filter((p) =>
          p.googlePlaceId ? p.googlePlaceId !== item.googlePlaceId : p.name !== item.name,
        ),
      );
    } else {
      if (selectedPlaces.length >= 10) {
        toast.warning('Bạn chỉ có thể chọn tối đa 10 địa điểm cho lịch trình.', 'Giới hạn');
        return;
      }
      const photoUrl = item.primaryPhoto?.url || item.photos?.[0]?.photoUrl || '';

      setSelectedPlaces((prev) => [
        ...prev,
        {
          id: item.googlePlaceId || String(item.id || Date.now()),
          googlePlaceId: item.googlePlaceId,
          name: item.name,
          image: photoUrl,
          address: item.formattedAddress,
        },
      ]);
    }
  };

  const handleSubmitPlan = async () => {
    if (isSubmittingPlanRef.current) return;

    const destination = tripName.trim() || selectedPlaces[0]?.name;
    if (!destination) {
      toast.warning('Vui lòng nhập tên điểm đến hoặc chọn ít nhất một địa điểm.');
      return;
    }

    if (!user) {
      setConfirmModal({
        visible: true,
        title: 'Yêu cầu đăng nhập',
        message: 'Vui lòng đăng nhập tài khoản WEGO để tạo chuyến đi tự động bằng AI.',
        confirmText: 'Đăng nhập ngay',
        cancelText: 'Để sau',
        variant: 'primary',
        icon: 'sparkles-outline',
        onConfirm: () => {
          setConfirmModal(null);
          router.push('/(auth)/login' as never);
        },
      });
      return;
    }

    if ((user.remainingTrips ?? 0) <= 0) {
      setConfirmModal({
        visible: true,
        title: 'Hết lượt tạo chuyến đi AI',
        message:
          'Bạn đã sử dụng hết số lượt tạo chuyến đi có sẵn. Mua thêm gói để tiếp tục trải nghiệm tính năng này!',
        confirmText: 'Xem gói dịch vụ',
        cancelText: 'Để sau',
        variant: 'warning',
        icon: 'flash-outline',
        onConfirm: () => {
          setConfirmModal(null);
          router.push('/pricing' as never);
        },
      });
      return;
    }

    isSubmittingPlanRef.current = true;
    setIsSubmitting(true);
    try {
      const companionMap: Record<string, string> = {
        SOLO: 'Đi một mình',
        COUPLE: 'Cặp đôi',
        FRIENDS: 'Bạn bè',
        FAMILY_WITH_KIDS: 'Gia đình có trẻ nhỏ',
        FAMILY_WITH_ELDERLY: 'Gia đình có người cao tuổi',
        FAMILY: 'Gia đình',
      };
      const companion = companionMap[selectedCompanion] || selectedCompanion || 'Cặp đôi';

      const selectedInterests = selectedNeeds.map((n) => {
        const item = TRAVEL_NEEDS.find((tn) => tn.id === n);
        return item ? item.label : n;
      });

      const selectedPlaceIds = selectedPlaces
        .map((p) => p.googlePlaceId || (p.id ? String(p.id) : ''))
        .filter(Boolean) as string[];

      const res = await tripsApi.generateTrip({
        destination,
        numberOfDays,
        startDate: startDateStr,
        numberOfPeople: peopleCount,
        budget: safeBudget * 1000000,
        travelCompanion: selectedCompanion,
        transportations: selectedTransports.length > 0 ? selectedTransports : undefined,
        arrivalTime: arrivalTime.trim() || undefined,
        returnDepartureTime: returnDepartureTime.trim() || undefined,
        interests: selectedInterests.length > 0 ? selectedInterests : undefined,
        selectedPlaceIds: selectedPlaceIds.length > 0 ? selectedPlaceIds : undefined,
      });

      // The accepted request has already consumed one credit on BE.
      updateUser({ remainingTrips: Math.max(0, (user.remainingTrips ?? 0) - 1) });
      void refreshProfile();

      // Snapshot before resetting: the loading route can restore this form if generation fails.
      const loadingParams = {
        tripId: String(res.tripId),
        destination,
        tripName: tripName.trim() || destination,
        peopleCount: peopleCount.toString(),
        days: numberOfDays.toString(),
        budget: safeBudget.toString(),
        companion,
        travelCompanion: selectedCompanion,
        transportations: selectedTransports.join(','),
        arrivalTime,
        returnDepartureTime,
        interests: selectedInterests.length > 0 ? selectedInterests.join(', ') : '',
        startDate: startDateStr,
        selectedPlaceIds: selectedPlaceIds.length > 0 ? selectedPlaceIds.join(',') : '',
      };
      resetSubmittedForm();
      setSubmittedTripParams(loadingParams);
    } catch (err) {
      const msg = getFriendlyErrorMessage(err);
      if (err instanceof RequestTimeoutError) {
        void refreshProfile();
        toast.warning(
          'Chưa xác định được yêu cầu đã được tiếp nhận hay chưa. Vui lòng kiểm tra mục Chuyến đi trước khi tạo lại.',
          'Máy chủ phản hồi quá lâu',
        );
        return;
      }
      if (msg.includes('Không đủ lượt tạo trip') || msg.includes('credit')) {
        void refreshProfile();
        setConfirmModal({
          visible: true,
          title: 'Hết lượt tạo chuyến đi AI',
          message:
            'Bạn đã sử dụng hết số lượt tạo chuyến đi có sẵn. Mua thêm gói để tiếp tục trải nghiệm tính năng này!',
          confirmText: 'Xem gói dịch vụ',
          cancelText: 'Để sau',
          variant: 'warning',
          icon: 'flash-outline',
          onConfirm: () => {
            setConfirmModal(null);
            router.push('/pricing' as never);
          },
        });
      } else {
        toast.error(msg, 'Không thể tạo chuyến đi');
      }
    } finally {
      isSubmittingPlanRef.current = false;
      setIsSubmitting(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'DRAFT':
        return { label: 'Bản thảo', bg: '#FEF3C7', color: themeColor('#92400E') };
      case 'PLANNING':
        return { label: 'Đang lên kế hoạch', bg: '#DBEAFE', color: themeColor('#1E40AF') };
      case 'CONFIRMED':
        return { label: 'Đã chốt', bg: '#D1FAE5', color: themeColor('#065F46') };
      case 'COMPLETED':
        return { label: 'Đã hoàn thành', bg: '#DCFCE7', color: themeColor('#15803D') };
      case 'CANCELLED':
        return { label: 'Đã hủy', bg: '#FEE2E2', color: themeColor('#991B1B') };
      default:
        return { label: status, bg: '#F1F5F9', color: themeColor('#475569') };
    }
  };

  const renderFailureBanner = () => {
    if (!failedTripNotice) return null;

    return (
      <View
        style={{
          marginHorizontal: Spacing.lg,
          marginBottom: Spacing.md,
          backgroundColor: '#FEF2F2',
          borderRadius: 12,
          padding: Spacing.md,
          borderWidth: 1.5,
          borderColor: '#FECACA',
          gap: 10,
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              flex: 1,
              paddingRight: 8,
            }}
          >
            <Ionicons name="alert-circle" size={22} color="#DC2626" />
            <Text style={{ fontSize: 14, fontWeight: '700', color: '#991B1B', flex: 1 }}>
              Tạo lịch trình AI chưa thành công
            </Text>
          </View>
          <Pressable
            onPress={() => setFailedTripNotice(null)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons name="close" size={18} color="#991B1B" />
          </Pressable>
        </View>

        <Text style={{ fontSize: 12.5, color: '#B91C1C', lineHeight: 18 }}>
          {failedTripNotice.reason ||
            'Hệ thống AI gặp sự cố kết nối hoặc quá tải tạm thời. WEGO đã tự động hoàn lại 1 lượt tạo vào tài khoản của bạn.'}
        </Text>

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: 2,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="shield-checkmark" size={15} color="#15803D" />
            <Text style={{ fontSize: 12, color: '#15803D', fontWeight: '600' }}>
              Đã hoàn 1 lượt tạo
            </Text>
          </View>

          <Pressable
            style={{
              backgroundColor: '#DC2626',
              paddingVertical: 6,
              paddingHorizontal: 14,
              borderRadius: 8,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
            }}
            onPress={() => {
              if (failedTripNotice.destination) {
                setTripName(failedTripNotice.destination);
              }
              setFailedTripNotice(null);
              setViewMode('create');
            }}
          >
            <Ionicons name="refresh" size={14} color="#FFFFFF" />
            <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>Thử lại</Text>
          </Pressable>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      {/* Top Header */}
      <MainTopBar />

      {/* Top View Mode Switcher: My Trips vs Create Trip */}
      <View style={styles.modeSwitcher}>
        <Pressable
          style={[styles.modeTab, viewMode === 'my-trips' && styles.modeTabActive]}
          onPress={() => setViewMode('my-trips')}
        >
          <Ionicons
            name="map-outline"
            size={16}
            color={themeColor(viewMode === 'my-trips' ? '#FFFFFF' : '#475569')}
          />
          <Text style={[styles.modeTabText, viewMode === 'my-trips' && styles.modeTabTextActive]}>
            Chuyến đi của tôi
          </Text>
        </Pressable>

        <Pressable
          style={[styles.modeTab, viewMode === 'create' && styles.modeTabActive]}
          onPress={() => setViewMode('create')}
        >
          <Ionicons
            name="sparkles-outline"
            size={16}
            color={themeColor(viewMode === 'create' ? '#FFFFFF' : '#475569')}
          />
          <Text style={[styles.modeTabText, viewMode === 'create' && styles.modeTabTextActive]}>
            + Tạo chuyến mới
          </Text>
        </Pressable>
      </View>

      {viewMode === 'my-trips' ? (
        /* ================== VIEW 1: MY TRIPS LIST ================== */
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl refreshing={refreshingTrips} onRefresh={onRefreshTrips} />
          }
        >
          {/* Role Filter Chips & Join Trip Button */}
          <View style={styles.roleFilterRow}>
            <View style={{ flexDirection: 'row', gap: Spacing.xs }}>
              {(
                [
                  { id: 'ALL', label: 'Tất cả' },
                  { id: 'OWNER', label: 'Tôi tạo' },
                  { id: 'MEMBER', label: 'Được mời' },
                ] as const
              ).map((filter) => (
                <Pressable
                  key={filter.id}
                  style={[
                    styles.filterChipItem,
                    roleFilter === filter.id && styles.filterChipItemActive,
                  ]}
                  onPress={() => setRoleFilter(filter.id)}
                >
                  <Text
                    style={[
                      styles.filterChipItemText,
                      roleFilter === filter.id && styles.filterChipItemTextActive,
                    ]}
                  >
                    {filter.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Pressable
              style={styles.joinTripHeaderBtn}
              onPress={() => {
                setJoinInput('');
                setJoinModalVisible(true);
              }}
            >
              <Ionicons name="key-outline" size={13} color={themeColor('#0058A8')} />
              <Text style={styles.joinTripHeaderBtnText}>+ Nhập mã mời</Text>
            </Pressable>
          </View>

          {renderFailureBanner()}

          {loadingTrips ? (
            <TripListSkeleton count={3} />
          ) : tripsError ? (
            <View
              style={{
                paddingVertical: Spacing.xxl,
                alignItems: 'center',
                paddingHorizontal: Spacing.lg,
              }}
            >
              <Ionicons name="alert-circle-outline" size={40} color={themeColor(Colors.error)} />
              <Text
                style={{
                  marginTop: Spacing.sm,
                  color: themeColor(Colors.error),
                  textAlign: 'center',
                }}
              >
                {tripsError}
              </Text>
              <Pressable
                style={{
                  marginTop: Spacing.md,
                  paddingVertical: 8,
                  paddingHorizontal: 16,
                  backgroundColor: themeColor(Colors.blue600, 'background'),
                  borderRadius: 8,
                }}
                onPress={fetchTrips}
              >
                <Text style={{ color: themeColor('#FFFFFF'), fontWeight: '600' }}>Thử lại</Text>
              </Pressable>
            </View>
          ) : myTrips.length === 0 ? (
            <View
              style={{
                paddingVertical: Spacing.xxl * 1.5,
                alignItems: 'center',
                paddingHorizontal: Spacing.xl,
              }}
            >
              <Ionicons name="compass-outline" size={54} color={themeColor('#CBD5E1')} />
              <Text
                style={{
                  marginTop: Spacing.md,
                  fontSize: 17,
                  fontWeight: '700',
                  color: themeColor(Colors.textPrimary),
                }}
              >
                {roleFilter === 'MEMBER'
                  ? 'Bạn chưa tham gia chuyến đi nào cùng bạn bè.'
                  : 'Bạn chưa có chuyến đi nào.'}
              </Text>
              <Text
                style={{
                  marginTop: 6,
                  color: themeColor(Colors.textMuted),
                  textAlign: 'center',
                  lineHeight: 20,
                }}
              >
                Hãy để AI giúp bạn lên kế hoạch chuyến đi hoàn hảo chỉ trong vài giây!
              </Text>
              <Pressable
                style={[styles.submitBtn, { marginTop: Spacing.xl, width: 220 }]}
                onPress={() => setViewMode('create')}
              >
                <Text style={styles.submitBtnText}>+ Tạo chuyến đi mới</Text>
              </Pressable>
            </View>
          ) : (
            <View style={{ paddingHorizontal: Spacing.lg, gap: Spacing.md, marginTop: Spacing.sm }}>
              {myTrips.map((trip) => {
                if (trip.status === 'GENERATING') {
                  return (
                    <Pressable
                      key={trip.id}
                      style={[
                        styles.tripCard,
                        {
                          borderColor: '#93C5FD',
                          borderWidth: 1.5,
                          backgroundColor: '#F8FAFC',
                          padding: Spacing.md,
                        },
                      ]}
                      onPress={() =>
                        router.push({
                          pathname: '/trip-loading',
                          params: {
                            tripId: String(trip.id),
                            destination: (trip as any).destination || trip.title,
                          },
                        })
                      }
                    >
                      <View style={{ gap: 10 }}>
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                          }}
                        >
                          <View
                            style={[
                              styles.badgePill,
                              {
                                backgroundColor: '#EFF6FF',
                                borderColor: '#BFDBFE',
                                borderWidth: 1,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.badgePillText,
                                { color: '#1D4ED8', fontWeight: '700' },
                              ]}
                            >
                              ⏳ Đang tạo lịch trình...
                            </Text>
                          </View>
                          <ActivityIndicator size="small" color="#0052B4" />
                        </View>

                        <Text style={styles.tripCardTitle} numberOfLines={1}>
                          {trip.title || `Chuyến đi ${(trip as any).destination || ''}`}
                        </Text>

                        <Text
                          style={{
                            fontSize: FontSize.xs + 1,
                            color: '#64748B',
                            lineHeight: 18,
                          }}
                        >
                          AI đang lên kế hoạch cho chuyến đi. Bấm vào đây để tiếp tục theo dõi tiến
                          trình.
                        </Text>

                        <View
                          style={{
                            height: 4,
                            backgroundColor: '#DBEAFE',
                            borderRadius: 2,
                            overflow: 'hidden',
                            marginTop: 4,
                          }}
                        >
                          <View
                            style={{
                              width: '60%',
                              height: '100%',
                              backgroundColor: '#0052B4',
                              borderRadius: 2,
                            }}
                          />
                        </View>
                      </View>
                    </Pressable>
                  );
                }

                const statusBadge = getStatusBadge(trip.status);

                return (
                  <Pressable
                    key={trip.id}
                    style={styles.tripCard}
                    onPress={() =>
                      router.push({
                        pathname: '/trip-plan-detail',
                        params: { id: String(trip.id) },
                      })
                    }
                  >
                    <SmartImage
                      source={trip.coverPhoto ? { uri: trip.coverPhoto } : null}
                      isTripCover={true}
                      destination={(trip as any).destination || trip.title}
                      style={styles.tripCardImage}
                      resizeMode="cover"
                      showIllustrationBadge={true}
                      badgePosition="top-left"
                    />

                    <View style={styles.tripCardBody}>
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                        }}
                      >
                        <View
                          style={[
                            styles.badgePill,
                            { backgroundColor: themeColor(statusBadge.bg, 'background') },
                          ]}
                        >
                          <Text
                            style={[styles.badgePillText, { color: themeColor(statusBadge.color) }]}
                          >
                            {statusBadge.label}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.badgePill,
                            {
                              backgroundColor: themeColor(
                                trip.isOwner ? '#EFF6FF' : '#F1F5F9',
                                'background',
                              ),
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.badgePillText,
                              { color: themeColor(trip.isOwner ? '#1D4ED8' : '#475569') },
                            ]}
                          >
                            {trip.isOwner ? 'Chủ chuyến đi' : 'Thành viên'}
                          </Text>
                        </View>
                      </View>

                      <Text style={styles.tripCardTitle} numberOfLines={1}>
                        {trip.title}
                      </Text>

                      <View style={styles.tripCardMetaRow}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <Ionicons
                            name="calendar-outline"
                            size={13}
                            color={themeColor('#64748B')}
                          />
                          <Text style={styles.tripCardMetaText}>{trip.totalDays} ngày</Text>
                        </View>

                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <Ionicons
                            name="location-outline"
                            size={13}
                            color={themeColor('#64748B')}
                          />
                          <Text style={styles.tripCardMetaText}>{trip.totalPlaces} địa điểm</Text>
                        </View>

                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <Ionicons name="people-outline" size={13} color={themeColor('#64748B')} />
                          <Text style={styles.tripCardMetaText}>{trip.memberCount} thành viên</Text>
                        </View>
                      </View>

                      {trip.isOwner && (
                        <View style={styles.tripCardFooter}>
                          <Pressable
                            style={styles.deleteTripBtn}
                            hitSlop={8}
                            onPress={() => handleDeleteTrip(trip.id, trip.title)}
                          >
                            <Ionicons
                              name="trash-outline"
                              size={15}
                              color={themeColor('#EF4444')}
                            />
                            <Text
                              style={{
                                fontSize: 12,
                                color: themeColor('#EF4444'),
                                fontWeight: '600',
                              }}
                            >
                              Xóa chuyến đi
                            </Text>
                          </Pressable>
                        </View>
                      )}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}

          <View style={{ height: Spacing.xl }} />
        </ScrollView>
      ) : (
        /* ================== VIEW 2: CREATE TRIP FORM ================== */
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {/* Page Title & Credit Badge */}
          <View style={styles.titleSection}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <Text style={styles.pageTitle}>Tạo kế hoạch AI</Text>
              {user ? (
                <Pressable
                  onPress={() => router.push('/pricing' as never)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    backgroundColor: themeColor(
                      (user.remainingTrips ?? 0) > 0 ? '#EFF6FF' : '#FEF2F2',
                      'background',
                    ),
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 16,
                    borderWidth: 1,
                    borderColor: themeColor(
                      (user.remainingTrips ?? 0) > 0 ? '#BFDBFE' : '#FECACA',
                      'border',
                    ),
                    gap: 4,
                  }}
                >
                  <Ionicons
                    name="flash"
                    size={13}
                    color={themeColor((user.remainingTrips ?? 0) > 0 ? '#2563EB' : '#DC2626')}
                  />
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color: themeColor((user.remainingTrips ?? 0) > 0 ? '#1D4ED8' : '#DC2626'),
                    }}
                  >
                    {(user.remainingTrips ?? 0) > 0
                      ? `${user.remainingTrips} lượt AI`
                      : 'Hết lượt • Nâng gói'}
                  </Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => router.push('/(auth)/login' as never)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    backgroundColor: themeColor('#F1F5F9', 'background'),
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 16,
                    borderWidth: 1,
                    borderColor: themeColor('#CBD5E1', 'border'),
                    gap: 4,
                  }}
                >
                  <Ionicons name="log-in-outline" size={13} color={themeColor('#475569')} />
                  <Text style={{ fontSize: 12, fontWeight: '600', color: themeColor('#475569') }}>
                    Đăng nhập
                  </Text>
                </Pressable>
              )}
            </View>
            <Text style={{ color: themeColor(Colors.textMuted), fontSize: 13, marginTop: 2 }}>
              Điền nhu cầu để AI tối ưu hóa lịch trình và điểm đến cho bạn
            </Text>
          </View>

          {renderFailureBanner()}

          {/* Out of Credits Alert Banner */}
          {user && (user.remainingTrips ?? 0) <= 0 && (
            <Pressable
              onPress={() => router.push('/pricing' as never)}
              style={{
                marginHorizontal: Spacing.lg,
                marginBottom: Spacing.md,
                backgroundColor: themeColor('#FFFBEB', 'background'),
                borderRadius: 12,
                padding: Spacing.md,
                borderWidth: 1,
                borderColor: themeColor('#FDE68A', 'border'),
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
              }}
            >
              <Ionicons name="information-circle" size={24} color={themeColor('#D97706')} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: themeColor('#92400E') }}>
                  Bạn đã sử dụng hết lượt tạo chuyến đi AI
                </Text>
                <Text style={{ fontSize: 12, color: themeColor('#B45309'), marginTop: 2 }}>
                  Nhấn vào đây để xem các gói dịch vụ và mua thêm lượt tạo.
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={themeColor('#D97706')} />
            </Pressable>
          )}

          {/* Basic Info Form */}
          <View style={styles.section}>
            <View style={styles.formGroup}>
              <Text style={styles.label}>Điểm đến (Tỉnh / Thành phố)</Text>
              <TextInput
                style={styles.input}
                value={tripName}
                onChangeText={setTripName}
                placeholder="Ví dụ: Đà Lạt, Phú Quốc, Đà Nẵng, Hà Nội..."
                placeholderTextColor={themeColor(Colors.textMuted)}
              />
            </View>

            <View style={styles.row}>
              <View style={[styles.formGroup, { flex: 1.3 }]}>
                <Text style={styles.label}>Số ngày đi ({numberOfDays} ngày)</Text>
                <View style={styles.stepperContainer}>
                  <Pressable
                    onPress={() => setNumberOfDays((d) => Math.max(1, d - 1))}
                    style={styles.stepperBtn}
                    hitSlop={6}
                  >
                    <Text style={styles.stepperBtnText}>-</Text>
                  </Pressable>
                  <View style={styles.stepperValueContainer}>
                    <Ionicons
                      name="calendar-outline"
                      size={15}
                      color={themeColor('#1E293B')}
                      style={{ marginRight: 4 }}
                    />
                    <Text style={styles.stepperValue}>{numberOfDays} ngày</Text>
                  </View>
                  <Pressable
                    onPress={() => setNumberOfDays((d) => Math.min(10, d + 1))}
                    style={styles.stepperBtn}
                    hitSlop={6}
                  >
                    <Text style={styles.stepperBtnText}>+</Text>
                  </Pressable>
                </View>
              </View>

              <View style={[styles.formGroup, { flex: 1 }]}>
                <Text style={styles.label}>Số người ({peopleCount})</Text>
                <View style={styles.stepperContainer}>
                  <Pressable
                    onPress={() => handleStepper('dec')}
                    style={styles.stepperBtn}
                    hitSlop={6}
                  >
                    <Text style={styles.stepperBtnText}>-</Text>
                  </Pressable>
                  <View style={styles.stepperValueContainer}>
                    <Ionicons
                      name="people-outline"
                      size={15}
                      color={themeColor('#1E293B')}
                      style={{ marginRight: 4 }}
                    />
                    <Text style={styles.stepperValue}>{peopleCount}</Text>
                  </View>
                  <Pressable
                    onPress={() => handleStepper('inc')}
                    style={styles.stepperBtn}
                    hitSlop={6}
                  >
                    <Text style={styles.stepperBtnText}>+</Text>
                  </Pressable>
                </View>
              </View>
            </View>

            {/* Ngày khởi hành */}
            <View style={[styles.formGroup, { marginTop: 12 }]}>
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 4,
                }}
              >
                <Text style={styles.label}>Ngày khởi hành</Text>
                <Text style={{ fontSize: 11, color: themeColor('#0052B4'), fontWeight: '600' }}>
                  {formatDisplayDate(startDateStr)}
                </Text>
              </View>

              <View style={styles.quickDateRow}>
                {[
                  { label: 'Hôm nay', offset: 0 },
                  { label: 'Ngày mai', offset: 1 },
                  { label: 'Cuối tuần', isWeekend: true },
                  { label: 'Tuần sau', offset: 7 },
                ].map((item, idx) => {
                  let targetStr = '';
                  if (item.isWeekend) {
                    const d = new Date();
                    const day = d.getDay();
                    const diff = day === 6 ? 7 : 6 - day;
                    d.setDate(d.getDate() + diff);
                    targetStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                  } else {
                    targetStr = getRelativeDateStr(item.offset || 0);
                  }
                  const isActive = startDateStr === targetStr;
                  return (
                    <Pressable
                      key={idx}
                      style={[styles.quickDateChip, isActive && styles.quickDateChipActive]}
                      onPress={() => setStartDateStr(targetStr)}
                    >
                      <Text
                        style={[
                          styles.quickDateChipText,
                          isActive && styles.quickDateChipTextActive,
                        ]}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
                <Pressable
                  style={[styles.quickDateChip, styles.customDateBtn]}
                  onPress={() => setShowDatePicker(true)}
                >
                  <Ionicons name="calendar-outline" size={12} color={themeColor('#0052B4')} />
                  <Text style={[styles.quickDateChipText, { color: themeColor('#0052B4') }]}>
                    Chọn ngày
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>

          {/* Selected Places */}
          <View style={styles.section}>
            <View style={styles.selectedHeader}>
              <Text style={styles.sectionTitle}>Địa điểm gợi ý</Text>
              <Pressable style={styles.addBtn} onPress={handleAddPlace} hitSlop={6}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Ionicons
                    name="add-circle-outline"
                    size={16}
                    color={themeColor(Colors.blue500)}
                  />
                  <Text style={styles.addBtnText}>Thêm mới</Text>
                </View>
              </Pressable>
            </View>

            {selectedPlaces.length === 0 ? (
              <Pressable style={styles.emptyPlacesCard} onPress={handleAddPlace}>
                <View style={styles.emptyPlacesIconWrap}>
                  <Ionicons name="location-outline" size={20} color={themeColor('#0052B4')} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.emptyPlacesTitle}>Chưa có địa điểm ưu tiên</Text>
                  <Text style={styles.emptyPlacesSubtitle}>
                    {'Nhấn "Thêm mới" để tìm và gắn địa điểm chắc chắn có trong lịch trình'}
                  </Text>
                </View>
                <Ionicons name="add-circle" size={22} color={themeColor('#0052B4')} />
              </Pressable>
            ) : (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.placesScroll}
                contentContainerStyle={styles.placesContainer}
              >
                {selectedPlaces.map((place) => (
                  <View key={place.id} style={styles.placeCard}>
                    <SmartImage
                      source={place.image ? { uri: place.image } : null}
                      categoryInfo={{ name: place.name }}
                      style={styles.placeImage}
                      resizeMode="cover"
                      showIllustrationBadge={true}
                      badgePosition="top-left"
                    />
                    <Pressable
                      onPress={() => removePlace(place.id)}
                      style={styles.deleteBtn}
                      hitSlop={6}
                    >
                      <Ionicons name="close" size={13} color={themeColor('#FFFFFF')} />
                    </Pressable>
                    <Text style={styles.placeName} numberOfLines={1}>
                      {place.name}
                    </Text>
                  </View>
                ))}
              </ScrollView>
            )}
          </View>

          {/* 1. Bạn muốn ưu tiên điều gì? */}
          <View style={styles.cardSection}>
            <View style={{ marginBottom: Spacing.sm }}>
              <Text style={styles.cardSectionTitle}>Bạn muốn ưu tiên điều gì?</Text>
              <Text style={styles.cardSectionSubtitle}>
                Chọn một hoặc nhiều mục (để trống nếu muốn lịch trình cân bằng)
              </Text>
            </View>
            <View style={styles.needsGrid}>
              {TRAVEL_NEEDS.map((need) => {
                const checked = selectedNeeds.includes(need.id);
                return (
                  <Pressable
                    key={need.id}
                    style={[styles.needCard, checked && styles.needCardChecked]}
                    onPress={() => toggleNeed(need.id)}
                  >
                    <View style={styles.needCardLeft}>
                      <View style={[styles.needIconWrap, checked && styles.needIconWrapChecked]}>
                        <Ionicons
                          name={need.icon}
                          size={17}
                          color={themeColor(checked ? '#0066CC' : '#64748B')}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[styles.needCardText, checked && styles.needCardTextChecked]}
                          numberOfLines={1}
                        >
                          {need.label}
                        </Text>
                        {need.sublabel ? (
                          <Text
                            style={[
                              styles.needCardSubtext,
                              checked && styles.needCardSubtextChecked,
                            ]}
                            numberOfLines={1}
                          >
                            {need.sublabel}
                          </Text>
                        ) : null}
                      </View>
                    </View>

                    <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
                      {checked && (
                        <Ionicons name="checkmark" size={12} color={themeColor('#FFFFFF')} />
                      )}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* 2. Đối tượng đồng hành */}
          <View style={styles.cardSection}>
            <Text style={styles.cardSectionTitle}>Đối tượng đồng hành</Text>
            <View style={styles.stylesWrap}>
              {TRAVEL_COMPANIONS.map((item) => {
                const selected = selectedCompanion === item.id;
                return (
                  <Pressable
                    key={item.id}
                    style={[styles.styleChip, selected && styles.styleChipSelected]}
                    onPress={() => setSelectedCompanion(item.id)}
                  >
                    <Ionicons
                      name={item.icon}
                      size={15}
                      color={themeColor(selected ? '#FFFFFF' : '#475569')}
                      style={{ marginRight: 5 }}
                    />
                    <Text style={[styles.styleChipText, selected && styles.styleChipTextSelected]}>
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* 2b. Phương tiện di chuyển */}
          <View style={styles.cardSection}>
            <View style={{ marginBottom: Spacing.xs }}>
              <Text style={styles.cardSectionTitle}>Phương tiện di chuyển</Text>
              <Text style={styles.cardSectionSubtitle}>
                Có thể chọn nhiều (VD: Máy bay đến nơi + Xe máy đi lại)
              </Text>
            </View>
            <View style={styles.stylesWrap}>
              {TRANSPORTATION_OPTIONS.map((item) => {
                const selected = selectedTransports.includes(item.id);
                return (
                  <Pressable
                    key={item.id}
                    style={[styles.styleChip, selected && styles.styleChipSelected]}
                    onPress={() => toggleTransport(item.id)}
                  >
                    <Ionicons
                      name={item.icon}
                      size={15}
                      color={themeColor(selected ? '#FFFFFF' : '#475569')}
                      style={{ marginRight: 5 }}
                    />
                    <Text style={[styles.styleChipText, selected && styles.styleChipTextSelected]}>
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* 2c. Giờ đến & Giờ về (Tùy chọn nâng cao) */}
          <View style={styles.cardSection}>
            <Pressable
              style={styles.advancedHeader}
              onPress={() => setShowAdvancedTimes((prev) => !prev)}
            >
              <View style={{ flex: 1 }}>
                <View style={styles.advancedTitleRow}>
                  <Ionicons name="time" size={17} color={themeColor('#0052B4')} />
                  <Text style={styles.cardSectionTitle}>Khung giờ di chuyển (Tùy chọn)</Text>
                </View>
                <Text style={styles.advancedSubtitle}>
                  {arrivalTime || returnDepartureTime
                    ? `Đến: ${arrivalTime || 'Linh hoạt'} • Về: ${returnDepartureTime || 'Linh hoạt'}`
                    : 'Căn chỉnh giờ đến & về để AI xếp lịch tối ưu'}
                </Text>
              </View>
              <Ionicons
                name={showAdvancedTimes ? 'chevron-up' : 'chevron-down'}
                size={18}
                color={themeColor('#64748B')}
              />
            </Pressable>

            {showAdvancedTimes && (
              <View style={styles.advancedTimeContent}>
                <View style={styles.timeInputsRow}>
                  <View style={styles.timeCol}>
                    <Text style={styles.timeLabel}>Giờ đến (Ngày 1)</Text>
                    <TextInput
                      style={styles.timeInput}
                      value={arrivalTime}
                      onChangeText={setArrivalTime}
                      placeholder="VD: 10:30"
                      placeholderTextColor={themeColor(Colors.textMuted)}
                    />
                    <View style={styles.quickTimeRow}>
                      {['08:00', '10:30', '13:00'].map((t) => (
                        <Pressable
                          key={t}
                          style={[
                            styles.quickTimeChip,
                            arrivalTime === t && styles.quickTimeChipActive,
                          ]}
                          onPress={() => setArrivalTime(arrivalTime === t ? '' : t)}
                        >
                          <Text
                            style={[
                              styles.quickTimeText,
                              arrivalTime === t && styles.quickTimeTextActive,
                            ]}
                          >
                            {t}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>

                  <View style={styles.timeCol}>
                    <Text style={styles.timeLabel}>Giờ về (Ngày cuối)</Text>
                    <TextInput
                      style={styles.timeInput}
                      value={returnDepartureTime}
                      onChangeText={setReturnDepartureTime}
                      placeholder="VD: 16:00"
                      placeholderTextColor={themeColor(Colors.textMuted)}
                    />
                    <View style={styles.quickTimeRow}>
                      {['14:00', '16:00', '19:00'].map((t) => (
                        <Pressable
                          key={t}
                          style={[
                            styles.quickTimeChip,
                            returnDepartureTime === t && styles.quickTimeChipActive,
                          ]}
                          onPress={() => setReturnDepartureTime(returnDepartureTime === t ? '' : t)}
                        >
                          <Text
                            style={[
                              styles.quickTimeText,
                              returnDepartureTime === t && styles.quickTimeTextActive,
                            ]}
                          >
                            {t}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                </View>
                <Text style={styles.timeHint}>
                  ⚡ AI sẽ tự động bỏ bữa ăn nếu bạn đến muộn và kết thúc ngày cuối sớm hơn giờ về.
                </Text>
              </View>
            )}
          </View>

          {/* 3. Ngân sách dự kiến */}
          <View style={styles.cardSection}>
            <View style={styles.budgetHeader}>
              <View>
                <Text style={styles.cardSectionTitle}>Ngân sách dự kiến</Text>
                {(() => {
                  const perPersonPerDay = Math.round(
                    (safeBudget * 1000000) / (numberOfDays * peopleCount),
                  );
                  const perPersonText =
                    perPersonPerDay >= 1000000
                      ? `${(perPersonPerDay / 1000000).toFixed(1)}tr`
                      : `${Math.round(perPersonPerDay / 1000)}k`;
                  const tierLabel =
                    perPersonPerDay < 600000
                      ? 'Tiết kiệm'
                      : perPersonPerDay <= 1500000
                        ? 'Tiêu chuẩn'
                        : 'Cao cấp';
                  return (
                    <Text
                      style={{
                        fontSize: 11,
                        color: '#0066CC',
                        fontWeight: '600',
                        marginTop: 2,
                      }}
                    >
                      ~{perPersonText}/người/ngày • {tierLabel}
                    </Text>
                  );
                })()}
              </View>
              <Text style={styles.budgetValue}>{safeBudget}tr VNĐ</Text>
            </View>

            <View
              style={styles.sliderTrackContainer}
              onLayout={(e) => {
                const w = e.nativeEvent.layout.width;
                if (w > 0) {
                  setSliderWidth(w);
                  sliderWidthRef.current = w;
                }
              }}
              {...(Platform.OS !== 'web' ? panResponder.panHandlers : {})}
            >
              <View style={styles.sliderTrack} />
              <View style={[styles.sliderActiveTrack, { width: `${(safeBudget / 30) * 100}%` }]} />
              <View style={[styles.sliderThumb, { left: `${(safeBudget / 30) * 100}%` }]} />
              {Platform.OS === 'web' ? (
                React.createElement('input', {
                  type: 'range',
                  min: 1,
                  max: 30,
                  step: 1,
                  value: safeBudget,
                  onChange: (e: any) => {
                    const val = Number(e.target.value);
                    if (!isNaN(val)) setBudget(val);
                  },
                  style: {
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    width: '100%',
                    height: '100%',
                    opacity: 0,
                    cursor: 'ew-resize',
                    zIndex: 10,
                    margin: 0,
                    padding: 0,
                  },
                })
              ) : (
                <Pressable style={StyleSheet.absoluteFill} onPress={handleSliderPress} />
              )}
            </View>
            <View style={styles.sliderLabels}>
              <Text style={styles.sliderLabelText}>TIẾT KIỆM (1tr)</Text>
              <Text style={styles.sliderLabelText}>SANG CHẢNH (30tr+)</Text>
            </View>

            {/* Quick budget chips */}
            <View style={styles.budgetChipsContainer}>
              {[2, 5, 10, 15, 20, 30].map((presetVal) => {
                const isSelected = safeBudget === presetVal;
                return (
                  <Pressable
                    key={presetVal}
                    style={[styles.budgetChip, isSelected && styles.budgetChipActive]}
                    onPress={() => setBudget(presetVal)}
                  >
                    <Text
                      style={[styles.budgetChipText, isSelected && styles.budgetChipTextActive]}
                    >
                      {presetVal}tr
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Submit button */}
          <View style={styles.footer}>
            <Pressable
              style={[styles.submitBtn, isSubmitting && { opacity: 0.7 }]}
              disabled={isSubmitting}
              onPress={handleSubmitPlan}
            >
              {isSubmitting ? (
                <ActivityIndicator size="small" color={themeColor('#FFFFFF')} />
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={styles.submitBtnText}>Khởi tạo lịch trình AI</Text>
                  <Ionicons name="sparkles" size={16} color={themeColor('#FFFFFF')} />
                </View>
              )}
            </Pressable>
          </View>

          <View style={{ height: Spacing.xl }} />
        </ScrollView>
      )}

      {/* Search Places Modal */}
      <Modal
        visible={searchModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setSearchModalVisible(false)}
      >
        <SafeAreaView style={styles.searchModalSafe}>
          <View style={styles.searchModalHeader}>
            <View style={styles.searchModalTitleRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.searchModalTitle}>Thêm địa điểm vào lịch trình</Text>
                <Text style={styles.searchModalSubtitle}>
                  Địa điểm được chọn chắc chắn sẽ xuất hiện trong chuyến đi
                </Text>
              </View>
              <Pressable
                style={styles.searchModalCloseBtn}
                onPress={() => setSearchModalVisible(false)}
                hitSlop={8}
              >
                <Ionicons name="close" size={22} color={themeColor('#0F172A')} />
              </Pressable>
            </View>

            <View style={styles.searchBar}>
              <Ionicons name="search-outline" size={18} color={themeColor('#64748B')} />
              <TextInput
                style={styles.searchBarInput}
                placeholder="Tìm địa điểm (vd: Cầu Vàng, Bà Nà Hills)..."
                placeholderTextColor={themeColor(Colors.textMuted)}
                value={searchQuery}
                onChangeText={handleSearchPlaces}
                autoCorrect={false}
                clearButtonMode="while-editing"
              />
              {searchLoading && <ActivityIndicator size="small" color={themeColor('#0052B4')} />}
            </View>
          </View>

          <FlatList
            data={searchResults}
            keyExtractor={(item) => item.googlePlaceId || String(item.id)}
            contentContainerStyle={styles.searchResultsList}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              !searchLoading ? (
                <View style={styles.emptySearchContainer}>
                  <Ionicons name="map-outline" size={44} color={themeColor('#CBD5E1')} />
                  <Text style={styles.emptySearchTitle}>
                    {searchQuery.trim()
                      ? 'Không tìm thấy địa điểm phù hợp'
                      : 'Nhập từ khóa để tìm kiếm địa điểm'}
                  </Text>
                  <Text style={styles.emptySearchDesc}>
                    {searchQuery.trim()
                      ? 'Hãy thử tìm với tên ngắn gọn hoặc không dấu'
                      : 'Ví dụ: Bà Nà Hills, Phố cổ Hội An, Chợ Bến Thành...'}
                  </Text>
                </View>
              ) : null
            }
            renderItem={({ item }) => {
              const isSelected = selectedPlaces.some(
                (p) =>
                  (p.googlePlaceId && p.googlePlaceId === item.googlePlaceId) ||
                  p.name === item.name,
              );
              const photoUrl = item.primaryPhoto?.url || item.photos?.[0]?.photoUrl || '';

              return (
                <Pressable
                  style={[styles.searchResultCard, isSelected && styles.searchResultCardSelected]}
                  onPress={() => handleToggleSelectPlace(item)}
                >
                  <SmartImage
                    source={photoUrl ? { uri: photoUrl } : null}
                    categoryInfo={{ name: item.name }}
                    style={styles.searchResultThumb}
                    resizeMode="cover"
                    showIllustrationBadge={true}
                    badgePosition="top-left"
                  />
                  <View style={styles.searchResultInfo}>
                    <Text style={styles.searchResultName} numberOfLines={1}>
                      {item.name}
                    </Text>
                    {item.formattedAddress ? (
                      <View style={styles.searchResultAddressRow}>
                        <Ionicons name="location-outline" size={12} color={themeColor('#64748B')} />
                        <Text style={styles.searchResultAddress} numberOfLines={1}>
                          {item.formattedAddress}
                        </Text>
                      </View>
                    ) : null}
                    {item.rating ? (
                      <View style={styles.searchResultRatingRow}>
                        <Ionicons name="star" size={12} color={themeColor('#F59E0B')} />
                        <Text style={styles.searchResultRatingText}>{item.rating.toFixed(1)}</Text>
                      </View>
                    ) : null}
                  </View>
                  <View style={styles.searchResultCheckCol}>
                    <Ionicons
                      name={isSelected ? 'checkmark-circle' : 'add-circle-outline'}
                      size={24}
                      color={themeColor(isSelected ? '#0052B4' : '#94A3B8')}
                    />
                  </View>
                </Pressable>
              );
            }}
          />

          <View style={styles.searchModalFooter}>
            <Text style={styles.selectedCountText}>
              Đã chọn:{' '}
              <Text style={{ fontWeight: '700', color: themeColor('#0052B4') }}>
                {selectedPlaces.length}
              </Text>
              /10 địa điểm
            </Text>
            <Pressable
              style={styles.searchModalDoneBtn}
              onPress={() => setSearchModalVisible(false)}
            >
              <Text style={styles.searchModalDoneBtnText}>Hoàn tất ({selectedPlaces.length})</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </Modal>

      {/* Date Picker Modal */}
      <Modal
        visible={showDatePicker}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowDatePicker(false)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setShowDatePicker(false)}>
          <Pressable style={styles.calendarModalContent} onPress={(e) => e.stopPropagation()}>
            <View style={styles.calendarHeader}>
              <Pressable
                onPress={() => setCalendarMonthOffset((m) => Math.max(0, m - 1))}
                disabled={calendarMonthOffset === 0}
                style={[styles.calendarNavBtn, calendarMonthOffset === 0 && { opacity: 0.3 }]}
              >
                <Ionicons name="chevron-back" size={18} color={themeColor('#0052B4')} />
              </Pressable>
              <Text style={styles.calendarMonthTitle}>
                {getCalendarMonthTitle(calendarMonthOffset)}
              </Text>
              <Pressable
                onPress={() => setCalendarMonthOffset((m) => Math.min(11, m + 1))}
                style={styles.calendarNavBtn}
              >
                <Ionicons name="chevron-forward" size={18} color={themeColor('#0052B4')} />
              </Pressable>
            </View>

            <View style={styles.calendarWeekDaysRow}>
              {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((d) => (
                <Text key={d} style={styles.calendarWeekDayText}>
                  {d}
                </Text>
              ))}
            </View>

            <View style={styles.calendarDaysGrid}>
              {getCalendarDays(calendarMonthOffset).map((dayObj, i) => {
                if (!dayObj.dateStr) {
                  return <View key={i} style={styles.calendarDayCell} />;
                }
                const isSelected = startDateStr === dayObj.dateStr;
                const isPast = dayObj.isPast;

                return (
                  <Pressable
                    key={i}
                    disabled={isPast}
                    style={[
                      styles.calendarDayCell,
                      isSelected && styles.calendarDayCellSelected,
                      isPast && { opacity: 0.25 },
                    ]}
                    onPress={() => {
                      setStartDateStr(dayObj.dateStr!);
                      setShowDatePicker(false);
                    }}
                  >
                    <Text
                      style={[
                        styles.calendarDayText,
                        isSelected && styles.calendarDayTextSelected,
                        dayObj.isToday &&
                          !isSelected && { color: themeColor('#0052B4'), fontWeight: '700' },
                      ]}
                    >
                      {dayObj.dayNum}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable style={styles.calendarCloseBtn} onPress={() => setShowDatePicker(false)}>
              <Text style={styles.calendarCloseBtnText}>Đóng</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Join Trip with Invite Code Modal */}
      <Modal
        visible={joinModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!joinInFlightRef.current) {
            setScanQrVisible(false);
            setJoinModalVisible(false);
          }
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalOverlay}
        >
          <View style={styles.joinModalCard}>
            <View style={styles.joinModalHeader}>
              <View style={styles.joinModalIconCircle}>
                <Ionicons name="key" size={20} color={themeColor('#0052B4')} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.joinModalTitle}>Tham gia chuyến đi</Text>
                <Text style={styles.joinModalSubtitle}>Nhập mã mời hoặc dán liên kết</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Đóng nhập mã mời"
                disabled={joiningTrip}
                onPress={() => {
                  setScanQrVisible(false);
                  setJoinModalVisible(false);
                }}
                hitSlop={8}
              >
                <Ionicons name="close" size={22} color={themeColor('#64748B')} />
              </Pressable>
            </View>

            <ScrollView
              style={{ maxHeight: Math.max(160, windowHeight - 180) }}
              contentContainerStyle={styles.joinModalBody}
              keyboardShouldPersistTaps="handled"
            >
              {scanQrVisible ? (
                <>
                  <InviteQrScanner
                    onInvite={(token) => {
                      setJoinInput(token);
                      setScanQrVisible(false);
                      void handleJoinTrip(token);
                    }}
                  />
                  <Pressable
                    accessibilityRole="button"
                    style={styles.scanQrButton}
                    onPress={() => setScanQrVisible(false)}
                  >
                    <Ionicons name="key-outline" size={20} color="#0058A8" />
                    <Text style={styles.scanQrButtonText}>Quay lại nhập mã mời</Text>
                  </Pressable>
                </>
              ) : (
                <>
                  <Text style={styles.joinInputLabel}>Mã mời (Token) hoặc Liên kết</Text>
                  <TextInput
                    style={styles.joinTextInput}
                    value={joinInput}
                    onChangeText={setJoinInput}
                    placeholder="Ví dụ: d83c21a4-921d... hoặc link /join/..."
                    placeholderTextColor={themeColor(Colors.textMuted)}
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                  <Text style={styles.joinInputHint}>
                    {'💡 Mã mời được người tạo chuyến đi chia sẻ trong mục "Mời bạn bè".'}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Quét QR mời tham gia chuyến đi"
                    disabled={joiningTrip}
                    style={styles.scanQrButton}
                    onPress={() => {
                      Keyboard.dismiss();
                      setScanQrVisible(true);
                    }}
                  >
                    <Ionicons name="qr-code-outline" size={22} color="#0058A8" />
                    <Text style={styles.scanQrButtonText}>Quét QR</Text>
                  </Pressable>

                  <View style={styles.joinModalActions}>
                    <Pressable
                      style={styles.joinCancelBtn}
                      onPress={() => setJoinModalVisible(false)}
                      disabled={joiningTrip}
                    >
                      <Text style={styles.joinCancelBtnText}>Hủy</Text>
                    </Pressable>

                    <Pressable
                      style={[styles.joinSubmitBtn, joiningTrip && styles.joinSubmitBtnDisabled]}
                      onPress={() => void handleJoinTrip()}
                      disabled={joiningTrip}
                    >
                      {joiningTrip ? (
                        <ActivityIndicator size="small" color={themeColor('#FFFFFF')} />
                      ) : (
                        <>
                          <Ionicons name="enter-outline" size={16} color={themeColor('#FFFFFF')} />
                          <Text style={styles.joinSubmitBtnText}>Tham gia ngay</Text>
                        </>
                      )}
                    </Pressable>
                  </View>
                </>
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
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
  scanQrButton: {
    minHeight: 44,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
  },
  scanQrButtonText: { color: '#0058A8', fontSize: FontSize.sm, fontWeight: '700' },
  safe: { flex: 1, backgroundColor: Colors.background },
  scrollContent: {
    paddingBottom: Spacing.lg,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.white,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.inputBg,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.separator,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: Colors.blue400,
  },
  modeSwitcher: {
    flexDirection: 'row',
    backgroundColor: '#E2E8F0',
    marginHorizontal: Spacing.lg,
    marginTop: Spacing.md,
    borderRadius: BorderRadius.md,
    padding: 3,
  },
  modeTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: BorderRadius.sm,
  },
  modeTabActive: {
    backgroundColor: Colors.blue600,
  },
  modeTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  modeTabTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  roleFilterRow: {
    gap: 8,
    flexWrap: 'wrap',
    flexDirection: 'row',
    paddingHorizontal: Spacing.lg,
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.md,
    marginBottom: Spacing.sm,
  },
  joinTripHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EFF6FF',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  joinTripHeaderBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0052B4',
  },
  joinModalCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 8,
  },
  joinModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 10,
  },
  joinModalIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  joinModalTitle: {
    fontSize: FontSize.md,
    fontWeight: '800',
    color: '#0F172A',
  },
  joinModalSubtitle: {
    fontSize: FontSize.xs,
    color: '#64748B',
    marginTop: 1,
  },
  joinModalBody: {
    padding: 16,
  },
  joinInputLabel: {
    fontSize: FontSize.xs + 1,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 6,
  },
  joinTextInput: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: FontSize.sm,
    color: '#0F172A',
  },
  joinInputHint: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 8,
    lineHeight: 16,
  },
  joinModalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  joinCancelBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
  },
  joinCancelBtnText: {
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: '#64748B',
  },
  joinSubmitBtn: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#0052B4',
  },
  joinSubmitBtnDisabled: {
    backgroundColor: '#94A3B8',
  },
  joinSubmitBtnText: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  filterChipItem: {
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  filterChipItemActive: {
    backgroundColor: '#0066CC',
    borderColor: '#0066CC',
  },
  filterChipItemText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#475569',
  },
  filterChipItemTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  tripCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...Shadow.card,
  },
  tripCardImage: {
    width: '100%',
    height: 140,
    backgroundColor: '#CBD5E1',
  },
  tripCardBody: {
    padding: Spacing.md,
    gap: 8,
  },
  tripCardTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  tripCardMetaRow: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  tripCardMetaText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  badgePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  badgePillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  tripCardFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 8,
    marginTop: 4,
  },
  deleteTripBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  titleSection: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xs,
  },
  pageTitle: {
    fontSize: FontSize.xl,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  section: {
    paddingHorizontal: Spacing.lg,
    marginTop: Spacing.md,
    gap: Spacing.md,
  },
  formGroup: {
    gap: Spacing.xs,
  },
  label: {
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  input: {
    backgroundColor: Colors.white,
    borderWidth: 1.5,
    borderColor: Colors.inputBorder,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    height: 48,
    fontSize: FontSize.base,
    color: Colors.textPrimary,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  stepperContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.white,
    borderWidth: 1.5,
    borderColor: Colors.inputBorder,
    borderRadius: BorderRadius.md,
    height: 48,
    paddingHorizontal: Spacing.xs,
  },
  stepperBtn: {
    width: 32,
    height: 32,
    backgroundColor: Colors.blue50,
    borderRadius: BorderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperBtnText: {
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Colors.blue500,
  },
  stepperValueContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stepperValue: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  selectedHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  addBtn: {
    paddingVertical: Spacing.xs,
  },
  addBtnText: {
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Colors.blue500,
  },
  placesScroll: {
    marginTop: Spacing.xs,
  },
  placesContainer: {
    gap: Spacing.sm,
  },
  placeCard: {
    width: 100,
    height: 100,
    borderRadius: BorderRadius.md,
    overflow: 'hidden',
    position: 'relative',
    ...Shadow.card,
  },
  placeImage: {
    width: '100%',
    height: '100%',
  },
  deleteBtn: {
    position: 'absolute',
    top: Spacing.xs,
    right: Spacing.xs,
    backgroundColor: 'rgba(0,0,0,0.5)',
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeName: {
    position: 'absolute',
    bottom: Spacing.xs,
    left: Spacing.xs,
    right: Spacing.xs,
    color: Colors.white,
    fontSize: FontSize.xs,
    fontWeight: '700',
    textShadowColor: 'rgba(0, 0, 0, 0.75)',
    textShadowOffset: { width: -1, height: 1 },
    textShadowRadius: 10,
  },
  cardSection: {
    backgroundColor: Colors.white,
    marginHorizontal: Spacing.lg,
    marginTop: Spacing.md,
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.separator,
    ...Shadow.card,
  },
  cardSectionTitle: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  cardSectionSubtitle: {
    fontSize: FontSize.xs,
    color: '#64748B',
    marginTop: 2,
  },
  needsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  needCard: {
    width: '48%',
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.white,
  },
  needCardChecked: {
    borderColor: Colors.blue500,
    backgroundColor: '#F0F7FF',
  },
  needCardLeft: {
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  needIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  needIconWrapChecked: {
    backgroundColor: '#E0F2FE',
  },
  needCardText: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#1E293B',
  },
  needCardTextChecked: {
    color: '#0052B4',
    fontWeight: '700',
  },
  needCardSubtext: {
    flexShrink: 1,
    fontSize: 10,
    color: '#64748B',
    marginTop: 1,
  },
  needCardSubtextChecked: {
    color: '#0284C7',
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: Colors.inputBorder,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.white,
    marginLeft: 4,
  },
  checkboxChecked: {
    backgroundColor: Colors.blue500,
    borderColor: Colors.blue500,
  },
  stylesWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  styleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    borderRadius: BorderRadius.full,
    borderWidth: 1.5,
    borderColor: Colors.inputBorder,
    backgroundColor: Colors.white,
  },
  styleChipSelected: {
    backgroundColor: Colors.blue500,
    borderColor: Colors.blue500,
  },
  styleChipText: {
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  styleChipTextSelected: {
    color: Colors.white,
  },
  budgetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  budgetValue: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Colors.blue600,
  },
  sliderTrackContainer: {
    height: 30,
    justifyContent: 'center',
    position: 'relative',
  },
  sliderTrack: {
    height: 6,
    backgroundColor: Colors.blue100,
    borderRadius: 3,
    width: '100%',
  },
  sliderActiveTrack: {
    height: 6,
    backgroundColor: Colors.blue500,
    borderRadius: 3,
    position: 'absolute',
  },
  sliderThumb: {
    position: 'absolute',
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: Colors.blue500,
    marginLeft: -10,
    ...Shadow.button,
  },
  sliderLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  sliderLabelText: {
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Colors.blue300,
  },
  budgetChipsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  budgetChip: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  budgetChipActive: {
    backgroundColor: '#E0F2FE',
    borderColor: '#0284C7',
  },
  budgetChipText: {
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: '#64748B',
  },
  budgetChipTextActive: {
    color: '#0058A8',
    fontWeight: '700',
  },

  footer: {
    paddingHorizontal: Spacing.lg,
    marginTop: Spacing.lg,
  },
  submitBtn: {
    height: 48,
    backgroundColor: Colors.blue500,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadow.button,
  },
  submitBtnText: {
    color: Colors.white,
    fontSize: FontSize.base,
    fontWeight: '700',
  },
  emptyPlacesCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderStyle: 'dashed',
    padding: 14,
    marginTop: 8,
    gap: 10,
  },
  emptyPlacesIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyPlacesTitle: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: '#0F172A',
  },
  emptyPlacesSubtitle: {
    fontSize: FontSize.xs,
    color: '#64748B',
    marginTop: 2,
  },
  searchModalSafe: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  searchModalHeader: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  searchModalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  searchModalTitle: {
    fontSize: FontSize.md,
    fontWeight: '800',
    color: '#0F172A',
  },
  searchModalSubtitle: {
    fontSize: FontSize.xs,
    color: '#64748B',
    marginTop: 2,
  },
  searchModalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  searchBarInput: {
    flex: 1,
    fontSize: FontSize.sm,
    color: '#0F172A',
    paddingVertical: 0,
  },
  searchResultsList: {
    padding: Spacing.md,
    gap: 10,
  },
  emptySearchContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 50,
    gap: 10,
  },
  emptySearchTitle: {
    fontSize: FontSize.sm + 1,
    fontWeight: '700',
    color: '#334155',
  },
  emptySearchDesc: {
    fontSize: FontSize.xs,
    color: '#94A3B8',
    textAlign: 'center',
    paddingHorizontal: 30,
  },
  searchResultCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  searchResultCardSelected: {
    borderColor: '#0052B4',
    backgroundColor: '#F0F7FF',
  },
  searchResultThumb: {
    width: 56,
    height: 56,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
  },
  searchResultInfo: {
    flex: 1,
    gap: 3,
  },
  searchResultName: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: '#0F172A',
  },
  searchResultAddressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  searchResultAddress: {
    fontSize: FontSize.xs - 1,
    color: '#64748B',
    flex: 1,
  },
  searchResultRatingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  searchResultRatingText: {
    fontSize: FontSize.xs - 1,
    fontWeight: '700',
    color: '#B45309',
  },
  searchResultCheckCol: {
    paddingRight: 4,
  },
  searchModalFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    backgroundColor: '#FFFFFF',
  },
  selectedCountText: {
    fontSize: FontSize.sm,
    color: '#475569',
  },
  searchModalDoneBtn: {
    backgroundColor: '#0052B4',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  searchModalDoneBtnText: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  quickDateRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  quickDateChip: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  quickDateChipActive: {
    backgroundColor: Colors.blue500,
    borderColor: Colors.blue500,
  },
  quickDateChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#334155',
  },
  quickDateChipTextActive: {
    color: '#FFFFFF',
  },
  customDateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
  },
  advancedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  advancedTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  advancedSubtitle: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  advancedTimeContent: {
    marginTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 10,
  },
  timeInputsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  timeCol: {
    flex: 1,
  },
  timeLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 4,
  },
  timeInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
  },
  quickTimeRow: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    gap: 4,
    marginTop: 6,
  },
  quickTimeChip: {
    paddingVertical: 3,
    paddingHorizontal: 6,
    borderRadius: 6,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  quickTimeChipActive: {
    backgroundColor: Colors.blue500,
    borderColor: Colors.blue500,
  },
  quickTimeText: {
    fontSize: 10,
    color: '#475569',
    fontWeight: '600',
  },
  quickTimeTextActive: {
    color: '#FFFFFF',
  },
  timeHint: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 8,
    fontStyle: 'italic',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.lg,
  },
  calendarModalContent: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: Spacing.md,
    ...Shadow.card,
  },
  calendarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  calendarNavBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: '#EFF6FF',
  },
  calendarMonthTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  calendarWeekDaysRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 8,
  },
  calendarWeekDayText: {
    width: '14.28%',
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  calendarDaysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calendarDayCell: {
    width: '14.28%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 2,
    borderRadius: 19,
  },
  calendarDayCellSelected: {
    backgroundColor: Colors.blue500,
  },
  calendarDayText: {
    fontSize: 13,
    color: '#0F172A',
    fontWeight: '500',
  },
  calendarDayTextSelected: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  calendarCloseBtn: {
    marginTop: 12,
    alignItems: 'center',
    paddingVertical: 10,
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
  },
  calendarCloseBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },
});

const compactStyles = StyleSheet.create({
  header: { paddingHorizontal: 16 },
  row: { flexDirection: 'column' },
  timeInputsRow: { flexDirection: 'column' },
  needCard: { width: '100%' },
  cardSection: { marginHorizontal: 16 },
  modeSwitcher: { marginHorizontal: 16 },
  budgetHeader: { flexDirection: 'column', alignItems: 'flex-start', gap: 8 },
});
