import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { GroqService, ChatMessage } from './groq.service';
import { CREDIT_COSTS, CreditAction } from './constants/credit-costs';
import { BuildTripDraftDto } from './dto/build-trip-draft.dto';
import { GenerateTripDto } from './dto/generate-trip.dto';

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
  "transportations": string[] | null,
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

// ─── Prompt B — Generate Trip Itinerary ──────────────────────────────────────

function buildGenerateTripPrompt(dto: GenerateTripDto): ChatMessage[] {
  const companion: Record<string, string> = {
    SOLO: 'Đi một mình',
    COUPLE: 'Cặp đôi',
    FRIENDS: 'Nhóm bạn bè',
    FAMILY_WITH_KIDS: 'Gia đình có trẻ nhỏ',
    FAMILY_WITH_ELDERLY: 'Gia đình có người lớn tuổi',
  };
  const transport: Record<string, string> = {
    PLANE: 'Máy bay', CAR: 'Ô tô', TRAIN: 'Tàu hỏa',
    MOTORBIKE: 'Xe máy', BUS: 'Xe buýt', WALK: 'Đi bộ',
  };

  const companionText = dto.travelCompanion ? companion[dto.travelCompanion] ?? dto.travelCompanion : 'Không xác định';
  const transportText = dto.transportations?.map(t => transport[t] ?? t).join(', ') ?? 'Không xác định';
  const budgetText = dto.budget ? `${(dto.budget / 1000000).toFixed(1)} triệu VNĐ` : 'Không giới hạn';
  const interestsText = dto.interests?.join(', ') ?? 'Đa dạng';
  const startDateText = dto.startDate ?? 'Chưa xác định';

  return [
    {
      role: 'system',
      content: `Bạn là WeGo AI — hệ thống lên lịch trình du lịch chuyên nghiệp tại Việt Nam.

THÔNG TIN CHUYẾN ĐI:
- Điểm đến: ${dto.destination ?? 'Chưa xác định'}
- Số ngày: ${dto.numberOfDays ?? 3}
- Số người: ${dto.numberOfPeople ?? 2}
- Ngân sách: ${budgetText}
- Đi cùng: ${companionText}
- Phương tiện: ${transportText}
- Sở thích: ${interestsText}
- Ngày bắt đầu: ${startDateText}

LUÔN trả về JSON với ĐÚNG cấu trúc sau, KHÔNG thêm text nào khác:
{
  "days": [
    {
      "dayNumber": 1,
      "title": "Ngày 1: [Chủ đề ngày]",
      "places": [
        {
          "orderIndex": 0,
          "aiPlaceName": "Tên địa điểm cụ thể",
          "aiDescription": "Mô tả ngắn 1-2 câu",
          "arrivalTime": "08:00",
          "duration": 90,
          "estimatedCost": 150000,
          "transportation": "Phương tiện di chuyển đến đây"
        }
      ]
    }
  ]
}

QUY TẮC BẮT BUỘC:
1. Mỗi ngày có 4-6 địa điểm, xen kẽ hợp lý giữa ĂN UỐNG và THAM QUAN.
2. Thời gian thực tế:
   - Sáng: 07:00-11:30 | Trưa: 11:30-13:30 | Chiều: 13:30-17:30 | Tối: 18:00-21:00
   - Mỗi bữa ăn: 60-90 phút. Mỗi điểm tham quan: 60-120 phút.
3. Phân bổ ngân sách: Ăn uống ~40%, Tham quan ~30%, Di chuyển ~20%, Dự phòng ~10%.
4. estimatedCost tính bằng VND cho MỖI NGƯỜI.
5. Ngày đầu: nếu đi máy bay → bắt đầu từ 10:00-11:00 (sau khi bay + di chuyển từ sân bay).
6. Ngày cuối: kết thúc sớm hơn (trước 16:00) để kịp ra sân bay/ga.

QUY TẮC THEO ĐỐI TƯỢNG:
- FAMILY_WITH_KIDS: Tránh bar/pub/nightlife. Ưu tiên công viên, bảo tàng, khu vui chơi. Thêm thời gian nghỉ ngơi.
- FAMILY_WITH_ELDERLY: Tránh leo núi/hoạt động nặng. Di chuyển ngắn. Nghỉ trưa dài hơn. Ưu tiên di chuyển bằng ô tô/taxi.
- COUPLE: Ưu tiên quán cafe lãng mạn, nhà hàng view đẹp, hoạt động trải nghiệm đôi.
- FRIENDS: Có thể thêm nightlife, quán nhậu, hoạt động nhóm.
- SOLO: Linh hoạt, có thể thêm homestay, giao lưu, khám phá bản địa.

QUY TẮC PHƯƠNG TIỆN:
- Ưu tiên sử dụng các phương tiện người dùng đã chọn.
- Nếu có MOTORBIKE → gợi ý thuê xe máy và di chuyển bằng xe máy trong ngày.
- Nếu chỉ có PLANE → di chuyển nội thành bằng Grab/taxi.
- Ghi rõ phương tiện di chuyển giữa các điểm trong trường "transportation".

ĐỊA ĐIỂM:
- Gợi ý địa điểm CÓ THẬT, NỔI TIẾNG tại ${dto.destination ?? 'điểm đến'}.
- aiPlaceName phải là TÊN CỤ THỂ (ví dụ: "Phở Thìn Lò Đúc", "Bà Nà Hills", "Chợ Hàn"), KHÔNG ĐƯỢC ghi chung chung ("Quán ăn", "Cafe").
- aiDescription ngắn gọn 1-2 câu: đặc trưng + tip thực tế.`,
    },
    {
      role: 'user',
      content: `Hãy tạo lịch trình ${dto.numberOfDays ?? 3} ngày tại ${dto.destination ?? 'Việt Nam'} cho ${dto.numberOfPeople ?? 2} người, ngân sách ${budgetText}, đi cùng ${companionText}, phương tiện chính: ${transportText}. Sở thích: ${interestsText}.`,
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

  // ─── generateTripItinerary (Prompt B pipeline) ──────────────────────────────

  /**
   * Pipeline sinh lịch trình AI:
   * 1. Gọi Groq Prompt B → nhận JSON lịch trình
   * 2. Parse → Insert TripDay + TripPlace
   * 3. Chuyển Trip → DRAFT
   * Nếu lỗi → GENERATION_FAILED + refund credit
   */
  async generateTripItinerary(tripId: number, dto: GenerateTripDto): Promise<void> {
    try {
      this.logger.log(`[generate] Trip #${tripId} — calling Groq Prompt B...`);

      // 1. Gọi Groq
      const prompt = buildGenerateTripPrompt(dto);
      const raw = await this.groqService.jsonCompletion(prompt, 0.5);

      const days = raw['days'] as Array<{
        dayNumber: number;
        title: string;
        places: Array<{
          orderIndex: number;
          aiPlaceName: string;
          aiDescription: string;
          arrivalTime?: string;
          duration?: number;
          estimatedCost?: number;
          transportation?: string;
        }>;
      }>;

      if (!days || !Array.isArray(days) || days.length === 0) {
        throw new Error('Groq trả về JSON không hợp lệ (thiếu days)');
      }

      this.logger.log(`[generate] Trip #${tripId} — received ${days.length} days from AI`);

      // 2. Insert TripDay + TripPlace trong transaction
      await this.prisma.$transaction(async (tx) => {
        for (const day of days) {
          const tripDay = await tx.tripDay.create({
            data: {
              tripId,
              dayNumber: day.dayNumber,
              title: day.title,
            },
          });

          if (day.places && Array.isArray(day.places)) {
            for (const place of day.places) {
              await tx.tripPlace.create({
                data: {
                  tripDayId: tripDay.id,
                  tripId,
                  orderIndex: place.orderIndex ?? 0,
                  aiPlaceName: place.aiPlaceName,
                  aiDescription: place.aiDescription,
                  arrivalTime: place.arrivalTime ? new Date(`2027-01-01T${place.arrivalTime}:00`) : null,
                  duration: place.duration ?? null,
                  estimatedCost: place.estimatedCost ?? null,
                  transportation: place.transportation ?? null,
                  isVerified: false,
                },
              });
            }
          }
        }

        // 3. Chuyển trip → DRAFT
        await tx.trip.update({
          where: { id: tripId },
          data: { status: 'DRAFT' },
        });
      });

      this.logger.log(`[generate] Trip #${tripId} → DRAFT (${days.length} days, AI pipeline)`);

      // Log AI recommendation
      await this.prisma.aIRecommendationLog.create({
        data: {
          userId: (await this.prisma.trip.findUnique({ where: { id: tripId } }))!.userId,
          tripId,
          action: 'GENERATE_TRIP',
          prompt: JSON.stringify(dto),
          response: JSON.stringify(raw),
          success: true,
        },
      });
    } catch (err: any) {
      this.logger.error(`[generate] Trip #${tripId} → GENERATION_FAILED: ${err.message}`);

      await this.prisma.trip.update({
        where: { id: tripId },
        data: { status: 'GENERATION_FAILED' },
      });

      // Refund credit
      const trip = await this.prisma.trip.findUnique({ where: { id: tripId } });
      if (trip) {
        await this.prisma.user.update({
          where: { id: trip.userId },
          data: { remainingTrips: { increment: 1 } },
        });
        this.logger.log(`[generate] Refunded 1 credit to user #${trip.userId}`);
      }

      // Log failure
      await this.prisma.aIRecommendationLog.create({
        data: {
          userId: trip?.userId ?? 0,
          tripId,
          action: 'GENERATE_TRIP',
          prompt: JSON.stringify(dto),
          success: false,
          errorMessage: err.message,
        },
      });
    }
  }
}
