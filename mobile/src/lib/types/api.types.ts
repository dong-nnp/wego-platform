export type UserStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
export type Gender = 'MALE' | 'FEMALE' | 'OTHER';
export type PostVisibility = 'PUBLIC' | 'PRIVATE' | 'FRIENDS';
export type PostStatus = 'ACTIVE' | 'HIDDEN' | 'DELETED';

// --- AUTH ---
export interface AuthUser {
  id: number;
  fullName: string;
  email: string;
  avatarUrl: string | null;
  isVerified: boolean;
  status: UserStatus;
  remainingTrips: number;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
}

export interface TokenPairResponse {
  accessToken: string;
  refreshToken: string;
}

export interface MessageResponse {
  message: string;
}

export interface VerifyOtpResponse {
  resetToken: string;
}

// --- USERS / PROFILE ---
export interface UserProfileStats {
  tripsCount: number;
  reviewsCount: number;
  favoritesCount: number;
}

export interface UserProfile {
  id: number;
  fullName: string;
  email: string;
  avatarUrl: string | null;
  phoneNumber: string | null;
  dateOfBirth: string | null;
  gender: Gender | null;
  remainingTrips: number;
  isVerified: boolean;
  status: UserStatus;
  createdAt: string;
  interests: string[];
  travelStyles: string[];
  stats: UserProfileStats;
}

export interface UpdateUserProfilePayload {
  fullName?: string;
  avatarUrl?: string | null;
  phoneNumber?: string | null;
  dateOfBirth?: string | null;
  gender?: Gender | null;
  interests?: string[];
  travelStyles?: string[];
}

export interface TopDestinationResponse {
  destination: string | null;
  completedTripsCount: number;
  coverPhoto: string | null;
  label: string;
}

export interface RecentActivityItem {
  id: string; // "review_123" | "trip_456"
  type: 'REVIEW' | 'TRIP_CREATED';
  title: string;
  subtitle: string;
  imageUrl: string | null;
  referenceId: string;
  metadata?: Record<string, any>;
  createdAt: string;
}

export interface RecentActivitiesResponse {
  data: RecentActivityItem[];
}

// --- COMMUNITY ---
export interface CommunityAuthor {
  id: number;
  fullName: string;
  avatarUrl: string | null;
}

export interface CommunityTripSummary {
  id: number;
  title: string;
  startDate: string | null;
  endDate: string | null;
  estimatedCost: number | null;
  _count?: { days: number };
}

export interface CommunityPostSummary {
  id: number;
  userId: number;
  tripId: number | null;
  title: string | null;
  content: string;
  coverImage: string | null;
  experienceRating?: number | null;
  media?: Array<{
    id: number;
    url: string;
    mediaType: 'IMAGE' | 'VIDEO';
    publicId?: string | null;
    orderIndex: number;
    thumbnailUrl?: string | null;
  }>;
  visibility: PostVisibility;
  status: PostStatus;
  likeCount: number;
  commentCount: number;
  createdAt: string;
  updatedAt: string;
  user: CommunityAuthor;
  isLiked: boolean;
  trip?: CommunityTripSummary | null;
}

export interface CommunityTripPlace {
  id: number;
  orderIndex: number;
  arrivalTime: string | null;
  duration: number | null;
  estimatedCost: number | null;
  transportation: string | null;
  note: string | null;
  aiPlaceName?: string | null;
  aiDescription?: string | null;
  placeCache?: {
    id: number;
    name: string;
    formattedAddress?: string | null;
    googleRating?: number | null;
    photos?: Array<{ photoUrl?: string; url?: string }>;
  } | null;
  name?: string;
  title?: string;
}

export interface CommunityTripDay {
  id?: number;
  dayNumber?: number;
  title?: string | null;
  places?: CommunityTripPlace[];
  [key: string]: unknown;
}

export interface CommunityTrip {
  id: number;
  title: string;
  description?: string | null;
  startDate: string | null;
  endDate: string | null;
  estimatedCost?: number | null;
  numberOfPeople?: number | null;
  days: CommunityTripDay[];
}

