import { apiFetch } from '@/lib/api-client';
import type {
  GenerateTripPayload,
  GenerateTripResponse,
  GenerateTripStatusResponse,
  TripDetailResponse,
  TripListResponse,
  TripMemberItem,
  TripExpensesResponse,
  TripExpenseItem,
  CreateExpensePayload,
  UpdateExpensePayload,
  TripSuggestionItem,
  CreateTripSuggestionPayload,
  TripPreviewResponse,
  AcceptInviteResponse,
} from '@/lib/types/api.types';

export interface GetMyTripsQuery {
  status?: string;
  role?: 'ALL' | 'OWNER' | 'MEMBER';
  page?: number;
  limit?: number;
}

export interface UpdateTripPayload {
  title?: string;
  description?: string;
  startDate?: string;
  endDate?: string;
  numberOfPeople?: number;
  estimatedBudget?: number;
  visibility?: 'PUBLIC' | 'PRIVATE';
  status?: string;
}

export interface AddTripPlacePayload {
  placeCacheId?: number;
  googlePlaceId?: string;
  name?: string;
  formattedAddress?: string;
  arrivalTime?: string;
  departureTime?: string;
  durationMinutes?: number;
  note?: string;
}

export interface UpdateTripPlacePayload {
  arrivalTime?: string;
  departureTime?: string;
  durationMinutes?: number;
  note?: string;
}

export interface ReorderItemPayload {
  placeId: number;
  orderIndex: number;
  dayId?: number;
}

export interface TripInviteResponse {
  id: number;
  tripId: number;
  token: string;
  inviteUrl: string;
  qrCode?: string;
  qrCodeDataUrl?: string;
  expiresAt?: string;
  expiredAt?: string;
}

