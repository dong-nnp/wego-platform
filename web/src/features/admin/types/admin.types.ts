export type Role = 'ADMIN' | 'MODERATOR' | 'USER';
export type UserStatus = 'ACTIVE' | 'BANNED' | 'DELETED';
export type BusinessStatus = 'OPERATIONAL' | 'CLOSED_TEMPORARILY' | 'CLOSED_PERMANENTLY';
export type CacheStatus = 'VALID' | 'EXPIRED';
export type ReportStatus = 'PENDING' | 'RESOLVED' | 'DISMISSED';
export type ContentTargetType = 'POST' | 'COMMENT' | 'REVIEW' | 'PLACE_PHOTO';
export type ContentReportReason =
  'SPAM' | 'HARASSMENT' | 'INAPPROPRIATE' | 'MISINFORMATION' | 'COPYRIGHT' | 'OTHER';
export type ClosureReportReason = 'CLOSED_TEMPORARILY' | 'CLOSED_PERMANENTLY';
export type PaymentStatus = 'PENDING' | 'SUCCESS' | 'FAILED' | 'CANCELLED' | 'EXPIRED' | 'REFUNDED';
export type TripStatus =
  | 'DRAFT'
  | 'GENERATING'
  | 'GENERATION_FAILED'
  | 'PLANNING'
  | 'COMPLETED'
  | 'CANCELLED';
export type QuotaAction =
  'PURCHASE_TRIP_PACKAGE' | 'GENERATE_TRIP' | 'REGENERATE_TRIP' | 'REFUND' | 'ADMIN_ADJUST';

