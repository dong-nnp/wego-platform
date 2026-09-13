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
  "arrivalTime": string | null,
  "returnDepartureTime": string | null,
  "suggestedPlaceNames": string[]
}

QUY TẮC:
- Chỉ trích xuất thông tin người dùng ĐÃ NÓI RÕ, KHÔNG suy đoán.
- Nếu thông tin không được đề cập → trả null.
- "suggestedPlaceNames" chỉ bao gồm tên địa điểm CỤ THỂ (quán ăn, khách sạn, điểm tham quan).
- Nếu người dùng nói "budget tầm 5 triệu" → budget = 5000000.
- travelCompanion: "SOLO"|"COUPLE"|"FRIENDS"|"FAMILY_WITH_KIDS"|"FAMILY_WITH_ELDERLY"
- transportations: mảng các phương tiện, chỉ dùng: "PLANE"|"CAR"|"TRAIN"|"MOTORBIKE"|"BUS"|"WALK"
- arrivalTime: giờ đến nơi ngày đầu, định dạng "HH:mm" (ví dụ: "10:30"). Trích xuất từ câu như "bay đến lúc 10h30", "tàu đến 14:00", "đến nơi khoảng 9h".
- returnDepartureTime: giờ chuyến bay/tàu/xe về ngày cuối, định dạng "HH:mm". Trích xuất từ câu như "bay về lúc 18h", "tàu về 15:00", "chuyến bay về 20h".`,
    },
    {
      role: 'user',
      content: `Đây là lịch sử chat giữa người dùng và AI trợ lý du lịch:\n\n${chatHistory}\n\nHãy trích xuất thông tin du lịch từ cuộc hội thoại trên.`,
    },
  ];
}

// ─── Prompt B — Generate Trip Itinerary ──────────────────────────────────────

function buildGenerateTripPrompt(
  dto: GenerateTripDto,
  selectedPlaces?: Array<{ name: string; formattedAddress?: string | null; types?: string | null }>,
): ChatMessage[] {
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

  // ── Dynamic first-day / last-day scheduling rules ──
  const hasPlane = dto.transportations?.includes('PLANE') ?? false;

  let firstDayRule: string;
  if (dto.arrivalTime) {
    // User provides exact arrival time → start ~1h after (transfer from airport/station)
    firstDayRule = `Ngày đầu tiên: Người dùng đến nơi lúc ${dto.arrivalTime}. Tính thêm ~60 phút di chuyển từ sân bay/ga/bến xe, hoạt động đầu tiên bắt đầu sau khoảng thời gian này. NGOẠI LỆ giờ ăn: Nếu giờ đến nơi đã qua khung giờ bữa ăn nào (ví dụ đến nơi sau 08:30 bỏ bữa sáng, sau 13:00 bỏ bữa trưa), TUYỆT ĐỐI KHÔNG xếp bữa ăn đó mà chuyển thẳng sang hoạt động kế tiếp phù hợp thực tế.`;
  } else if (hasPlane) {
    firstDayRule = `Ngày đầu tiên: Đi máy bay nhưng CHƯA BIẾT giờ đến → mặc định bắt đầu từ 10:00-11:00 (sau khi bay + di chuyển từ sân bay). Bỏ bữa sáng, bắt đầu từ tham quan sáng hoặc bữa trưa.`;
  } else {
    firstDayRule = `Ngày đầu tiên: Không đi máy bay → bắt đầu từ 07:00-08:00 với bữa sáng như bình thường.`;
  }

  let lastDayRule: string;
  if (dto.returnDepartureTime) {
    // User provides return flight/train departure time → activities must end 2-2.5h prior (check-in + transfer)
    lastDayRule = `Ngày cuối cùng: Chuyến bay/tàu/xe về khởi hành lúc ${dto.returnDepartureTime}. Cần có mặt làm thủ tục và tính thời gian di chuyển, do đó TOÀN BỘ hoạt động của ngày cuối PHẢI KẾT THÚC trước ${dto.returnDepartureTime} ít nhất 2 đến 2.5 tiếng. Bỏ qua các hoạt động và bữa ăn sau mốc này (ví dụ: nếu bay về lúc 14:00 → kết thúc trước 11:30-12:00, không xếp hoạt động chiều/tối).`;
  } else if (hasPlane) {
    lastDayRule = `Ngày cuối cùng: Đi máy bay nhưng CHƯA BIẾT giờ bay về → mặc định kết thúc trước 15:00-16:00 để kịp ra sân bay. Bỏ hoạt động tối.`;
  } else {
    lastDayRule = `Ngày cuối cùng: Không đi máy bay → kết thúc trước 16:00-17:00 để còn di chuyển về.`;
  }

  let selectedPlacesSection = '';
  if (selectedPlaces && selectedPlaces.length > 0) {
    const list = selectedPlaces
      .map((p, idx) => {
        const details = [p.types, p.formattedAddress].filter(Boolean).join(', ');
        return `${idx + 1}. ${p.name}${details ? ` (${details})` : ''}`;
      })
      .join('\n');
    selectedPlacesSection = `