export const tripsApi = {
  getMyTrips(query?: GetMyTripsQuery): Promise<TripListResponse> {
    const params = new URLSearchParams();
    if (query?.status) params.append('status', query.status);
    if (query?.role) params.append('role', query.role);
    if (query?.page) params.append('page', String(query.page));
    if (query?.limit) params.append('limit', String(query.limit));
    const qs = params.toString() ? `?${params.toString()}` : '';
    return apiFetch<TripListResponse>(`/api/v1/trips${qs}`);
  },

  getTripDetail(tripId: number): Promise<TripDetailResponse> {
    return apiFetch<TripDetailResponse>(`/api/v1/ai/trips/${tripId}`);
  },

  updateTrip(tripId: number, payload: UpdateTripPayload): Promise<TripDetailResponse> {
    return apiFetch<TripDetailResponse>(`/api/v1/trips/${tripId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteTrip(tripId: number): Promise<{ success: boolean; message: string }> {
    return apiFetch<{ success: boolean; message: string }>(`/api/v1/trips/${tripId}`, {
      method: 'DELETE',
    });
  },

  generateTrip(payload: GenerateTripPayload): Promise<GenerateTripResponse> {
    return apiFetch<GenerateTripResponse>(
      '/api/v1/ai/trips/generate-trip',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      { timeoutMs: 30_000 },
    );
  },

  getGenerateTripStatus(tripId: number): Promise<GenerateTripStatusResponse> {
    return apiFetch<GenerateTripStatusResponse>(
      `/api/v1/ai/trips/generate-trip/${tripId}/status`,
      undefined,
      { timeoutMs: 15_000 },
    );
  },

  confirmPlan(tripId: number): Promise<TripDetailResponse> {
    return apiFetch<TripDetailResponse>(`/api/v1/ai/trips/${tripId}/confirm-plan`, {
      method: 'PATCH',
    });
  },

  completeTrip(tripId: number): Promise<TripDetailResponse> {
    return apiFetch<TripDetailResponse>(`/api/v1/trips/${tripId}/complete`, {
      method: 'PATCH',
    });
  },

  addDay(tripId: number, title?: string): Promise<TripDetailResponse> {
    return apiFetch<TripDetailResponse>(`/api/v1/trips/${tripId}/days`, {
      method: 'POST',
      body: JSON.stringify({ title }),
    });
  },

  deleteDay(tripId: number, dayId: number): Promise<TripDetailResponse> {
    return apiFetch<TripDetailResponse>(`/api/v1/trips/${tripId}/days/${dayId}`, {
      method: 'DELETE',
    });
  },

  addPlace(
    tripId: number,
    dayId: number,
    payload: AddTripPlacePayload,
  ): Promise<TripDetailResponse> {
    return apiFetch<TripDetailResponse>(`/api/v1/ai/trips/${tripId}/days/${dayId}/places`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updatePlace(
    tripId: number,
    placeId: number,
    payload: UpdateTripPlacePayload,
  ): Promise<TripDetailResponse> {
    return apiFetch<TripDetailResponse>(`/api/v1/ai/trips/${tripId}/places/${placeId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deletePlace(tripId: number, placeId: number): Promise<TripDetailResponse> {
    return apiFetch<TripDetailResponse>(`/api/v1/ai/trips/${tripId}/places/${placeId}`, {
      method: 'DELETE',
    });
  },

  reorderPlaces(tripId: number, items: ReorderItemPayload[]): Promise<TripDetailResponse> {
    return apiFetch<TripDetailResponse>(`/api/v1/ai/trips/${tripId}/places/reorder`, {
      method: 'PATCH',
      body: JSON.stringify({ items }),
    });
  },

  undoEdit(tripId: number, messageId: number): Promise<TripDetailResponse> {
    return apiFetch<TripDetailResponse>(
      `/api/v1/ai/trips/${tripId}/messages/${messageId}/undo-edit`,
      {
        method: 'POST',
      },
    );
  },

  convertCreditToEdits(
    tripId: number,
  ): Promise<{ message: string; remainingCredits: number; remainingEdits: number }> {
    return apiFetch<{ message: string; remainingCredits: number; remainingEdits: number }>(
      `/api/v1/ai/trips/${tripId}/convert-credit-to-edits`,
      { method: 'POST' },
    );
  },

  async createInvite(tripId: number, expiresInDays: number = 7): Promise<TripInviteResponse> {
    const validDays =
      typeof expiresInDays === 'number' && expiresInDays > 0 && expiresInDays <= 30
        ? expiresInDays
        : 7;
    const res = await apiFetch<any>(`/api/v1/trips/${tripId}/invites`, {
      method: 'POST',
      body: JSON.stringify({ expiresInDays: validDays }),
    });
    return {
      ...res,
      qrCode: res.qrCodeDataUrl || res.qrCode,
      expiresAt: res.expiredAt || res.expiresAt,
    };
  },

  previewInvite(token: string): Promise<TripPreviewResponse> {
    return apiFetch<TripPreviewResponse>(
      `/api/v1/trips/invites/${encodeURIComponent(token)}`,
      {},
      {
        skipAuth: true,
      },
    );
  },

  acceptInvite(token: string): Promise<AcceptInviteResponse> {
    return apiFetch<AcceptInviteResponse>(`/api/v1/trips/invites/${token}/accept`, {
      method: 'POST',
    });
  },

  getMembers(tripId: number): Promise<TripMemberItem[]> {
    return apiFetch<TripMemberItem[]>(`/api/v1/trips/${tripId}/members`);
  },

  removeMember(tripId: number, memberId: number): Promise<void> {
    return apiFetch<void>(`/api/v1/trips/${tripId}/members/${memberId}`, {
      method: 'DELETE',
    });
  },

  leaveTrip(tripId: number): Promise<void> {
    return apiFetch<void>(`/api/v1/trips/${tripId}/leave`, {
      method: 'POST',
    });
  },

  getExpenses(tripId: number): Promise<TripExpensesResponse> {
    return apiFetch<TripExpensesResponse>(`/api/v1/trips/${tripId}/expenses`);
  },

  createExpense(tripId: number, payload: CreateExpensePayload): Promise<TripExpenseItem> {
    return apiFetch<TripExpenseItem>(`/api/v1/trips/${tripId}/expenses`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateExpense(
    tripId: number,
    expenseId: number,
    payload: UpdateExpensePayload,
  ): Promise<TripExpenseItem> {
    return apiFetch<TripExpenseItem>(`/api/v1/trips/${tripId}/expenses/${expenseId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteExpense(tripId: number, expenseId: number): Promise<{ success: boolean; message: string }> {
    return apiFetch<{ success: boolean; message: string }>(
      `/api/v1/trips/${tripId}/expenses/${expenseId}`,
      {
        method: 'DELETE',
      },
    );
  },

  getSuggestions(tripId: number, status?: string): Promise<TripSuggestionItem[]> {
    const qs = status ? `?status=${status}` : '';
    return apiFetch<TripSuggestionItem[]>(`/api/v1/ai/trips/${tripId}/suggestions${qs}`);
  },

  createSuggestion(
    tripId: number,
    payload: CreateTripSuggestionPayload,
  ): Promise<TripSuggestionItem> {
    return apiFetch<TripSuggestionItem>(`/api/v1/ai/trips/${tripId}/suggestions`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteSuggestion(tripId: number, suggestionId: number): Promise<void> {
    return apiFetch<void>(`/api/v1/ai/trips/${tripId}/suggestions/${suggestionId}`, {
      method: 'DELETE',
    });
  },

  updateSuggestionStatus(
    tripId: number,
    suggestionId: number,
    status: 'APPLIED' | 'DISMISSED',
  ): Promise<TripSuggestionItem> {
    return apiFetch<TripSuggestionItem>(
      `/api/v1/ai/trips/${tripId}/suggestions/${suggestionId}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      },
    );
  },
};
