import { apiFetch } from '@/lib/api-client';
import { env } from '@/lib/env';
import { getAuthToken } from '@/lib/storage';
import type {
  BuildTripDraftResponse,
  ConversationDetailResponse,
  ConversationMessageItem,
  ConversationSummaryItem,
} from '@/lib/types/api.types';

function normalizeMessage(m: any): ConversationMessageItem {
  return {
    ...m,
    role: m.role || (m.sender === 'USER' ? 'user' : 'assistant'),
  };
}

export const aiApi = {
  listConversations(): Promise<ConversationSummaryItem[]> {
    return apiFetch<ConversationSummaryItem[]>('/api/v1/ai/conversations');
  },

  createConversation(
    title?: string,
    tripId?: number,
    forceNew?: boolean,
  ): Promise<ConversationDetailResponse> {
    return apiFetch<ConversationDetailResponse>('/api/v1/ai/conversations', {
      method: 'POST',
      body: JSON.stringify({ title, tripId, forceNew }),
    });
  },

  async getConversation(id: number): Promise<ConversationDetailResponse> {
    const res = await apiFetch<any>(`/api/v1/ai/conversations/${id}`);
    return {
      ...res,
      messages: (res.messages || []).map(normalizeMessage),
    };
  },

  async sendMessage(
    conversationId: number,
    content: string,
    clientMessageId?: string,
  ): Promise<ConversationMessageItem> {
    const res = await apiFetch<any>(
      `/api/v1/ai/conversations/${conversationId}/messages`,
      {
        method: 'POST',
        body: JSON.stringify({ content, clientMessageId }),
      },
      { timeoutMs: 180_000 },
    );
    return normalizeMessage(res);
  },

  /**
   * SSE Streaming message sender:
   * Nhận trạng thái, text delta, card lịch trình/địa điểm, và tín hiệu done kèm messageId.
   * Trả về hàm hủy () => void.
   */
  sendMessageStream(
    conversationId: number,
    content: string,
    clientMessageId: string,
    callbacks: {
      onStatus?: (stage: string, message: string) => void;
      onTextDelta?: (delta: string) => void;
      onItineraryCard?: (proposal: any) => void;
      onDayPlanOptions?: (options: any[]) => void;
      onSuggestedPlaces?: (places: any[]) => void;
      onDone?: (messageId: number) => void;
      onError?: (error: Error) => void;
    },
  ): () => void {
    let xhr: XMLHttpRequest | null = new XMLHttpRequest();
    let aborted = false;

    (async () => {
      try {
        const token = await getAuthToken();
        if (aborted || !xhr) return;

        xhr.open(
          'POST',
          `${env.apiUrl}/api/v1/ai/conversations/${conversationId}/messages/stream`,
          true,
        );
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.setRequestHeader('Accept', 'text/event-stream');
        if (token) {
          xhr.setRequestHeader('Authorization', `Bearer ${token}`);
        }

        let seenIndex = 0;
        let eventBuffer = '';

        const parseSseChunk = (rawChunk: string) => {
          eventBuffer += rawChunk;
          const blocks = eventBuffer.split(/\r?\n\r?\n/);
          // Giữ lại phần dở dang ở cuối
          eventBuffer = blocks.pop() ?? '';

          for (const block of blocks) {
            const lines = block.split(/\r?\n/);
            let eventType = '';
            let dataStr = '';

            for (const line of lines) {
              if (line.startsWith('event:')) {
                eventType = line.replace(/^event:\s*/, '').trim();
              } else if (line.startsWith('data:')) {
                const dataPart = line.replace(/^data:\s*/, '');
                dataStr = dataStr ? `${dataStr}\n${dataPart}` : dataPart;
              }
            }

            if (!eventType || !dataStr) continue;

            try {
              const data = JSON.parse(dataStr);
              if (eventType === 'status') {
                callbacks.onStatus?.(data.stage, data.message);
              } else if (eventType === 'text_delta') {
                callbacks.onTextDelta?.(data.delta);
              } else if (eventType === 'itinerary_card') {
                callbacks.onItineraryCard?.(data.proposal);
              } else if (eventType === 'day_plan_options') {
                callbacks.onDayPlanOptions?.(data.options);
              } else if (eventType === 'suggested_places') {
                callbacks.onSuggestedPlaces?.(data.places);
              } else if (eventType === 'done') {
                callbacks.onDone?.(data.messageId);
              } else if (eventType === 'error') {
                callbacks.onError?.(new Error(data.message || 'Lỗi xử lý phản hồi AI'));
              }
            } catch {
              // Bỏ qua nếu data chunk chưa hoàn thiện JSON
            }
          }
        };

        xhr.onreadystatechange = () => {
          if (!xhr || aborted) return;
          if (xhr.readyState === 3 || xhr.readyState === 4) {
            const currentResponse = xhr.responseText || '';
            if (currentResponse.length > seenIndex) {
              const newChunk = currentResponse.slice(seenIndex);
              seenIndex = currentResponse.length;
              parseSseChunk(newChunk);
            }
          }

          if (xhr.readyState === 4) {
            if (xhr.status >= 400) {
              try {
                const errObj = JSON.parse(xhr.responseText || '{}');
                callbacks.onError?.(new Error(errObj.message || `Lỗi HTTP ${xhr.status}`));
              } catch {
                callbacks.onError?.(new Error(`Lỗi máy chủ HTTP ${xhr.status}`));
              }
            }
          }
        };

        xhr.onerror = () => {
          if (!aborted) {
            callbacks.onError?.(new Error('Mất kết nối mạng đến máy chủ'));
          }
        };

        xhr.send(JSON.stringify({ content, clientMessageId }));
      } catch (e: any) {
        if (!aborted) {
          callbacks.onError?.(e instanceof Error ? e : new Error(String(e)));
        }
      }
    })();

    return () => {
      aborted = true;
      if (xhr) {
        xhr.abort();
        xhr = null;
      }
    };
  },

  buildTripDraft(
    conversationId: number,
    dto?: { messageId?: number; selectedPlaceIds?: string[] },
  ): Promise<BuildTripDraftResponse> {
    return apiFetch<BuildTripDraftResponse>(
      `/api/v1/ai/conversations/${conversationId}/build-trip-draft`,
      {
        method: 'POST',
        body: JSON.stringify(dto || {}),
      },
      { timeoutMs: 180_000 },
    );
  },

  deleteConversation(id: number): Promise<void> {
    return apiFetch<void>(`/api/v1/ai/conversations/${id}`, {
      method: 'DELETE',
    });
  },

  async applyBatchSuggestions(
    tripId: number,
    dto: {
      conversationId?: number;
      suggestions: {
        title: string;
        placeCacheId?: number;
        googlePlaceId?: string;
        replaceTarget?: string;
        dayNumber?: number;
        meal?: string;
        time?: string;
        description?: string;
        price?: string;
        duration?: number;
      }[];
    },
  ): Promise<{
    success: boolean;
    appliedCount: number;
    editQuotaUsed: number;
    freeAIEditLimit: number;
    usedAIEditCount: number;
    trip: any;
    message?: ConversationMessageItem;
  }> {
    const res = await apiFetch<any>(`/api/v1/ai/trips/${tripId}/apply-batch-suggestions`, {
      method: 'POST',
      body: JSON.stringify(dto),
    });
    if (res.message) {
      res.message = normalizeMessage(res.message);
    }
    return res;
  },

  async applyDayPlan(
    tripId: number,
    dto: {
      requestId: string;
      messageId: number;
      optionId: string;
    },
  ): Promise<{
    success: boolean;
    trip: any;
    message?: ConversationMessageItem;
    usedAIEditCount: number;
    freeAIEditLimit: number;
  }> {
    const res = await apiFetch<any>(`/api/v1/ai/trips/${tripId}/apply-day-plan`, {
      method: 'POST',
      body: JSON.stringify(dto),
    });
    if (res.message) {
      res.message = normalizeMessage(res.message);
    }
    return res;
  },

  async applyItineraryProposal(
    tripId: number,
    dto: {
      requestId: string;
      messageId: number;
    },
  ): Promise<{
    success: boolean;
    trip: any;
    message?: ConversationMessageItem;
    usedAIEditCount: number;
    freeAIEditLimit: number;
  }> {
    const res = await apiFetch<any>(`/api/v1/ai/trips/${tripId}/apply-itinerary-proposal`, {
      method: 'POST',
      body: JSON.stringify(dto),
    });
    if (res.message) {
      res.message = normalizeMessage(res.message);
    }
    return res;
  },
};
