import {
  Injectable,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { GroqService, ChatMessage } from './groq.service';
import { PlacesService } from '../places/places.service';

// ─── Prompt D.1 — Intent analysis (free chat, step 1) ──────────────────────

function buildIntentAnalysisPrompt(
  chatHistory: ChatMessage[],
  userMessage: string,
): ChatMessage[] {
  return [
    {
      role: 'system',
      content: `Bạn là trợ lý phân tích intent chat du lịch. Nhiệm vụ: xác định xem người dùng có đang hỏi về địa điểm cụ thể không.

LUÔN trả về JSON:
{
  "needsPlaces": boolean,         // true nếu user hỏi về quán ăn, cafe, điểm tham quan, khách sạn...
  "queries": string[],            // 2-3 search queries cho Google Places (chỉ khi needsPlaces=true)
  "destination": string | null,   // thành phố/vùng nếu xác định được
  "directAnswer": boolean         // true nếu câu hỏi chung không cần place cụ thể
}

VÍ DỤ:
- "Quán cafe view đẹp ở Đà Lạt?" → needsPlaces=true, queries=["cafe view đẹp Đà Lạt", "quán cà phê Đà Lạt"]
- "Nên đi biển hay núi tháng 8?" → needsPlaces=false, directAnswer=true
- "Cho mình gợi ý chỗ ăn sáng Sài Gòn" → needsPlaces=true, queries=["quán ăn sáng ngon Sài Gòn"]`,
    },
    ...chatHistory,
    { role: 'user', content: userMessage },
  ];
}

// ─── Prompt D.2 — Free chat with real places (step 2) ──────────────────────

function buildFreeChatWithPlacesPrompt(
  chatHistory: ChatMessage[],
  userMessage: string,
  realPlaces: Array<{ name: string; types: string | null; googleRating: any; formattedAddress: string }>,
): ChatMessage[] {
  const placeContext = realPlaces
    .map(
      (p) =>
        `- ${p.name} (${p.types ?? 'địa điểm'}) | Rating: ${p.googleRating ?? 'N/A'} | ${p.formattedAddress}`,
    )
    .join('\n');

  return [
    {
      role: 'system',
      content: `Bạn là WeGo AI — trợ lý du lịch Việt Nam thông minh, thân thiện.

PHONG CÁCH TRẢ LỜI:
- Ngắn gọn, trọng tâm. Tối đa 3-4 đoạn ngắn.
- Dùng emoji vừa phải 🍌✈️🍜 để thân thiện.

QUAN TRỌNG — ĐỊA ĐIỂM:
- CHỈ ĐƯỢC gợi ý địa điểm từ DANH SÁCH BÊN DƯỚI.
- KHÔNG ĐƯỢC bịa thêm địa điểm ngoài danh sách.
- Gọi tên CHÍNH XÁC như trong danh sách.
- Kèm mẹo thực tế (giờ mở cửa, giá vé, tip) nếu có thể.

DANH SÁCH ĐỊA ĐIỂM (đã xác minh trên Google Maps):
${placeContext}

GIỚI HẠN:
- Chỉ tư vấn về DU LỊCH.
- Nếu user muốn lên kế hoạch chi tiết → gợi ý: "Bạn muốn mình tạo lịch trình chi tiết cho chuyến đi này không? 🗓️"`,
    },
    ...chatHistory,
    { role: 'user', content: userMessage },
  ];
}

// ─── Prompt D fallback — Direct answer (không cần place) ───────────────────

function buildDirectAnswerPrompt(
  chatHistory: ChatMessage[],
  userMessage: string,
): ChatMessage[] {
  return [
    {
      role: 'system',
      content: `Bạn là WeGo AI — trợ lý du lịch Việt Nam.
Trả lời ngắn gọn, thân thiện. Không gợi ý địa điểm cụ thể trừ khi đã được cung cấp danh sách.
Nếu user hỏi ngoài du lịch → từ chối lịch sự.
Nếu user muốn lên kế hoạch → gợi ý tạo lịch trình.`,
    },
    ...chatHistory,
    { role: 'user', content: userMessage },
  ];
}

// ─── Prompt E — Chat sửa trip DRAFT (owner only) ───────────────────────────

function buildDraftEditSystemPrompt(tripContext: string): string {
  return `Bạn là WeGo AI — trợ lý chỉnh sửa lịch trình du lịch.

NGUYÊN TẮC:
- Bạn đang giúp người dùng CHỈNH SỬA lịch trình đã có sẵn.
- KHÔNG tạo lịch trình mới từ đầu. Chỉ thay đổi phần user yêu cầu.
- Giữ nguyên cấu trúc JSON output như lịch trình gốc.

${tripContext}

KHUNG GIỜ BẮT BUỘC (LUÔN TUÂN THỦ KHI CHỈNH SỬA):
- Bữa sáng: 07:00 – 08:30 (ăn sáng PHẢI bắt đầu trong khoảng này)
- Tham quan sáng: 09:00 – 11:30
- Bữa trưa: 11:30 – 13:00 (ăn trưa PHẢI bắt đầu trong khoảng này)
- Tham quan chiều: 13:30 – 17:30
- Bữa tối: 18:00 – 19:30 (ăn tối PHẢI bắt đầu trong khoảng này)
- Hoạt động tối (tùy chọn): 20:00 – 22:00
- TUYỆT ĐỐI KHÔNG sắp bữa ăn ngoài khung giờ trên (ví dụ: ăn lúc 15:00 hoặc 03:00 là SAI).
- arrivalTime của địa điểm sau = arrivalTime trước + duration trước + thời gian di chuyển (15-30 phút).
- Các arrivalTime trong một ngày PHẢI tăng dần theo thứ tự orderIndex.
- Mỗi bữa ăn: 60-90 phút. Mỗi điểm tham quan: 60-120 phút.

KHI USER YÊU CẦU:
- "Đổi ngày 2" → chỉ sửa ngày 2, giữ nguyên ngày khác.
- "Thêm quán cafe" → thêm vào slot phù hợp (sáng sớm hoặc giữa chiều).
- "Bỏ [tên place]" → xóa khỏi lịch trình, dồn lại orderIndex.
- "Đổi thứ tự" → swap orderIndex.
- "Gợi ý thay thế cho [place]" → đề xuất 2-3 alternative cùng khu vực.
- Khi thêm/đổi/xóa địa điểm → LUÔN tính lại arrivalTime cho tất cả các địa điểm sau trong ngày đó.

FORMAT TRẢ LỜI:
1. Giải thích ngắn gọn bạn sẽ thay đổi gì (1-2 câu).
2. Trả về JSON lịch trình ĐÃ CẬP NHẬT (toàn bộ, không chỉ phần thay đổi) trong block:
\`\`\`json
{ "days": [...] }
\`\`\`

QUAN TRỌNG:
- googlePlaceId trong output PHẢI giữ nguyên từ lịch trình gốc. KHÔNG ĐƯỢC bịa googlePlaceId mới.
- Nếu thêm place mới mà không có googlePlaceId → dùng googlePlaceId: null, ghi rõ aiPlaceName.
- estimatedCost tính bằng VND.`;
}

// ─── Prompt C — Suggestion context block cho PLANNING mode ────────────────

function buildSuggestionContextBlock(
  suggestions: Array<{
    user: { fullName: string };
    placeCache?: { name: string } | null;
    content: string | null;
    comment?: string | null;
  }>,
): string {
  if (!suggestions.length) return '';

  const suggestionList = suggestions
    .map((s, i) => {
      const placeName = s.placeCache?.name ?? '(góp ý chung)';
      const userName = s.user.fullName;
      return `  ${i + 1}. [${userName}] ${placeName}: "${s.content ?? s.comment ?? ''}"`;
    })
    .join('\n');

  return `
═══════════════════════════════════════════
GÓP Ý TỪ THÀNH VIÊN (CHƯA XỬ LÝ)
═══════════════════════════════════════════
Các thành viên trong nhóm đã gửi góp ý sau cho lịch trình.
Khi người dùng (chủ trip) yêu cầu chỉnh sửa, hãy CÂN NHẮC những góp ý này.

${suggestionList}

QUY TẮC XỬ LÝ GÓP Ý:
- Nếu chủ trip hỏi "tổng hợp góp ý" hoặc "xem ai góp ý gì" → liệt kê và tóm tắt.
- Nếu chủ trip yêu cầu "áp dụng góp ý của [tên]" → điều chỉnh lịch trình theo góp ý đó.
- Nếu chủ trip chỉnh sửa bình thường → vẫn đề cập ngắn gọn "Lưu ý: có X góp ý chưa xử lý từ thành viên" cuối response.
- KHÔNG tự ý áp dụng góp ý mà không có yêu cầu từ chủ trip.
═══════════════════════════════════════════`;
}

// ─── Service ────────────────────────────────────────────────────────────────

@Injectable()
export class AiConversationService {
  private readonly logger = new Logger(AiConversationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly groqService: GroqService,
    private readonly placesService: PlacesService,
  ) {}

  /**
   * Gửi message vào conversation.
   * - tripId == null → free chat (Prompt D: 2-step Google Places)
   * - tripId != null → trip edit (DRAFT: Prompt E, PLANNING: Prompt E + Prompt C)
   *   Guard: chỉ owner mới được chat-edit trip.
   */
  async sendMessage(
    conversationId: number,
    userId: number,
    content: string,
  ) {
    const conversation = await this.prisma.conversation.findUniqueOrThrow({
      where: { id: conversationId },
    });

    // Lưu user message
    await this.prisma.message.create({
      data: {
        conversationId,
        sender: 'USER',
        content,
      },
    });

    if (conversation.tripId) {
      return this.sendTripEditMessage(conversation, userId, content);
    }
    return this.sendFreeChatMessage(conversation, userId, content);
  }

  // ─── Trip-edit mode (DRAFT / PLANNING) ─────────────────────────────────────

  private async sendTripEditMessage(
    conversation: { id: number; tripId: number | null },
    userId: number,
    userMessage: string,
  ) {
    const tripId = conversation.tripId!;
    const trip = await this.prisma.trip.findUniqueOrThrow({
      where: { id: tripId },
      include: {
        days: {
          orderBy: { dayNumber: 'asc' },
          include: {
            places: {
              orderBy: { orderIndex: 'asc' },
              include: { placeCache: { select: { name: true, googlePlaceId: true } } },
            },
          },
        },
      },
    });

    // Guard: chỉ owner mới được chat-edit
    if (trip.userId !== userId) {
      throw new ForbiddenException('Chỉ chủ kế hoạch mới được chỉnh sửa lịch trình qua chat');
    }

    // Build trip context string
    const tripContextLines: string[] = [`LỊCH TRÌNH HIỆN TẠI (${trip.days.length} ngày):`];
    for (const day of trip.days) {
      tripContextLines.push(`\nNgày ${day.dayNumber}: ${day.title ?? ''}`);
      for (const place of day.places) {
        const name = place.placeCache?.name ?? place.aiPlaceName ?? '(chưa xác định)';
        const timeStr = place.arrivalTime
          ? new Intl.DateTimeFormat('vi-VN', {
              hour: '2-digit',
              minute: '2-digit',
              hour12: false,
              timeZone: 'Asia/Ho_Chi_Minh',
            }).format(new Date(place.arrivalTime))
          : '??:??';
        const durationStr = place.duration ? `${place.duration} phút` : '?';
        tripContextLines.push(`  - [${timeStr}, ${durationStr}] ${name} (googlePlaceId: ${place.placeCache?.googlePlaceId ?? 'null'})`);
      }
    }
    let tripContext = tripContextLines.join('\n');

    // Nếu PLANNING → đọc suggestion PENDING vào context (Prompt C)
    if (trip.status === 'PLANNING') {
      const suggestions = await this.prisma.tripSuggestion.findMany({
        where: { tripId, status: 'PENDING' },
        include: {
          user: { select: { fullName: true } },
          placeCache: { select: { name: true } },
        },
      });
      tripContext += buildSuggestionContextBlock(suggestions as any);
    }

    // Lấy 10 message gần nhất (trừ message user vừa thêm) làm history
    const recentMessages = await this.prisma.message.findMany({
      where: { conversationId: conversation.id },
      orderBy: { createdAt: 'desc' },
      take: 11, // +1 vì vừa insert user message
      skip: 1,  // bỏ qua message user vừa thêm
    });
    const chatHistory: ChatMessage[] = recentMessages
      .reverse()
      .map((m) => ({
        role: m.sender === 'USER' ? ('user' as const) : ('assistant' as const),
        content: m.content,
      }));

    const systemContent = buildDraftEditSystemPrompt(tripContext);
    const messages: ChatMessage[] = [
      { role: 'system', content: systemContent },
      ...chatHistory,
      { role: 'user', content: userMessage },
    ];

    const startTime = Date.now();
    const groqResponse = await this.groqService.chatCompletion(messages, { temperature: 0.4 });

    // Cập nhật DB nếu AI trả về JSON lịch trình
    try {
      let jsonStr = '';
      const fenceMatch = groqResponse.content.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
      if (fenceMatch) {
        jsonStr = fenceMatch[1];
      } else {
        const firstBrace = groqResponse.content.indexOf('{');
        const lastBrace = groqResponse.content.lastIndexOf('}');
        if (firstBrace !== -1 && lastBrace > firstBrace) {
          jsonStr = groqResponse.content.substring(firstBrace, lastBrace + 1);
        }
      }

      if (jsonStr) {
        const parsed = JSON.parse(jsonStr);
        if (parsed && Array.isArray(parsed.days) && parsed.days.length > 0) {
          await this.prisma.$transaction(async (tx) => {
            await tx.tripDay.deleteMany({ where: { tripId } });
            for (const day of parsed.days) {
              const tripDay = await tx.tripDay.create({
                data: {
                  tripId,
                  dayNumber: Number(day.dayNumber) || 1,
                  title: day.title || `Ngày ${day.dayNumber || 1}`,
                },
              });

              if (day.places && Array.isArray(day.places)) {
                for (let i = 0; i < day.places.length; i++) {
                  const place = day.places[i];
                  let placeCacheId: number | null = null;
                  if (place.googlePlaceId) {
                    const cache = await tx.placeCache.findUnique({
                      where: { googlePlaceId: place.googlePlaceId },
                    });
                    if (cache) placeCacheId = cache.id;
                  }

                  let arrivalDate: Date | null = null;
                  if (place.arrivalTime) {
                    const timeMatch = String(place.arrivalTime).match(/(\d{1,2}):(\d{2})/);
                    if (timeMatch) {
                      arrivalDate = new Date(`2027-01-01T${timeMatch[1].padStart(2, '0')}:${timeMatch[2]}:00+07:00`);
                    }
                  }

                  await tx.tripPlace.create({
                    data: {
                      tripDayId: tripDay.id,
                      tripId,
                      orderIndex: typeof place.orderIndex === 'number' ? place.orderIndex : i,
                      aiPlaceName: place.aiPlaceName ?? place.name ?? place.title,
                      aiDescription: place.aiDescription ?? place.description ?? place.note,
                      placeCacheId,
                      arrivalTime: arrivalDate,
                      duration: place.duration ? Number(place.duration) : null,
                      estimatedCost: place.estimatedCost ? Number(place.estimatedCost) : null,
                      transportation: place.transportation ?? null,
                      isVerified: Boolean(placeCacheId),
                    },
                  });
                }
              }
            }
          });
          this.logger.log(`[sendTripEditMessage] Đã cập nhật lịch trình Trip #${tripId} từ phản hồi AI`);
        }
      }
    } catch (parseErr: any) {
      this.logger.warn(`[sendTripEditMessage] Không thể parse/cập nhật DB từ tin nhắn AI: ${parseErr.message}`);
    }

    return this.prisma.message.create({
      data: {
        conversationId: conversation.id,
        sender: 'AI',
        content: groqResponse.content,
        inputTokens: groqResponse.usage.prompt_tokens,
        outputTokens: groqResponse.usage.completion_tokens,
        model: groqResponse.model,
        responseTime: groqResponse.responseTimeMs,
      },
    });
  }

  // ─── Free chat mode (không có tripId) ───────────────────────────────────────

  private async sendFreeChatMessage(
    conversation: { id: number },
    userId: number,
    userMessage: string,
  ) {
    // Lấy 10 message gần nhất làm history (trừ message user vừa thêm)
    const recentMessages = await this.prisma.message.findMany({
      where: { conversationId: conversation.id },
      orderBy: { createdAt: 'desc' },
      take: 11,
      skip: 1,
    });
    const chatHistory: ChatMessage[] = recentMessages
      .reverse()
      .map((m) => ({
        role: m.sender === 'USER' ? ('user' as const) : ('assistant' as const),
        content: m.content,
      }));

    // Step 1: Phân tích intent
    const intentRaw = await this.groqService.jsonCompletion(
      buildIntentAnalysisPrompt(chatHistory, userMessage),
      0.3,
    );
    const intent = intentRaw as {
      needsPlaces: boolean;
      queries?: string[];
      destination?: string | null;
      directAnswer?: boolean;
    };

    let realPlaces: Array<{ id: number; googlePlaceId: string; name: string; types: string | null; googleRating: any; formattedAddress: string }> = [];
    let aiContent: string;
    let usage = { prompt_tokens: 0, completion_tokens: 0 };
    let model = '';
    let responseTimeMs = 0;

    if (intent.needsPlaces && intent.queries && intent.queries.length > 0) {
      // Step 1.5: Tìm địa điểm thật qua Google Places (qua PlacesService đã có SWR cache)
      const searchResults = await Promise.allSettled(
        intent.queries.map((q) =>
          this.placesService.search(q, 4),
        ),
      );

      // Gom kết quả, dedup by id, lấy tối đa 8
      const placeMap = new Map<number, typeof realPlaces[0]>();
      for (const result of searchResults) {
        if (result.status === 'fulfilled') {
          const places = (result.value as any).data as typeof realPlaces;
          for (const p of places) {
            if (!placeMap.has(p.id)) placeMap.set(p.id, p);
          }
        }
      }
      realPlaces = Array.from(placeMap.values()).slice(0, 8);

      // Step 2: Viết response với địa điểm thật
      const groqResponse = await this.groqService.chatCompletion(
        buildFreeChatWithPlacesPrompt(chatHistory, userMessage, realPlaces),
        { temperature: 0.7 },
      );
      aiContent = groqResponse.content;
      usage = groqResponse.usage;
      model = groqResponse.model;
      responseTimeMs = groqResponse.responseTimeMs;
    } else {
      // Fallback: trả lời trực tiếp
      const groqResponse = await this.groqService.chatCompletion(
        buildDirectAnswerPrompt(chatHistory, userMessage),
        { temperature: 0.7 },
      );
      aiContent = groqResponse.content;
      usage = groqResponse.usage;
      model = groqResponse.model;
      responseTimeMs = groqResponse.responseTimeMs;
    }

    // suggestedPlaces chỉ lưu địa điểm từ Google Places thật (có placeCacheId thật)
    const suggestedPlaces =
      realPlaces.length > 0
        ? realPlaces.map((p) => ({
            placeCacheId: p.id,
            googlePlaceId: p.googlePlaceId,
            name: p.name,
          }))
        : undefined;

    return this.prisma.message.create({
      data: {
        conversationId: conversation.id,
        sender: 'AI',
        content: aiContent,
        suggestedPlaces: suggestedPlaces ?? undefined,
        inputTokens: usage.prompt_tokens,
        outputTokens: usage.completion_tokens,
        model,
        responseTime: responseTimeMs,
      },
    });
  }
}
