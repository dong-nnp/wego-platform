import { Test, TestingModule } from '@nestjs/testing';
import { AiConversationService } from './ai-conversation.service';
import { PrismaService } from '../../prisma/prisma.service';
import { GroqService } from './groq.service';
import { PlacesService } from '../places/places.service';
import { SseStreamEmitter } from './types/ai-stream.types';
import { BadRequestException } from '@nestjs/common';

describe('AI Streaming Phase 2 (SSE)', () => {
  let service: AiConversationService;
  let prismaMock: any;
  let groqMock: any;
  let placesMock: any;

  beforeEach(async () => {
    prismaMock = {
      conversation: {
        findUniqueOrThrow: jest.fn(),
        update: jest.fn().mockResolvedValue({}),
      },
      user: {
        findUnique: jest.fn().mockResolvedValue({
          interests: [],
          travelStyles: [],
          remainingTrips: 2,
        }),
      },
      trip: {
        findUnique: jest.fn(),
        findUniqueOrThrow: jest.fn(),
        update: jest.fn().mockResolvedValue({}),
      },
      tripSuggestion: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      message: {
        create: jest.fn().mockImplementation((args) =>
          Promise.resolve({
            id: args?.data?.sender === 'USER' ? 101 : 102,
            ...(args?.data || {}),
          }),
        ),
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(null),
      },
      aiOperationLog: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({}),
      },
      placeCache: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn().mockResolvedValue(null),
        findFirst: jest.fn().mockResolvedValue(null),
      },
      placeReview: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      review: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      $transaction: jest.fn((callback) => callback(prismaMock)),
    };

    groqMock = {
      chatCompletion: jest.fn(),
      chatCompletionStream: jest.fn(),
      parseJsonResponse: jest.fn((str) => (typeof str === 'string' ? JSON.parse(str) : str)),
      defaultModel: 'openai/gpt-oss-120b',
    };

    placesMock = {
      searchPlacesGoogleOnly: jest.fn().mockResolvedValue([]),
      search: jest.fn().mockResolvedValue({
        data: [
          {
            id: 888,
            googlePlaceId: 'gp_888',
            name: 'Cafe Biển Mỹ Khê',
            formattedAddress: 'Đà Nẵng',
            primaryPhoto: { url: 'https://example.com/photo.jpg' },
          },
        ],
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AiConversationService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: GroqService, useValue: groqMock },
        { provide: PlacesService, useValue: placesMock },
      ],
    }).compile();

    service = module.get<AiConversationService>(AiConversationService);
  });

  function createMockEmitter(): SseStreamEmitter & {
    events: { type: string; payload: any }[];
  } {
    const events: { type: string; payload: any }[] = [];
    return {
      events,
      emitStatus: jest.fn((stage, message) =>
        events.push({ type: 'status', payload: { stage, message } }),
      ),
      emitTextDelta: jest.fn((delta) => events.push({ type: 'text_delta', payload: { delta } })),
      emitItineraryCard: jest.fn((proposal) =>
        events.push({ type: 'itinerary_card', payload: { proposal } }),
      ),
      emitDayPlanOptions: jest.fn((options) =>
        events.push({ type: 'day_plan_options', payload: { options } }),
      ),
      emitSuggestedPlaces: jest.fn((places) =>
        events.push({ type: 'suggested_places', payload: { places } }),
      ),
      emitDone: jest.fn((messageId) => events.push({ type: 'done', payload: { messageId } })),
      emitError: jest.fn((errorMessage) =>
        events.push({ type: 'error', payload: { errorMessage } }),
      ),
    };
  }

  describe('1. Free Chat Streaming (Direct Answer)', () => {
    it('should stream text_delta, save message, and emit done with messageId', async () => {
      const emitter = createMockEmitter();
      const conversationId = 10;
      const userId = 1;

      prismaMock.conversation.findUniqueOrThrow.mockResolvedValue({
        id: conversationId,
        userId,
        tripId: null,
      });

      // User message creation
      prismaMock.message.create.mockResolvedValueOnce({
        id: 101,
        conversationId,
        senderType: 'USER',
        content: 'Thời tiết Đà Lạt tháng 10 thế nào?',
      });

      // Intent analysis: directAnswer
      groqMock.chatCompletion.mockResolvedValueOnce({
        content: JSON.stringify({
          isOffTopic: false,
          needsPlaces: false,
          directAnswer: true,
        }),
      });

      // Streaming chunks as AsyncGenerator
      groqMock.chatCompletionStream.mockImplementation(async function* () {
        yield 'Thời tiết Đà Lạt ';
        yield 'tháng 10 se lạnh, ';
        yield 'rất thích hợp để đi dạo!';
      });

      // Assistant message save in DB
      prismaMock.message.create.mockResolvedValueOnce({
        id: 102,
        conversationId,
        senderType: 'ASSISTANT',
        content: 'Thời tiết Đà Lạt tháng 10 se lạnh, rất thích hợp để đi dạo!',
      });

      const abortController = new AbortController();
      await service.sendMessageStream(
        conversationId,
        userId,
        'Thời tiết Đà Lạt tháng 10 thế nào?',
        emitter,
        'cmsg_test_1',
        abortController.signal,
      );

      // Check status emitted
      expect(emitter.emitStatus).toHaveBeenCalledWith('generating', expect.any(String));

      // Check text_delta emitted gradually and reconstructs full content
      const streamedText = emitter.events
        .filter((e) => e.type === 'text_delta')
        .map((e) => e.payload.delta)
        .join('');
      expect(streamedText).toBe('Thời tiết Đà Lạt tháng 10 se lạnh, rất thích hợp để đi dạo!');

      // Check DB saved complete response
      expect(prismaMock.message.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            conversationId,
            sender: 'AI',
            content: 'Thời tiết Đà Lạt tháng 10 se lạnh, rất thích hợp để đi dạo!',
          }),
        }),
      );

      // Check done emitted with saved messageId
      expect(emitter.emitDone).toHaveBeenCalledWith(102);
    });
  });

  describe('2. Trip Edit Itinerary Proposal Streaming (No Raw JSON Leak)', () => {
    it('should filter raw JSON from text_delta and emit itinerary_card cleanly', async () => {
      const emitter = createMockEmitter();
      const conversationId = 20;
      const tripId = 5;
      const userId = 2;

      prismaMock.conversation.findUniqueOrThrow.mockResolvedValue({
        id: conversationId,
        userId,
        tripId,
      });

      prismaMock.trip.findUniqueOrThrow.mockResolvedValue({
        id: tripId,
        userId,
        status: 'DRAFT',
        freeAIEditLimit: 5,
        usedAIEditCount: 1,
        title: 'Chuyến đi Phú Quốc',
        days: [
          {
            id: 50,
            dayNumber: 1,
            version: 0,
            dayStartTime: new Date('2027-01-01T08:00:00+07:00'),
            places: [],
          },
        ],
      });

      prismaMock.user = {
        findUnique: jest.fn().mockResolvedValue({ remainingTrips: 2 }),
      };

      prismaMock.message.create.mockResolvedValueOnce({
        id: 201,
        conversationId,
        senderType: 'USER',
        content: 'Tối ưu lại lịch trình ngày 1',
      });

      // Stream contains conversational intro + ```json block
      const fullAiOutput =
        'Mình đã tối ưu lại ngày 1 cho bạn hợp lý hơn nhé!\n\n```json\n{\n  "days": [\n    {\n      "dayNumber": 1,\n      "places": [\n        {\n          "placeName": "Chợ đêm Phú Quốc",\n          "startTime": "18:00",\n          "endTime": "20:00",\n          "duration": 120\n        }\n      ]\n    }\n  ]\n}\n```';

      groqMock.chatCompletionStream.mockImplementation(async function* () {
        yield 'Mình đã tối ưu lại ngày 1 cho bạn hợp lý hơn nhé!\n\n';
        yield '```json\n{\n  "days": [\n    {\n      ';
        yield '"dayNumber": 1,\n      "places": [\n        ';
        yield '{\n          "placeName": "Chợ đêm Phú Quốc",\n          ';
        yield '"startTime": "18:00",\n          "endTime": "20:00",\n          "duration": 120\n        }\n      ]\n    }\n  ]\n}\n```';
      });

      prismaMock.message.create.mockResolvedValueOnce({
        id: 202,
        conversationId,
        senderType: 'ASSISTANT',
        content: 'Mình đã tối ưu lại ngày 1 cho bạn hợp lý hơn nhé!',
      });

      const abortController = new AbortController();
      await service.sendMessageStream(
        conversationId,
        userId,
        'Tối ưu lại lịch trình ngày 1',
        emitter,
        'cmsg_proposal_1',
        abortController.signal,
      );

      // Verify no JSON block was emitted to text_delta
      const textDeltas = emitter.events
        .filter((e) => e.type === 'text_delta')
        .map((e) => e.payload.delta)
        .join('');

      expect(textDeltas).toContain('Mình đã tối ưu lại ngày 1');
      expect(textDeltas).not.toContain('```json');
      expect(textDeltas).not.toContain('"days"');

      // Verify itinerary_card was emitted with proposal
      expect(emitter.emitItineraryCard).toHaveBeenCalled();
      const emittedCard = (emitter.emitItineraryCard as jest.Mock).mock.calls[0][0];
      expect(emittedCard.days).toHaveLength(1);
      expect(emittedCard.days[0].places[0].placeName).toBe('Chợ đêm Phú Quốc');

      // Verify done was emitted with messageId 202
      expect(emitter.emitDone).toHaveBeenCalledWith(202);
    });
  });

  describe('3. Suggested Places Streaming (Place Card Detection)', () => {
    it('should filter :::place-card from text_delta and emit suggested_places card', async () => {
      const emitter = createMockEmitter();
      const conversationId = 30;
      const tripId = 6;
      const userId = 3;

      prismaMock.conversation.findUniqueOrThrow.mockResolvedValue({
        id: conversationId,
        userId,
        tripId,
      });

      prismaMock.trip.findUniqueOrThrow.mockResolvedValue({
        id: tripId,
        userId,
        status: 'DRAFT',
        freeAIEditLimit: 5,
        usedAIEditCount: 1,
        title: 'Chuyến đi Đà Nẵng',
        days: [
          {
            id: 60,
            dayNumber: 1,
            version: 0,
            dayStartTime: new Date('2027-01-01T08:00:00+07:00'),
            places: [],
          },
        ],
      });

      prismaMock.message.create.mockResolvedValueOnce({
        id: 301,
        conversationId,
        senderType: 'USER',
        content: 'Gợi ý quán cafe view biển',
      });

      groqMock.chatCompletionStream.mockImplementation(async function* () {
        yield 'Dưới đây là gợi ý quán cafe đẹp cho bạn:\n\n';
        yield ':::place-card\nname: Cafe Biển Mỹ Khê\nmeal: Cafe\ntime: 09:00 - 10:30 Ngày 1\nprice: ~45.000 đ\ndesc: View biển ngắm sóng tuyệt đẹp\n:::';
      });

      prismaMock.message.create.mockResolvedValueOnce({
        id: 302,
        conversationId,
        senderType: 'ASSISTANT',
        content: 'Dưới đây là gợi ý quán cafe đẹp cho bạn:',
      });

      const abortController = new AbortController();
      await service.sendMessageStream(
        conversationId,
        userId,
        'Gợi ý quán cafe view biển',
        emitter,
        'cmsg_places_1',
        abortController.signal,
      );

      const textDeltas = emitter.events
        .filter((e) => e.type === 'text_delta')
        .map((e) => e.payload.delta)
        .join('');

      expect(textDeltas).toContain('Dưới đây là gợi ý quán cafe đẹp cho bạn:');
      expect(textDeltas).not.toContain(':::place-card');

      // Verify suggested_places card emitted
      expect(emitter.emitSuggestedPlaces).toHaveBeenCalled();
      const emittedPlaces = (emitter.emitSuggestedPlaces as jest.Mock).mock.calls[0][0];
      expect(emittedPlaces).toHaveLength(1);
      expect(emittedPlaces[0].name).toBe('Cafe Biển Mỹ Khê');

      expect(emitter.emitDone).toHaveBeenCalledWith(302);
    });
  });

  describe('4. Client Abort Lifecycle', () => {
    it('should NOT save partial assistant response when client aborts mid-stream', async () => {
      const emitter = createMockEmitter();
      const conversationId = 40;
      const userId = 4;

      prismaMock.conversation.findUniqueOrThrow.mockResolvedValue({
        id: conversationId,
        userId,
        tripId: null,
      });

      prismaMock.message.create.mockResolvedValueOnce({
        id: 401,
        conversationId,
        senderType: 'USER',
        content: 'Kể cho tôi câu chuyện dài',
      });

      groqMock.chatCompletion.mockResolvedValueOnce({
        content: JSON.stringify({
          isOffTopic: false,
          needsPlaces: false,
          directAnswer: true,
        }),
      });

      const abortController = new AbortController();

      groqMock.chatCompletionStream.mockImplementation(async function* () {
        yield 'Đoạn 1 của câu chuyện... ';
        abortController.abort();
      });

      await service.sendMessageStream(
        conversationId,
        userId,
        'Kể cho tôi câu chuyện dài',
        emitter,
        'cmsg_abort_1',
        abortController.signal,
      );

      // Verify assistant message was NOT created in DB (only USER message if any)
      const assistantMessageCalls = prismaMock.message.create.mock.calls.filter(
        (call: any) => call[0]?.data?.sender === 'AI',
      );
      expect(assistantMessageCalls).toHaveLength(0);

      // Verify emitDone was NOT called
      expect(emitter.emitDone).not.toHaveBeenCalled();
    });
  });

  describe('5. Idempotent Retry Replay (Text & Cards Recovery)', () => {
    it('should replay text delta, itinerary card, day plan options, suggested places and done when client retries', async () => {
      const emitter = createMockEmitter();
      const conversationId = 50;
      const userId = 5;
      const clientMessageId = 'cmsg_retry_123';

      prismaMock.conversation.findUniqueOrThrow.mockResolvedValue({
        id: conversationId,
        userId,
        tripId: null,
      });

      const mockCachedProposal = {
        days: [{ dayNumber: 1, places: [{ placeName: 'Điểm khôi phục' }] }],
      };
      const mockCachedOptions = [{ optionId: 'opt-1', title: 'Phương án 1', places: [] }];
      const mockCachedPlaces = [{ placeCacheId: 99, name: 'Quán ăn ngon' }];

      // Existing cached operation log with cards
      prismaMock.aiOperationLog.findUnique.mockResolvedValueOnce({
        id: 'log-1',
        requestId: clientMessageId,
        conversationId,
        userId,
        status: 'SUCCESS',
        resultData: {
          conversationId,
          userMessage: 'Hỏi lại câu vừa rồi',
          messageId: 502,
          content: 'Kết quả đề xuất đã lưu trước đó',
          itineraryProposal: mockCachedProposal,
          dayPlanOptions: mockCachedOptions,
          suggestedPlaces: mockCachedPlaces,
        },
      });

      const abortController = new AbortController();
      await service.sendMessageStream(
        conversationId,
        userId,
        'Hỏi lại câu vừa rồi',
        emitter,
        clientMessageId,
        abortController.signal,
      );

      // Verify Groq was NEVER called
      expect(groqMock.chatCompletion).not.toHaveBeenCalled();
      expect(groqMock.chatCompletionStream).not.toHaveBeenCalled();

      // Verify cached content and ALL cards were replayed
      expect(emitter.emitTextDelta).toHaveBeenCalledWith('Kết quả đề xuất đã lưu trước đó');
      expect(emitter.emitItineraryCard).toHaveBeenCalledWith(mockCachedProposal);
      expect(emitter.emitDayPlanOptions).toHaveBeenCalledWith(mockCachedOptions);
      expect(emitter.emitSuggestedPlaces).toHaveBeenCalledWith(mockCachedPlaces);
      expect(emitter.emitDone).toHaveBeenCalledWith(502);
    });

    it('should reject replay if userId does not match cached operation log', async () => {
      const emitter = createMockEmitter();
      const conversationId = 50;
      const userId = 999; // Attacker userId
      const clientMessageId = 'cmsg_stolen_id';

      prismaMock.conversation.findUniqueOrThrow.mockResolvedValue({
        id: conversationId,
        userId,
        tripId: null,
      });

      prismaMock.aiOperationLog.findUnique.mockResolvedValueOnce({
        id: 'log-2',
        requestId: clientMessageId,
        conversationId,
        userId: 1, // Original owner
        status: 'SUCCESS',
        resultData: {
          conversationId,
          userMessage: 'Hack message',
          messageId: 502,
          content: 'Private data',
        },
      });

      const abortController = new AbortController();
      await expect(
        service.sendMessageStream(
          conversationId,
          userId,
          'Hack message',
          emitter,
          clientMessageId,
          abortController.signal,
        ),
      ).rejects.toThrow('không khớp với người dùng, cuộc trò chuyện');
    });

    it('should reject replay if conversationId or userMessage does not match', async () => {
      const emitter = createMockEmitter();
      const conversationId = 50;
      const userId = 5;
      const clientMessageId = 'cmsg_diff_conv_id';

      prismaMock.conversation.findUniqueOrThrow.mockResolvedValue({
        id: conversationId,
        userId,
        tripId: null,
      });

      // Log thuộc conversation 999 khác
      prismaMock.aiOperationLog.findUnique.mockResolvedValueOnce({
        id: 'log-3',
        requestId: clientMessageId,
        conversationId: 999,
        userId: 5,
        status: 'SUCCESS',
        resultData: {
          conversationId: 999,
          userMessage: 'Tin nhắn cũ',
          messageId: 503,
          content: 'Data',
        },
      });

      const abortController = new AbortController();
      await expect(
        service.sendMessageStream(
          conversationId,
          userId,
          'Tin nhắn khác',
          emitter,
          clientMessageId,
          abortController.signal,
        ),
      ).rejects.toThrow('không khớp với người dùng, cuộc trò chuyện');
    });
  });

  describe('6. Policy Quota: Chat/Xem đề xuất miễn phí, chỉ chặn khi Áp dụng', () => {
    it('should allow chat & proposal generation even when freeAIEditLimit is reached (Preview is Free)', async () => {
      const emitter = createMockEmitter();
      const conversationId = 60;
      const tripId = 7;
      const userId = 6;

      prismaMock.conversation.findUniqueOrThrow.mockResolvedValue({
        id: conversationId,
        userId,
        tripId,
      });

      // Trip has used 5/5 edits
      prismaMock.trip.findUniqueOrThrow.mockResolvedValue({
        id: tripId,
        userId,
        status: 'DRAFT',
        freeAIEditLimit: 5,
        usedAIEditCount: 5,
        title: 'Chuyến đi Hà Nội',
        days: [
          {
            id: 70,
            dayNumber: 1,
            version: 0,
            dayStartTime: new Date('2027-01-01T08:00:00+07:00'),
            places: [],
          },
        ],
      });

      groqMock.chatCompletionStream.mockImplementation(async function* () {
        yield 'Đây là đề xuất phương án mới để bạn xem trước:\n\n```json\n{\n  "days": [\n    {\n      "dayNumber": 1,\n      "places": [{ "placeName": "Hồ Gươm", "duration": 60 }]\n    }\n  ]\n}\n```';
      });

      const abortController = new AbortController();
      await service.sendMessageStream(
        conversationId,
        userId,
        'Gợi ý thêm điểm đi chơi ở Hà Nội',
        emitter,
        'cmsg_free_preview_1',
        abortController.signal,
      );

      // Verify Groq was CALLED (Chat consultation & preview proposal is NOT blocked)
      expect(groqMock.chatCompletionStream).toHaveBeenCalled();

      // Verify text_delta was emitted cleanly without JSON
      const streamedText = emitter.events
        .filter((e) => e.type === 'text_delta')
        .map((e) => e.payload.delta)
        .join('');
      expect(streamedText).toContain('Đây là đề xuất phương án mới để bạn xem trước');
      expect(streamedText).not.toContain('```json');

      // Verify proposal card was emitted for user to preview
      expect(emitter.emitItineraryCard).toHaveBeenCalled();
      expect(emitter.emitDone).toHaveBeenCalled();
    });
  });
});