export interface CommunityPostDetail extends Omit<CommunityPostSummary, 'trip'> {
  trip: CommunityTrip | null;
}

export interface CommunityPostListResponse {
  data: CommunityPostSummary[];
  total: number;
}

export interface LikeResponse {
  isLiked: boolean;
  likeCount: number;
}

export interface CommentItem {
  id: number;
  postId: number;
  userId: number;
  parentCommentId: number | null;
  content: string;
  createdAt: string;
  updatedAt: string;
  user: CommunityAuthor;
  replies?: CommentItem[];
}

export interface CommentListResponse {
  data: CommentItem[];
  total: number;
}

// --- UPLOAD ---
export interface UploadImageResponse {
  url: string;
  publicId?: string;
}

// --- TRIPS ---
export type TripStatus =
  | 'DRAFT'
  | 'GENERATING'
  | 'GENERATION_FAILED'
  | 'PLANNING'
  | 'CONFIRMED'
  | 'COMPLETED'
  | 'CANCELLED';

export type TripRole = 'OWNER' | 'MEMBER';

export interface TripSummaryCounts {
  days: number;
  places: number;
  members: number;
}

export interface TripSummaryItem {
  id: number;
  title: string;
  description: string | null;
  status: TripStatus;
  startDate: string | null;
  endDate: string | null;
  numberOfPeople: number | null;
  estimatedBudget: number | null;
  coverPhoto: string | null;
  totalDays: number;
  totalPlaces: number;
  memberCount: number;
  isOwner: boolean;
  role: TripRole;
  createdAt: string;
  updatedAt: string;
}

