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
  stats: UserProfileStats;
}

export interface UpdateUserProfilePayload {
  fullName?: string;
  avatarUrl?: string | null;
  phoneNumber?: string | null;
  dateOfBirth?: string | null;
  gender?: Gender | null;
}

// --- COMMUNITY ---
export interface CommunityAuthor {
  id: number;
  fullName: string;
  avatarUrl: string | null;
}

export interface CommunityPostSummary {
  id: number;
  userId: number;
  tripId: number | null;
  title: string | null;
  content: string;
  coverImage: string | null;
  visibility: PostVisibility;
  status: PostStatus;
  likeCount: number;
  commentCount: number;
  createdAt: string;
  updatedAt: string;
  user: CommunityAuthor;
  isLiked: boolean;
}

export interface CommunityTripDay {
  dayNumber?: number;
  places?: unknown[];
  [key: string]: unknown;
}

export interface CommunityTrip {
  id: number;
  title: string;
  startDate: string | null;
  endDate: string | null;
  days: CommunityTripDay[];
}

export interface CommunityPostDetail extends CommunityPostSummary {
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
  placeCacheId: number;
  orderIndex: number;
  arrivalTime: string | null;
  departureTime: string | null;
  leaveTime?: string | null;
  durationMinutes: number | null;
  duration?: number | null;
  note: string | null;
  placeCache: PlaceCacheItem;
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

export interface ConversationMessageItem {
  id: number;
  conversationId: number;
  role: 'user' | 'assistant';
  content: string;
  branchType?: 'CLARIFY' | 'SUGGESTION' | 'EDIT' | null;
  itinerarySnapshot?: unknown | null;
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

// --- PLACES ---
export interface PlaceSearchResultItem {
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
  primaryPhoto?: { url: string } | null;
  photos: { photoUrl: string }[];
}

export interface PlaceDetailResponse extends PlaceCacheItem {
  isFavorited?: boolean;
}

export interface FavoritePlaceItem {
  id: number;
  userId: number;
  placeCacheId: number;
  createdAt: string;
  placeCache: PlaceCacheItem;
}

export interface FavoritePlacesResponse {
  data: FavoritePlaceItem[];
  total: number;
  page: number;
  limit: number;
}

// --- REVIEWS ---
export interface ReviewItem {
  id: number;
  googlePlaceId: string;
  userId: number;
  rating: number;
  content: string;
  visitDate: string | null;
  createdAt: string;
  updatedAt: string;
  user: {
    id: number;
    fullName: string;
    avatarUrl: string | null;
  };
  photos: { id: number; photoUrl: string }[];
}

export interface ReviewListResponse {
  data: ReviewItem[];
  total: number;
  page: number;
  limit: number;
}

export interface CreateReviewPayload {
  rating: number;
  content?: string;
  visitDate?: string;
  photos?: string[];
}

