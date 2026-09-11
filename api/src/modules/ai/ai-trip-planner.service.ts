import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { GroqService, ChatMessage } from './groq.service';
import { CREDIT_COSTS, CreditAction } from './constants/credit-costs';
import { BuildTripDraftDto } from './dto/build-trip-draft.dto';

// ─── Prompt A — Extract context từ chat history ──────────────────────────────

function buildExtractContextPrompt(messages: { sender: string; content: string }[]): ChatMessage[] {
  const chatHistory = messages
    .map((m) => `${m.sender === 'USER' ? 'Người dùng' : 'AI'}: ${m.content}`)
    .join('\n');

  return [
    {
      role: 'system',
      content: `Bạn là trợ lý phân tích hội thoại du lịch. Nhiệm vụ: đọc lịch sử chat và trích xuất thông tin du lịch.

LUÔN trả về JSON với đúng cấu trúc sau, KHÔNG thêm text nào khác:
{
  "destination": string | null,
  "budget": number | null,
  "interests": string[] | null,
  "numberOfDays": number | null,
  "numberOfPeople": number | null,
  "travelCompanion": string | null,
  "suggestedPlaceNames": string[]
}

QUY TẮC:
- Chỉ trích xuất thông tin người dùng ĐÃ NÓI RÕ, KHÔNG suy đoán.
- Nếu thông tin không được đề cập → trả null.
- "suggestedPlaceNames" chỉ bao gồm tên địa điểm CỤ THỂ (quán ăn, khách sạn, điểm tham quan).
- Nếu người dùng nói "budget tầm 5 triệu" → budget = 5000000.
- travelCompanion: "SOLO"|"COUPLE"|"FRIENDS"|"FAMILY_WITH_KIDS"|"FAMILY_NO_KIDS"|"FAMILY_WITH_ELDERLY"`,
    },
    {
      role: 'user',
      content: `Đây là lịch sử chat giữa người dùng và AI trợ lý du lịch:\n\n${chatHistory}\n\nHãy trích xuất thông tin du lịch từ cuộc hội thoại trên.`,
    },
  ];
}

// ─── Service ────────────────────────────────────────────────────────────────

@Injectable()
export class AiTripPlannerService {
  private readonly logger = new Logger(AiTripPlannerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly groqService: GroqService,
  ) {}

  // ─── Credit ─────────────────────────────────────────────────────────────────

  /**
   * Atomic credit deduction — chống race condition (TOCTOU).
   * Dùng `updateMany` với điều kiện `gte` để đảm bảo chỉ 1 request thắng.
   */
  async holdCredit(userId: number, action: CreditAction): Promise<boolean> {
    const cost = CREDIT_COSTS[action];
    if (cost === 0) return true;

    const result = await this.prisma.user.updateMany({
      where: { id: userId, remainingTrips: { gte: cost } },
      data: { remainingTrips: { decrement: cost } },
    });

    return result.count > 0;
  }

  // ─── build-trip-draft ────────────────────────────────────────────────────────

  /**
   * Chat → Form bridge (Prompt A).
   * 1. Nếu `Conversation.extractedDestination` đã cache → dùng luôn, skip Groq.
   * 2. Nếu chưa → gọi Groq nhẹ extract context → lưu vào extracted*.
   * 3. Merge `selectedPlaceIds` từ DTO + `suggestedPlaces` từ message.
   * 4. Trả TripDraftResponse cho FE pre-fill form.
   */
  async buildTripDraft(conversationId: number, dto: BuildTripDraftDto) {
    const conversation = await this.prisma.conversation.findUniqueOrThrow({
      where: { id: conversationId },
      include: {
        messages: { orderBy: { createdAt: 'asc' } },
      },
    });

    // 1. Lấy targetMessage để collect suggestedPlaces
    const targetMessage = dto.messageId
      ? conversation.messages.find((m) => m.id === dto.messageId)
      : null;

    // 2. Cache hit → skip Groq
    let extracted: {
      destination: string | null;
      budget: number | null;
      interests: string[] | null;
      numberOfDays: number | null;
      numberOfPeople: number | null;
      travelCompanion: string | null;
      suggestedPlaceNames: string[];
    };

    if (conversation.extractedDestination) {
      this.logger.debug(`[build-trip-draft] Cache hit for conversation #${conversationId}`);
      extracted = {
        destination: conversation.extractedDestination,
        budget: conversation.extractedBudget,
        interests: null,
        numberOfDays: null,
        numberOfPeople: null,
        travelCompanion: null,
        suggestedPlaceNames: [],
      };
    } else {
      // 3. Gọi Groq Prompt A
      this.logger.debug(`[build-trip-draft] Cache miss — calling Groq for conversation #${conversationId}`);
      const prompt = buildExtractContextPrompt(conversation.messages);
      const raw = await this.groqService.jsonCompletion(prompt, 0.2);

      extracted = {
        destination: (raw['destination'] as string | null) ?? null,
        budget: (raw['budget'] as number | null) ?? null,
        interests: (raw['interests'] as string[] | null) ?? null,
        numberOfDays: (raw['numberOfDays'] as number | null) ?? null,
        numberOfPeople: (raw['numberOfPeople'] as number | null) ?? null,
        travelCompanion: (raw['travelCompanion'] as string | null) ?? null,
        suggestedPlaceNames: (raw['suggestedPlaceNames'] as string[]) ?? [],
      };

      // Lưu cache vào Conversation
      await this.prisma.conversation.update({
        where: { id: conversationId },
        data: {
          extractedDestination: extracted.destination,
          extractedBudget: extracted.budget,
          extractedCategory: extracted.interests?.join(', ') ?? null,
        },
      });
    }

    // 4. Merge selectedPlaceIds từ DTO + suggestedPlaces từ message
    const dtoPlaceIds: string[] = dto.selectedPlaceIds ?? [];
    const messagePlaceIds: string[] = [];

    if (targetMessage?.suggestedPlaces) {
      const suggestedArr = targetMessage.suggestedPlaces as Array<{
        placeCacheId?: number;
        googlePlaceId?: string;
        name?: string;
      }>;
      for (const sp of suggestedArr) {
        if (sp.googlePlaceId) messagePlaceIds.push(sp.googlePlaceId);
      }
    }

    // Dedup
    const mergedPlaceIds = [...new Set([...dtoPlaceIds, ...messagePlaceIds])];

    return {
      destination: extracted.destination,
      budget: extracted.budget,
      interests: extracted.interests,
      numberOfDays: extracted.numberOfDays,
      numberOfPeople: extracted.numberOfPeople,
      travelCompanion: extracted.travelCompanion,
      suggestedPlaceNames: extracted.suggestedPlaceNames,
      selectedPlaceIds: mergedPlaceIds,
    };
  }
}