ĐỊA ĐIỂM NGƯỜI DÙNG MUỐN GHÉ (BẮT BUỘC đưa vào lịch trình):
${list}

QUY TẮC ĐẶC BIỆT CHO ĐỊA ĐIỂM ĐÃ CHỌN:
- TẤT CẢ các địa điểm trên PHẢI xuất hiện trong lịch trình, được phân bổ vào ngày và khung giờ phù hợp nhất (ví dụ: bảo tàng/di tích vào ban ngày, quán ăn vào khung giờ ăn uống).
- Trong trường "aiPlaceName", BẮT BUỘC giữ nguyên tên chính xác như đã liệt kê ở trên để hệ thống có thể nhận diện và liên kết dữ liệu.
`;
  }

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
- Giờ đến nơi ngày đầu: ${dto.arrivalTime ?? 'Chưa xác định'}
- Giờ bay/tàu về ngày cuối: ${dto.returnDepartureTime ?? 'Chưa xác định'}
${selectedPlacesSection}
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
2. KHUNG GIỜ BẮT BUỘC (QUAN TRỌNG NHẤT):
   - Bữa sáng: 07:00 – 08:30 (ăn sáng PHẢI bắt đầu trong khoảng này)
   - Tham quan sáng: 09:00 – 11:30
   - Bữa trưa: 11:30 – 13:00 (ăn trưa PHẢI bắt đầu trong khoảng này)
   - Tham quan chiều: 13:30 – 17:30
   - Bữa tối: 18:00 – 19:30 (ăn tối PHẢI bắt đầu trong khoảng này)
   - Hoạt động tối (tùy chọn): 20:00 – 22:00
   - TUYỆT ĐỐI KHÔNG sắp bữa ăn ngoài khung giờ trên (ví dụ: ăn lúc 15:00 hoặc 03:00 là SAI). Ngoại lệ: Xem quy tắc 6 & 7 để bỏ các bữa ăn không khả thi trong ngày đầu và ngày cuối.
3. THỜI LƯỢNG:
   - Mỗi bữa ăn: 60-90 phút. Mỗi điểm tham quan: 60-120 phút.
   - arrivalTime của địa điểm sau = arrivalTime trước + duration trước + thời gian di chuyển (15-30 phút).
   - Các arrivalTime trong một ngày PHẢI tăng dần theo thứ tự orderIndex.
4. Phân bổ ngân sách: Ăn uống ~40%, Tham quan ~30%, Di chuyển ~20%, Dự phòng ~10%.
5. estimatedCost tính bằng VND cho MỖI NGƯỜI.
6. ${firstDayRule}
7. ${lastDayRule}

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
      arrivalTime: string | null;
      returnDepartureTime: string | null;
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
        arrivalTime: null,
        returnDepartureTime: null,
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
        arrivalTime: (raw['arrivalTime'] as string | null) ?? null,
        returnDepartureTime: (raw['returnDepartureTime'] as string | null) ?? null,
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
      arrivalTime: extracted.arrivalTime,
      returnDepartureTime: extracted.returnDepartureTime,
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

      // 0. Resolve selectedPlaceIds từ PlaceCache nếu có
      let selectedPlaces: Array<{
        id: number;
        googlePlaceId: string;
        name: string;
        formattedAddress?: string | null;
        types?: string | null;
      }> = [];

      if (dto.selectedPlaceIds && dto.selectedPlaceIds.length > 0) {
        selectedPlaces = await this.prisma.placeCache.findMany({
          where: {
            googlePlaceId: { in: dto.selectedPlaceIds },
          },
          select: {
            id: true,
            googlePlaceId: true,
            name: true,
            formattedAddress: true,
            types: true,
          },
        });
        this.logger.log(
          `[generate] Trip #${tripId} — resolved ${selectedPlaces.length}/${dto.selectedPlaceIds.length} selected places from PlaceCache`,
        );
      }

      // 1. Gọi Groq
      const prompt = buildGenerateTripPrompt(dto, selectedPlaces);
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
              // Match với selectedPlaces nếu có
              const matchedPlace = selectedPlaces.find((sp) => {
                const spName = sp.name.trim().toLowerCase();
                const aiName = place.aiPlaceName?.trim().toLowerCase() ?? '';
                return spName === aiName || aiName.includes(spName) || spName.includes(aiName);
              });

              await tx.tripPlace.create({
                data: {
                  tripDayId: tripDay.id,
                  tripId,
                  orderIndex: place.orderIndex ?? 0,
                  placeCacheId: matchedPlace ? matchedPlace.id : null,
                  aiPlaceName: place.aiPlaceName,
                  aiDescription: place.aiDescription,
                  arrivalTime: place.arrivalTime ? new Date(`2027-01-01T${place.arrivalTime}:00+07:00`) : null,
                  duration: place.duration ?? null,
                  estimatedCost: place.estimatedCost ?? null,
                  transportation: place.transportation ?? null,
                  isVerified: !!matchedPlace,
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
