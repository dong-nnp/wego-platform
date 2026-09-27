import { apiFetch } from '@/lib/api-client';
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

  createConversation(title?: string, tripId?: number, forceNew?: boolean): Promise<ConversationDetailResponse> {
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
  ): Promise<ConversationMessageItem> {
    const res = await apiFetch<any>(`/api/v1/ai/conversations/${conversationId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    });
    return normalizeMessage(res);
  },

  buildTripDraft(
    conversationId: number,
    dto?: { messageId?: number; selectedPlaceIds?: string[] }
  ): Promise<BuildTripDraftResponse> {
    return apiFetch<BuildTripDraftResponse>(
      `/api/v1/ai/conversations/${conversationId}/build-trip-draft`,
      {
        method: 'POST',
        body: JSON.stringify(dto || {}),
      }
    );
  },

  deleteConversation(id: number): Promise<void> {
    return apiFetch<void>(`/api/v1/ai/conversations/${id}`, {
      method: 'DELETE',
    });
  },
};