export interface AdminTrip {
  id: number;
  title: string;
  status: TripStatus;
  visibility: 'PRIVATE' | 'PUBLIC';
  numberOfPeople: number | null;
  estimatedCost: number | null;
  usedAIEditCount: number;
  daysCount: number;
  placesCount: number;
  createdAt: string;
  user: {
    id: number;
    fullName: string;
    email: string;
  };
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export interface AdminSession {
  id: number;
  fullName: string;
  email: string;
  role: 'ADMIN';
  status: UserStatus;
}

export interface DashboardMetrics {
  pendingContentReports: number;
  pendingClosureReports: number;
  pendingPayments: number;
  failedTripsLast24Hours: number;
  bannedUsers: number;
}

export interface TractionTrendPoint {
  label: string;
  newUsers: number;
  tripsCreated: number;
  successfulPayments: number;
  revenueVnd: number;
}

export interface AdminTractionMetrics {
  range: { from: string | null; to: string | null; granularity: 'day' | 'week' };
  activation: {
    totalAccounts: number;
    verifiedAccounts: number;
    activatedUsers: number;
    returningUsers: number;
    activationRatePercent: number;
  };
  productUsage: {
    tripsCreated: number;
    aiMessages: number;
    communityPosts: number;
    placeReviews: number;
  };
  conversion: {
    payingCustomers: number;
    successfulTransactions: number;
    totalRevenueVnd: number;
    conversionRatePercent: number;
    activationToConversionPercent: number;
  };
  trend: TractionTrendPoint[];
}

export interface ActorSummary {
  id: number;
  fullName: string;
  email: string;
  createdAt?: string;
}

export interface AdminUser {
  id: number;
  fullName: string;
  email: string;
  role: Role;
  status: UserStatus;
  remainingTrips: number;
  isVerified: boolean;
  createdAt: string;
  avatarUrl?: string | null;
  stats: { tripsCount: number; reviewsCount: number; postsCount: number };
}

export interface TripQuotaLog {
  id: number;
  action: QuotaAction;
  beforeTrips: number;
  changeTrips: number;
  afterTrips: number;
  description: string | null;
  createdAt: string;
  payment?: {
    id: number;
    transactionCode: string;
    status?: PaymentStatus;
    amount?: number;
  } | null;
  trip?: { id: number; title: string; status?: string } | null;
}

export interface TripPackageSummary {
  id: number;
  code: string;
  name: string;
  tripCount: number;
  price?: number;
  description?: string | null;
}

export interface UserPaymentSummary {
  id: number;
  transactionCode: string;
  providerPaymentId: string | null;
  amount: number;
  status: PaymentStatus;
  paidAt: string | null;
  createdAt: string;
  tripPackage: TripPackageSummary;
}

export interface AdminUserDetail extends Omit<AdminUser, 'stats'> {
  phoneNumber: string | null;
  dateOfBirth: string | null;
  gender: 'MALE' | 'FEMALE' | 'OTHER' | null;
  updatedAt: string;
  stats: AdminUser['stats'] & { paymentsCount: number };
  recentPayments: UserPaymentSummary[];
  recentQuotaLogs: TripQuotaLog[];
}

export interface ContentTargetSummary {
  title: string;
  content: string | null;
  author: ActorSummary | null;
  status: string;
  imageUrl?: string;
  context?: string;
}

export interface ContentReportItem {
  id: number;
  targetType?: ContentTargetType;
  targetId?: number;
  reason: ContentReportReason;
  note: string | null;
  status: ReportStatus;
  resolutionNote?: string | null;
  resolvedAt?: string | null;
  createdAt: string;
  reporter: ActorSummary;
  resolvedBy?: ActorSummary | null;
}

export interface ContentReportGroup {
  targetType: ContentTargetType;
  targetId: number;
  target: ContentTargetSummary | null;
  reportCount: number;
  reasons: ContentReportReason[];
  latestReport: ContentReportItem | null;
  latestReportedAt: string | null;
}

export interface ModerationHistoryItem {
  id: number;
  action: string;
  reason: string;
  beforeData?: Record<string, unknown> | null;
  afterData?: Record<string, unknown> | null;
  createdAt: string;
  admin: ActorSummary;
}

export interface ContentReportDetail {
  report: ContentReportItem & { targetType: ContentTargetType; targetId: number };
  target: ContentTargetSummary | null;
  relatedReports: ContentReportItem[];
  moderationHistory: ModerationHistoryItem[];
}

export interface AdminPlace {
  id: number;
  googlePlaceId: string;
  name: string;
  formattedAddress: string | null;
  businessStatus: BusinessStatus | null;
  cacheStatus: CacheStatus;
  isCurated: boolean;
  lastUpdated: string | null;
  createdAt: string;
  photoCount: number;
}

export interface PlacePhoto {
  id: number;
  url: string;
  source: string;
  isPrimary: boolean;
  isIllustrative: boolean;
  width: number | null;
  height: number | null;
  uploadedById: number | null;
  uploadedBy: ActorSummary | null;
  createdAt: string;
}

export interface ClosurePlaceSummary {
  id: number;
  googlePlaceId: string;
  name: string;
  formattedAddress: string | null;
  businessStatus: BusinessStatus | null;
  cacheStatus: CacheStatus;
  lastUpdated: string | null;
}

export interface ClosureReportItem {
  id: number;
  placeCacheId: number;
  reason: ClosureReportReason;
  comment: string | null;
  status: ReportStatus;
  resolutionNote?: string | null;
  resolvedAt?: string | null;
  createdAt: string;
  reporter: ActorSummary;
  resolvedBy?: ActorSummary | null;
  placeCache?: ClosurePlaceSummary;
}

export interface AdminPlaceDetail extends Omit<AdminPlace, 'photoCount'> {
  description: string | null;
  types: string | null;
  latitude: number | string | null;
  longitude: number | string | null;
  googleRating: number | string | null;
  googleReviewCount: number | null;
  priceLevel: number | null;
  website: string | null;
  phoneNumber: string | null;
  openingHours: string | null;
  googleMapsUri: string | null;
  category: { id: number; name: string } | null;
  photos: PlacePhoto[];
  placeTags: Array<{ tag: { id: number; name: string } }>;
  closureReports: ClosureReportItem[];
  stats: { favoriteCount: number; tripAppearanceCount: number };
  reviewSummary: { average: number | null; count: number };
}

export interface ClosureReportGroup {
  place: ClosurePlaceSummary | null;
  reportCount: number;
  reasonCounts: Record<ClosureReportReason, number>;
  latestReport: ClosureReportItem | null;
  latestReportedAt: string | null;
}

export interface ClosureReportDetail {
  report: ClosureReportItem & { placeCache: ClosurePlaceSummary };
  relatedReports: ClosureReportItem[];
  moderationHistory: ModerationHistoryItem[];
}

export interface PaymentUser {
  id: number;
  fullName: string;
  email: string;
  status?: UserStatus;
}

export interface AdminPayment {
  id: number;
  amount: number;
  paymentMethod: string | null;
  status: PaymentStatus;
  transactionCode: string;
  providerPaymentId: string | null;
  createdAt: string;
  paidAt: string | null;
  expiresAt: string | null;
  user: PaymentUser;
  tripPackage: TripPackageSummary;
}

export interface AdminPaymentDetail extends AdminPayment {
  paymentType: string;
  checkoutUrl: string | null;
  note: string | null;
  updatedAt: string;
  tripQuotaLogs: TripQuotaLog[];
  auditLogs: AdminAuditLog[];
}

export interface AdminAuditLog {
  id: number;
  action: string;
  targetType: string;
  targetId: string;
  reason: string;
  beforeData: Record<string, unknown> | null;
  afterData: Record<string, unknown> | null;
  createdAt: string;
  admin: ActorSummary;
}