export interface TripListResponse {
  data: TripSummaryItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PlacePhotoItem {
  id?: number;
  photoUrl: string;
  source?: 'USER_UPLOAD' | 'OWNER_UPLOAD' | 'SEED_WIKIMEDIA' | 'SEED_UNSPLASH';
  isPrimary?: boolean;
  isIllustrative?: boolean;
  caption?: string | null;
}

export interface PlaceCacheItem {
  id: number;
  googlePlaceId: string;
  name: string;
  formattedAddress: string;
  latitude?: number | null;
  longitude?: number | null;
  rating?: number | null;
  userRatingsTotal?: number | null;
  priceLevel?: number | null;
  primaryType?: string | null;
  website?: string | null;
  phoneNumber?: string | null;
  businessStatus?: string | null;
  photos: PlacePhotoItem[];
}

export interface TripPlaceItem {
  id: number;
  tripDayId: number;
  itemType?: 'PLACE' | 'ACTIVITY';
  locationMode?: 'LINKED' | 'STAY_AT_PREVIOUS' | 'UNSPECIFIED';
  activityTitle?: string | null;
  placeCacheId: number | null;
  orderIndex: number;
  arrivalTime: string | null;
  departureTime: string | null;
  leaveTime?: string | null;
  durationMinutes: number | null;
  duration?: number | null;
  note: string | null;
  aiPlaceName?: string | null;
  aiDescription?: string | null;
  estimatedCost?: number | null;
  isVerified?: boolean;
  placeCache: PlaceCacheItem | null;
}

export interface TripDayItem {
  id: number;
  tripId: number;
  dayNumber: number;
  date: string | null;
  title: string | null;
  dayStartTime: string | null;
  estimatedCost: number | null;
  note: string | null;
  places: TripPlaceItem[];
}

export interface TripMemberItem {
  id: number;
  tripId: number;
  userId: number;
  role: TripRole;
  user: {
    id: number;
    fullName: string;
    avatarUrl: string | null;
    email?: string;
  };
}

export interface TripDetailResponse {
  id: number;
  userId: number;
  title: string;
  description: string | null;
  status: TripStatus;
  startDate: string | null;
  endDate: string | null;
  numberOfPeople: number | null;
  estimatedBudget: number | null;
  visibility: 'PRIVATE' | 'PUBLIC';
  usedAIEditCount: number;
  freeAIEditLimit: number;
  isOwner: boolean;
  days: TripDayItem[];
  members: TripMemberItem[];
  conversationId?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface GenerateTripPayload {
  destination: string;
  numberOfDays?: number;
  startDate?: string;
  numberOfPeople?: number;
  budget?: number;
  travelCompanion?: string;
  transportations?: string[];
  interests?: string[];
  arrivalTime?: string;
  returnDepartureTime?: string;
  selectedPlaceIds?: string[];
}

export interface GenerateTripResponse {
  tripId: number;
  status: TripStatus;
}

export interface GenerateTripStatusResponse {
  id: number;
  status: TripStatus;
  title: string;
  updatedAt: string;
}

// --- AI CONVERSATIONS ---
export interface ConversationSummaryItem {
  id: number;
  userId: number;
  tripId: number | null;
  title: string | null;
  createdAt: string;
  updatedAt: string;
  lastMessage?: string | null;
}

export interface DayPlanPlaceItem {
  orderIndex: number;
  startTime: string; // "07:30"
  endTime: string; // "08:30"
  placeName: string;
  category: 'MEAL' | 'ATTRACTION' | 'ACTIVITY' | 'CAFE';
  mealType?: string; // "Bữa sáng" | "Bữa trưa" | "Bữa tối" | "Cafe"
  duration: number; // Thời lượng tính bằng phút
  description: string;
  isVerified: boolean;
  placeCacheId?: number | null;
  googlePlaceId?: string | null;
  address?: string | null;
  photoUrl?: string | null;
  lat?: number | null;
  lng?: number | null;
  wegoRating: number | null;
  wegoReviewCount: number;
}

export interface DayPlanOption {
  optionId: string;
  dayNumber: number;
  targetDayId?: number;
  baseDayVersion?: string;
  title: string;
  paceBadge: 'Ít di chuyển' | 'Cân bằng' | 'Khám phá nhiều';
  summary: string;
  highlights: string[];
  totalPlaces: number;
  places: DayPlanPlaceItem[];
}

export interface ConversationMessageItem {
  id: number;
  conversationId: number;
  role: 'user' | 'assistant';
  content: string;
  branchType?: 'CLARIFY' | 'SUGGESTION' | 'EDIT' | null;
  itinerarySnapshot?: unknown | null;
  suggestedPlaces?: Array<{
    placeCacheId?: number;
    googlePlaceId: string;
    name: string;
    rating?: number;
    wegoRating?: number | null;
    wegoReviewCount?: number;
    photoUrl?: string;
    formattedAddress?: string;
  }> | null;
  dayPlanOptions?: DayPlanOption[] | null;
  itineraryProposal?: any | null;
  createdAt: string;
}

export interface ConversationDetailResponse {
  id: number;
  userId: number;
  tripId: number | null;
  title: string | null;
  createdAt: string;
  messages: ConversationMessageItem[];
}

export interface BuildTripDraftResponse {
  destination: string;
  numberOfDays?: number;
  startDate?: string;
  numberOfPeople?: number;
  budget?: number;
  travelCompanion?: string;
  transportations?: string[];
  interests?: string[];
  estimatedCost?: number;
  selectedPlaceIds?: string[];
  suggestedPlaceNames?: string[];
}

export interface PlaceSearchParams {
  q?: string;
  limit?: number;
  category?: string;
  minRating?: number;
  radius?: number;
  lat?: number;
  lng?: number;
  tags?: string;
  sort?: 'relevant' | 'near_me' | 'high_rating';
}

export interface PlaceSearchResultItem {
  id: number;
  googlePlaceId: string;
  name: string;
  formattedAddress: string;
  latitude?: number | null;
  longitude?: number | null;
  distance?: number | null;
  rating?: number | null;
  userRatingsTotal?: number | null;
  priceLevel?: number | null;
  primaryType?: string | null;
  types?: string[];
  primaryPhoto?: { url: string } | null;
  photos: { photoUrl: string }[];
}

export interface PlaceDetailResponse extends PlaceCacheItem {
  isFavorited?: boolean;
}

export interface FavoritePlaceItem {
  id: number;
  placeCacheId: number;
  createdAt: string;
  place: {
    id: number;
    googlePlaceId: string;
    name: string;
    formattedAddress: string | null;
    rating: number | null;
    reviewCount: number | null;
    coverPhoto: string | null;
  };
}

export interface FavoritePlacesResponse {
  data: FavoritePlaceItem[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

// --- REVIEWS ---
export type SpendingRange = 'UNDER_50K' | '50K_150K' | '150K_500K' | 'ABOVE_500K';

export interface ReviewItem {
  id: number;
  googlePlaceId?: string;
  userId: number;
  rating: number;
  comment?: string;
  content?: string;
  spendingRange?: SpendingRange | string | null;
  visitDate?: string | null;
  createdAt: string;
  updatedAt: string;
  user: {
    id: number;
    fullName: string;
    avatarUrl: string | null;
  };
  photos: { id: number; photoUrl?: string; url?: string }[];
}

export interface ReviewListResponse {
  data: ReviewItem[];
  total: number;
  page: number;
  limit: number;
}

export interface CreateReviewPayload {
  rating: number;
  comment?: string;
  content?: string;
  spendingRange?: SpendingRange | string;
  visitDate?: string;
  photoUrls?: string[];
  photos?: string[];
}

export interface MyReviewItem {
  id: number;
  rating: number;
  comment: string | null;
  spendingRange?: SpendingRange | string | null;
  createdAt: string;
  updatedAt: string;
  place: {
    id: number;
    googlePlaceId: string;
    name: string;
    formattedAddress: string;
    rating: number | null;
    coverPhoto: string | null;
  };
  photos: {
    id: number;
    url: string;
    isPrimary: boolean;
  }[];
}

export interface MyReviewListResponse {
  data: MyReviewItem[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

// --- PAYMENTS ---
export type TripPackageCode = 'STARTER' | 'EXPLORER' | 'GROUP';
export type PaymentStatus = 'PENDING' | 'SUCCESS' | 'FAILED' | 'CANCELLED' | 'EXPIRED' | 'REFUNDED';

export interface TripPackage {
  id: number;
  code: TripPackageCode;
  name: string;
  tripCount: number;
  price: number;
  description: string | null;
}

export interface PaymentResponse {
  expiresAt?: string | null;
  returnUrl?: string;
  cancelUrl?: string;
  id: number;
  tripPackageId: number;
  transactionCode: string;
  amount: number;
  status: PaymentStatus;
  checkoutUrl: string | null;
  paidAt: string | null;
  createdAt: string;
  tripPackage: TripPackage;
}

export interface CreatePaymentResponse extends PaymentResponse {
  checkoutUrl: string;
  qrCode: string;
  accountNumber: string;
  accountName: string;
  bin: string;
}

// --- DISCOVERY / TRENDING PLACES ---
export interface DiscoverySource {
  url: string;
  title: string;
  publishedDate: string | null;
  isRecent: boolean;
}

export interface DiscoveryPlaceItem {
  id: number;
  googlePlaceId: string;
  placeType: 'REGION' | 'SPECIFIC';
  badge: string;
  reason: string;
  category: string;
  sources: DiscoverySource[];
  displayOrder: number;
  updatedAt: string;
  name: string;
  formattedAddress: string;
  primaryPhoto: { url: string } | null;
  latitude: number | null;
  longitude: number | null;
  wegoRating: number | null;
  wegoReviewCount: number;
}

export interface DiscoveryResponse {
  data: DiscoveryPlaceItem[];
  updatedAt: string | null;
  isStale: boolean;
  expiresAt: string | null;
}

// --- TRIP EXPENSES (Chi tiêu thực tế) ---
export type ExpenseCategory = 'FOOD' | 'TRANSPORT' | 'LODGING' | 'ACTIVITY' | 'SHOPPING' | 'OTHER';

export interface TripExpenseItem {
  id: number;
  tripId: number;
  payerId?: number | null;
  payerName?: string | null;
  title: string;
  amount: number;
  category: ExpenseCategory;
  date?: string | null;
  dayNumber?: number | null;
  note?: string | null;
  createdAt: string;
  updatedAt: string;
  payer?: {
    id: number;
    fullName: string;
    avatarUrl?: string | null;
  } | null;
}

export interface TripExpensesResponse {
  expenses: TripExpenseItem[];
  totalSpent: number;
  categoryBreakdown: Record<string, number>;
}

export interface CreateExpensePayload {
  title: string;
  amount: number;
  category: ExpenseCategory;
  date?: string;
  dayNumber?: number;
  note?: string;
  payerName?: string;
}

export interface UpdateExpensePayload {
  title?: string;
  amount?: number;
  category?: ExpenseCategory;
  date?: string;
  dayNumber?: number;
  note?: string;
  payerName?: string;
}

// --- TRIP SUGGESTIONS / DISCUSSION ---
export type TripSuggestionStatus = 'PENDING' | 'APPLIED' | 'DISMISSED';

export interface TripSuggestionItem {
  id: number;
  tripId: number;
  userId: number;
  tripPlaceId?: number | null;
  placeCacheId?: number | null;
  content: string;
  status: TripSuggestionStatus;
  createdAt: string;
  user: {
    id: number;
    fullName: string;
    avatarUrl?: string | null;
  };
  placeCache?: {
    id: number;
    name: string;
    formattedAddress?: string | null;
  } | null;
}

export interface CreateTripSuggestionPayload {
  content: string;
  tripPlaceId?: number;
  placeCacheId?: number;
}

export interface TripPreviewResponse {
  tripId: number;
  title: string;
  description: string | null;
  startDate: string | null;
  endDate: string | null;
  numberOfDays: number | null;
  numberOfPeople: number | null;
  owner: {
    id: number;
    fullName: string;
    avatarUrl: string | null;
  };
  memberCount: number;
  status: string;
  expiredAt: string | null;
}

export interface AcceptInviteResponse {
  message: string;
  tripId: number;
}

// --- NOTIFICATIONS ---
export type NotificationType =
  'SYSTEM' | 'LIKE' | 'COMMENT' | 'INVITE' | 'BADGE' | 'PROMOTION' | 'TRIP_UPDATE';

export type ReferenceType = 'TRIP' | 'POST' | 'PLACE' | 'BADGE';

export interface NotificationSenderItem {
  id: number;
  fullName: string;
  avatarUrl: string | null;
}

export interface NotificationItemResponse {
  id: number;
  userId: number;
  senderId: number | null;
  type: NotificationType;
  referenceType: ReferenceType | null;
  referenceId: number | null;
  title: string;
  content: string;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
  sender: NotificationSenderItem | null;
}

export interface NotificationListResponse {
  data: NotificationItemResponse[];
  unreadCount: number;
  total: number;
}

// --- LOCAL EXPERIENCES ("ĂN GÌ, CHƠI ĐÂU?") ---
export interface ExperienceActivityItem {
  id: number;
  activityTitle: string;
  category:
    | 'food'
    | 'drink'
    | 'dessert'
    | 'cooking'
    | 'workshop'
    | 'photobooth'
    | 'outdoor'
    | 'craft'
    | 'art'
    | 'sport'
    | string;
  venueName: string;
  city: string;
  district?: string | null;
  priceRange?: string | null;
  duration?: string | null;
  badge?: string | null;
  reason: string;
  sources: Array<{
    url: string;
    title: string;
    publishedDate: string | null;
    isRecent: boolean;
  }>;
  googlePlaceId: string;
  placeCacheId?: number | null;
  name: string;
  formattedAddress: string;
  primaryPhoto?: { url: string } | null;
  latitude?: number | null;
  longitude?: number | null;
  wegoRating?: number | null;
  wegoReviewCount?: number;
  displayOrder: number;
  updatedAt: string;
}

export interface ExperiencesResponse {
  data: ExperienceActivityItem[];
  updatedAt: string | null;
  isStale: boolean;
  expiresAt: string | null;
}
