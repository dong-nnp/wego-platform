import {
  Controller,
  Post,
  Body,
  Param,
  ParseIntPipe,
  UseGuards,
  ForbiddenException,
  BadRequestException,
  ConflictException,
  Patch,
  NotFoundException,
  Get,
  Delete,
  Query,
  HttpCode,
  HttpStatus,
  HttpException,
  Logger,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import { AiTripPlannerService } from './ai-trip-planner.service';
import { AiConversationService } from './ai-conversation.service';
import {
  CreateTripSuggestionDto,
  UpdateSuggestionStatusDto,
  UpdateTripSuggestionDto,
} from './dto/trip-suggestion.dto';
import { AddSuggestedPlacesDto } from './dto/add-suggested-places.dto';
import { BuildTripDraftDto } from './dto/build-trip-draft.dto';
import { SendMessageDto } from './dto/send-message.dto';
import { GenerateTripDto } from './dto/generate-trip.dto';
import { AiRateLimiterService } from './ai-rate-limiter.service';
import {
  AddTripPlaceDto,
  UpdateTripPlaceDto,
  ReorderTripPlaceDto,
  DismissMealWarningDto,
} from './dto/trip-place-crud.dto';
import { ApplyBatchSuggestionsDto } from './dto/apply-batch-suggestions.dto';
import { ApplyDayPlanDto } from './dto/apply-day-plan.dto';
import { ApplyItineraryProposalDto } from './dto/apply-itinerary-proposal.dto';
import { cascadePlacesInDay } from './utils/itinerary-cascade.util';
import { SseStreamEmitter } from './types/ai-stream.types';

import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/types/jwt-payload.type';

// ============================================================
// TRIPS CONTROLLER  — prefix: /ai/trips
// ============================================================

@UseGuards(JwtAuthGuard)
@Controller('ai/trips')
export class AiTripsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly aiTripPlannerService: AiTripPlannerService,
    private readonly aiConversationService: AiConversationService,
  ) {}

  // ─── Photo Transform Helper ────────────────────────────────────────────────

  private static readonly PHOTO_SOURCE_PRIORITY: Record<string, number> = {
    USER_UPLOAD: 0,
    OWNER_UPLOAD: 1,
    SEED_WIKIMEDIA: 2,
    SEED_UNSPLASH: 3,
  };

  /**
   * Map raw Prisma PlacePhoto → mobile-friendly format (url → photoUrl).
   * Ưu tiên: USER_UPLOAD > OWNER_UPLOAD > SEED_WIKIMEDIA > SEED_UNSPLASH.
   */
  private static mapPhotos(
    photos: {
      id: number;
      url: string;
      source: string;
      isPrimary: boolean;
      isIllustrative: boolean;
    }[],
    limit = 3,
  ) {
    return [...photos]
      .sort(
        (a, b) =>
          (AiTripsController.PHOTO_SOURCE_PRIORITY[a.source] ?? 99) -
          (AiTripsController.PHOTO_SOURCE_PRIORITY[b.source] ?? 99),
      )
      .slice(0, limit)
      .map((p) => ({
        id: p.id,
        photoUrl: p.url,
        source: p.source,
        isPrimary: p.isPrimary,
        isIllustrative: p.isIllustrative,
      }));
  }

  // ─── generate-trip ──────────────────────────────────────────────────────────

  /**
   * Sinh lịch trình AI (async pipeline).
   * 1. Trừ credit atomic
   * 2. Tạo Trip với status GENERATING
   * 3. Chạy pipeline AI ngầm (fire-and-forget)
   * 4. Trả 202 Accepted + tripId cho FE poll
   */
  @Post('generate-trip')
  @HttpCode(HttpStatus.ACCEPTED)
  async generateTrip(@CurrentUser() user: AuthenticatedUser, @Body() dto: GenerateTripDto) {
    const userId = user.id;
    const logger = new Logger('GenerateTrip');

    // ID khóa phân tán riêng biệt cho khâu cấp slot AI trip (Advisory Lock Key)
    const AI_ADMISSION_LOCK_ID = BigInt(7429101);
    const MAX_ADMISSION_ATTEMPTS = 5;
    const MAX_GLOBAL_CONCURRENT_AI_TRIPS = 10;

    let trip: any = null;

    for (let attempt = 1; attempt <= MAX_ADMISSION_ATTEMPTS; attempt++) {
      try {
        trip = await this.prisma.$transaction(
          async (tx) => {
            // 1. Cấp khóa phân tán nguyên tử bằng pg_try_advisory_xact_lock qua $queryRaw
            const rows = await tx.$queryRaw<{ acquired: boolean }[]>`
              SELECT pg_try_advisory_xact_lock(${AI_ADMISSION_LOCK_ID}::bigint) AS acquired
            `;

            const acquired = rows?.[0]?.acquired ?? false;
            if (!acquired) {
              // Khóa đang bị transaction khác giữ -> ném lỗi nội bộ để retry
              throw new Error('LOCK_CONTENTION');
            }

            // 2. In-flight check theo user: Chống double-tap hoặc trùng lặp request
            const existingGeneratingTrip = await tx.trip.findFirst({
              where: {
                userId,
                status: 'GENERATING',
              },
            });
            if (existingGeneratingTrip) {
              throw new ConflictException({
                statusCode: HttpStatus.CONFLICT,
                code: 'TRIP_GENERATION_IN_PROGRESS',
                message: 'Bạn đang có một lịch trình đang được tạo. Vui lòng chờ hoàn tất trong giây lát!',
              });
            }

            // 3. Giới hạn concurrency toàn hệ thống: đếm chính xác trạng thái thực tế GENERATING
            const globalActiveJobs = await tx.trip.count({
              where: {
                status: 'GENERATING',
              },
            });
            if (globalActiveJobs >= MAX_GLOBAL_CONCURRENT_AI_TRIPS) {
              throw new HttpException(
                {
                  statusCode: HttpStatus.TOO_MANY_REQUESTS,
                  code: 'SYSTEM_AI_BUSY',
                  message:
                    'Hệ thống AI đang xử lý tối đa công suất cho các chuyến đi khác. Vui lòng thử lại sau 1-2 phút!',
                },
                HttpStatus.TOO_MANY_REQUESTS,
              );
            }

            // 4. Trừ credit nguyên tử (chỉ thành công nếu remainingTrips >= 1)
            const creditResult = await tx.user.updateMany({
              where: { id: userId, remainingTrips: { gte: 1 } },
              data: { remainingTrips: { decrement: 1 } },
            });
            if (creditResult.count === 0) {
              throw new BadRequestException('Không đủ lượt tạo trip. Vui lòng nâng gói.');
            }

            // 5. Tính startDate & endDate
            let startDate: Date | null = null;
            let endDate: Date | null = null;
            if (dto.startDate) {
              startDate = new Date(dto.startDate);
              endDate = new Date(startDate);
              endDate.setDate(endDate.getDate() + (dto.numberOfDays ?? 3) - 1);
            }

            // 6. Tạo Trip GENERATING
            return tx.trip.create({
              data: {
                userId,
                title: `Chuyến đi ${dto.destination ?? 'mới'}`,
                status: 'GENERATING',
                numberOfPeople: dto.numberOfPeople ?? null,
                estimatedBudget: dto.budget ?? null,
                startDate,
                endDate,
                returnDepartureTime: dto.returnDepartureTime ?? null,
                description: JSON.stringify({
                  travelCompanion: dto.travelCompanion,
                  transportations: dto.transportations,
                  interests: dto.interests,
                  arrivalTime: dto.arrivalTime,
                  returnDepartureTime: dto.returnDepartureTime,
                }),
              },
            });
          },
          {
            maxWait: 2000, // Chờ lấy connection tối đa 2s
            timeout: 5000, // Toàn bộ transaction không vượt quá 5s
          },
        );

        // Transaction hoàn tất thành công -> thoát loop
        break;
      } catch (err: any) {
        if (err?.message === 'LOCK_CONTENTION') {
          if (attempt < MAX_ADMISSION_ATTEMPTS) {
            // Chờ 30-60ms với jitter ngẫu nhiên rồi thử lại
            await new Promise((res) => setTimeout(res, 30 * attempt + Math.random() * 20));
            continue;
          }
          throw new HttpException(
            {
              statusCode: HttpStatus.TOO_MANY_REQUESTS,
              code: 'AI_ADMISSION_BUSY',
              message: 'Hệ thống AI đang tiếp nhận nhiều yêu cầu. Vui lòng bấm thử lại sau vài giây!',
            },
            HttpStatus.TOO_MANY_REQUESTS,
          );
        }
        // Các lỗi nghiệp vụ (ConflictException, BadRequestException, SYSTEM_AI_BUSY) quăng thẳng
        throw err;
      }
    }

    // 7. Fire-and-forget: Gọi AI sinh lịch trình (Prompt B)
    this.aiTripPlannerService
      .generateTripItinerary(trip.id, dto)
      .then(() => logger.log(`Trip #${trip.id} → DRAFT (AI pipeline)`))
      .catch((err) => logger.error(`Trip #${trip.id} pipeline error`, err));

    return { tripId: trip.id, status: 'GENERATING' };
  }

  /** Poll trạng thái generate trip. */
  @Get('generate-trip/:tripId/status')
  async getGenerateTripStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('tripId', ParseIntPipe) tripId: number,
  ) {
    await this.verifyTripMembership(tripId, user.id);
    const trip = await this.prisma.trip.findUniqueOrThrow({
      where: { id: tripId },
      select: { id: true, status: true, title: true, updatedAt: true },
    });
    return trip;
  }

  /** Lấy chi tiết lịch trình trip (kèm days, places, placeCache, photos). */
  @Get(':tripId')
  async getTripDetail(
    @CurrentUser() user: AuthenticatedUser,
    @Param('tripId', ParseIntPipe) tripId: number,
  ) {
    const userId = user.id;
    await this.verifyTripMembership(tripId, userId);

    const trip = await this.prisma.trip.findUniqueOrThrow({
      where: { id: tripId },
      include: {
        days: {
          orderBy: { dayNumber: 'asc' },
          include: {
            places: {
              orderBy: { orderIndex: 'asc' },
              include: {
                placeCache: {
                  include: {
                    photos: {
                      take: 5,
                      orderBy: [{ isPrimary: 'desc' }, { createdAt: 'desc' }],
                    },
                  },
                },
              },
            },
          },
        },
        members: {
          include: {
            user: {
              select: { id: true, fullName: true, avatarUrl: true, email: true },
            },
          },
        },
        user: {
          select: { id: true, fullName: true, avatarUrl: true, remainingTrips: true },
        },
      },
    });

    // Transform photos: map url → photoUrl cho mobile, ưu tiên USER_UPLOAD
    const transformedTrip = {
      ...trip,
      isOwner: trip.userId === userId,
      days: trip.days.map((day) => {
        const placesCostSum = day.places.reduce(
          (sum, p) => sum + (p.estimatedCost ? Number(p.estimatedCost) : 0),
          0,
        );
        const dayCost =
          day.estimatedCost != null && Number(day.estimatedCost) > 0
            ? Number(day.estimatedCost)
            : placesCostSum;

        return {
          ...day,
          estimatedCost: dayCost,
          places: day.places.map((place) => ({
            ...place,
            estimatedCost: place.estimatedCost ? Number(place.estimatedCost) : 0,
            placeCache: place.placeCache
              ? {
                  ...place.placeCache,
                  latitude:
                    place.placeCache.latitude != null ? Number(place.placeCache.latitude) : null,
                  longitude:
                    place.placeCache.longitude != null ? Number(place.placeCache.longitude) : null,
                  photos: AiTripsController.mapPhotos(place.placeCache.photos),
                }
              : null,
          })),
        };
      }),
    };

    return transformedTrip;
  }

  // ─── Helper ─────────────────────────────────────────────────────────────────

  /**
   * Kiểm tra user có phải owner của trip không.
   * Dùng cho tất cả thao tác chỉnh sửa lịch trình thủ công, undo, và quy đổi credit.
   */
  private async verifyTripOwnership(
    tripId: number,
    userId: number,
  ): Promise<{
    id: number;
    userId: number;
    status: string;
    freeAIEditLimit: number;
    usedAIEditCount: number;
  }> {
    const trip = await this.prisma.trip.findUnique({
      where: { id: tripId },
      select: {
        id: true,
        userId: true,
        status: true,
        freeAIEditLimit: true,
        usedAIEditCount: true,
      },
    });

    if (!trip) throw new NotFoundException('Trip không tồn tại');

    if (trip.userId !== userId) {
      throw new ForbiddenException('Chỉ chủ kế hoạch mới có quyền thực hiện thao tác này');
    }

    return trip;
  }

  /**
   * Kiểm tra user có phải owner hoặc active member của trip không.
   * Trả về trip record để tái sử dụng, tránh query thêm.
   */
  private async verifyTripMembership(
    tripId: number,
    userId: number,
  ): Promise<{ userId: number; status: string; members: { userId: number; status: string }[] }> {
    const trip = await this.prisma.trip.findUnique({
      where: { id: tripId },
      include: { members: true },
    });

    if (!trip) throw new NotFoundException('Trip không tồn tại');

    const isOwner = trip.userId === userId;
    const isMember = trip.members.some((m) => m.userId === userId && m.status === 'ACTIVE');

    if (!isOwner && !isMember) {
      throw new ForbiddenException('Bạn không phải thành viên của trip này');
    }

    return trip as any;
  }

  // ─── confirm-plan ───────────────────────────────────────────────────────────

  /** DRAFT → PLANNING. Chỉ owner. */
  @Patch(':tripId/confirm-plan')
  async confirmPlan(
    @CurrentUser() user: AuthenticatedUser,
    @Param('tripId', ParseIntPipe) tripId: number,
  ) {
    const userId = user.id;

    const trip = await this.prisma.trip.findUniqueOrThrow({ where: { id: tripId } });
    if (trip.userId !== userId) {
      throw new ForbiddenException('Chỉ chủ kế hoạch mới được xác nhận lịch trình');
    }
    if (trip.status !== 'DRAFT') {
      throw new BadRequestException('Chỉ có thể chuyển sang PLANNING từ trạng thái DRAFT');
    }

    return this.prisma.trip.update({
      where: { id: tripId },
      data: { status: 'PLANNING' },
    });
  }

  // ─── Suggestions ────────────────────────────────────────────────────────────

  /** Member/owner tạo góp ý. Trip phải ở trạng thái PLANNING. */
  @Post(':tripId/suggestions')
  async createSuggestion(
    @CurrentUser() user: AuthenticatedUser,
    @Param('tripId', ParseIntPipe) tripId: number,
    @Body() dto: CreateTripSuggestionDto,
  ) {
    const userId = user.id;
    const trip = await this.verifyTripMembership(tripId, userId);

    if ((trip as any).status !== 'PLANNING' && (trip as any).status !== 'DRAFT') {
      throw new BadRequestException('Chỉ góp ý được khi trip ở trạng thái DRAFT hoặc PLANNING');
    }

    // Mutual exclusion: không được vừa có tripPlaceId vừa có placeCacheId
    if (dto.tripPlaceId != null && dto.placeCacheId != null) {
      throw new BadRequestException(
        'Chỉ được góp ý cho place đã có (tripPlaceId) HOẶC gợi ý place mới (placeCacheId), không cả hai',
      );
    }

    // Verify tripPlaceId thuộc trip này
    if (dto.tripPlaceId != null) {
      const tripPlace = await this.prisma.tripPlace.findUnique({
        where: { id: dto.tripPlaceId },
        include: { tripDay: { select: { tripId: true } } },
      });
      if (!tripPlace || (tripPlace as any).tripDay?.tripId !== tripId) {
        throw new NotFoundException('Địa điểm không tồn tại trong trip này');
      }
    }

    // Verify placeCacheId tồn tại
    if (dto.placeCacheId != null) {
      await this.prisma.placeCache.findUniqueOrThrow({ where: { id: dto.placeCacheId } });
    }

    // Rate limit: tối đa 10 suggestion PENDING per user per trip
    const pendingCount = await this.prisma.tripSuggestion.count({
      where: { tripId, userId, status: 'PENDING' },
    });
    if (pendingCount >= 10) {
      throw new BadRequestException(
        'Bạn đã có 10 góp ý chưa xử lý. Vui lòng chờ chủ trip xem xét.',
      );
    }

    return this.prisma.tripSuggestion.create({
      data: {
        tripId,
        userId,
        tripPlaceId: dto.tripPlaceId,
        placeCacheId: dto.placeCacheId,
        content: dto.content,
        status: 'PENDING',
      },
    });
  }

  /** Member/owner xem danh sách góp ý, có thể filter theo `?status=PENDING`. */
  @Get(':tripId/suggestions')
  async getSuggestions(
    @CurrentUser() user: AuthenticatedUser,
    @Param('tripId', ParseIntPipe) tripId: number,
    @Query('status') status?: string,
  ) {
    const userId = user.id;
    await this.verifyTripMembership(tripId, userId);

    const validStatuses = ['PENDING', 'APPLIED', 'DISMISSED'];
    const statusFilter =
      status && validStatuses.includes(status.toUpperCase())
        ? { status: status.toUpperCase() as 'PENDING' | 'APPLIED' | 'DISMISSED' }
        : {};

    return this.prisma.tripSuggestion.findMany({
      where: { tripId, ...statusFilter },
      include: {
        user: { select: { id: true, fullName: true, avatarUrl: true } },
        placeCache: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /** Author rút lại góp ý (chỉ khi còn PENDING). */
  @Delete(':tripId/suggestions/:id')
  async deleteSuggestion(
    @CurrentUser() user: AuthenticatedUser,
    @Param('tripId', ParseIntPipe) tripId: number,
    @Param('id', ParseIntPipe) id: number,
  ) {
    const userId = user.id;

    const suggestion = await this.prisma.tripSuggestion.findUniqueOrThrow({ where: { id } });
    if (suggestion.tripId !== tripId) throw new NotFoundException('Không tìm thấy góp ý');
    if (suggestion.userId !== userId) {
      throw new ForbiddenException('Chỉ được xóa góp ý của chính mình');
    }
    if (suggestion.status !== 'PENDING') {
      throw new BadRequestException('Chỉ rút lại được góp ý chưa xử lý (PENDING)');
    }

    return this.prisma.tripSuggestion.delete({ where: { id } });
  }

  /** Author chỉnh sửa nội dung góp ý (chỉ khi còn PENDING). */
  @Patch(':tripId/suggestions/:id')
  async updateSuggestion(
    @CurrentUser() user: AuthenticatedUser,
    @Param('tripId', ParseIntPipe) tripId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateTripSuggestionDto,
  ) {
    const userId = user.id;

    const suggestion = await this.prisma.tripSuggestion.findUniqueOrThrow({ where: { id } });
    if (suggestion.tripId !== tripId) {
      throw new NotFoundException('Không tìm thấy góp ý trong chuyến đi này');
    }
    if (suggestion.userId !== userId) {
      throw new ForbiddenException('Chỉ được sửa góp ý của chính mình');
    }
    if (suggestion.status !== 'PENDING') {
      throw new BadRequestException('Chỉ chỉnh sửa được góp ý chưa xử lý (PENDING)');
    }

    return this.prisma.tripSuggestion.update({
      where: { id },
      data: { content: dto.content },
    });
  }

  /** Owner đánh dấu góp ý đã xử lý (APPLIED / DISMISSED). */
  @Patch(':tripId/suggestions/:id/status')
  async updateSuggestionStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('tripId', ParseIntPipe) tripId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateSuggestionStatusDto,
  ) {
    const userId = user.id;

    const trip = await this.prisma.trip.findUniqueOrThrow({ where: { id: tripId } });
    if (trip.userId !== userId) {
      throw new ForbiddenException('Chỉ chủ kế hoạch mới được cập nhật trạng thái góp ý');
    }

    const suggestion = await this.prisma.tripSuggestion.findUniqueOrThrow({ where: { id } });
    if (suggestion.tripId !== tripId) {
      throw new NotFoundException('Không tìm thấy góp ý trong trip này');
    }

    return this.prisma.tripSuggestion.update({
      where: { id },
      data: { status: dto.status },
    });
  }

  // ─── Add Suggested Places ───────────────────────────────────────────────────

  /**
   * Owner thêm place từ chat gợi ý vào lịch trình.
   * Rule-based: chèn vào ngày có ít place nhất.
   * Bọc $transaction — all-or-nothing.
   */
  @Post(':tripId/add-suggested-places')
  async addSuggestedPlaces(
    @CurrentUser() user: AuthenticatedUser,
    @Param('tripId', ParseIntPipe) tripId: number,
    @Body() dto: AddSuggestedPlacesDto,
  ) {
    const userId = user.id;

    const trip = await this.prisma.trip.findUniqueOrThrow({ where: { id: tripId } });
    if (trip.userId !== userId) {
      throw new ForbiddenException('Chỉ chủ kế hoạch mới được thêm place');
    }

    return this.prisma.$transaction(async (tx) => {
      const days = await tx.tripDay.findMany({
        where: { tripId },
        include: { places: true },
        orderBy: { dayNumber: 'asc' },
      });

      if (days.length === 0) {
        throw new BadRequestException('Lịch trình chưa có ngày nào');
      }

      const inserted: any[] = [];
      for (const placeCacheIdStr of dto.placeCacheIds) {
        const targetDay = days.reduce((min, day) =>
          day.places.length < min.places.length ? day : min,
        );
        const nextOrder =
          targetDay.places.length > 0
            ? Math.max(...targetDay.places.map((p) => p.orderIndex)) + 1
            : 0;

        const place = await tx.tripPlace.create({
          data: {
            tripDayId: targetDay.id,
            placeCacheId: parseInt(placeCacheIdStr, 10),
            orderIndex: nextOrder,
            isVerified: true,
            tripId,
          },
        });
        inserted.push(place);
        // Cập nhật in-memory để vòng lặp sau tính đúng số lượng
        targetDay.places.push(place as any);
      }

      return { inserted: inserted.length, places: inserted };
    });
  }

  /**
   * Deterministic Batch Suggestion Application:
   * Áp dụng trực tiếp 1 hoặc nhiều gợi ý vào lịch trình (0 token, 0 latency, 1 edit quota).
   */
  @Post(':tripId/apply-batch-suggestions')
  async applyBatchSuggestions(
    @CurrentUser() user: AuthenticatedUser,
    @Param('tripId', ParseIntPipe) tripId: number,
    @Body() dto: ApplyBatchSuggestionsDto,
  ) {
    const userId = user.id;
    await this.verifyTripOwnership(tripId, userId);
    return this.aiConversationService.applyBatchSuggestions(tripId, userId, dto);
  }

  /**
   * Áp dụng toàn bộ phương án ngày (Day Plan Option) vào 1 ngày cụ thể của lịch trình.
   */
  @Post(':tripId/apply-day-plan')
  async applyDayPlan(
    @CurrentUser() user: AuthenticatedUser,
    @Param('tripId', ParseIntPipe) tripId: number,
    @Body() dto: ApplyDayPlanDto,
  ) {
    const userId = user.id;
    await this.verifyTripOwnership(tripId, userId);
    return this.aiConversationService.applyDayPlan(tripId, userId, dto);
  }

  /**
   * Áp dụng đề xuất tối ưu toàn bộ lịch trình (Itinerary Proposal) sau khi user xem trước và duyệt.
   */
  @Post(':tripId/apply-itinerary-proposal')
  async applyItineraryProposal(
    @CurrentUser() user: AuthenticatedUser,
    @Param('tripId', ParseIntPipe) tripId: number,
    @Body() dto: ApplyItineraryProposalDto,
  ) {
    const userId = user.id;
    await this.verifyTripOwnership(tripId, userId);
    return this.aiConversationService.applyItineraryProposal(tripId, userId, dto);
  }

  // ─── Manual Itinerary Editing (CRUD) with Deterministic Cascade ─────────────

  /**
   * Thêm một địa điểm vào ngày cụ thể trong lịch trình thủ công.
   */
  @Post(':tripId/days/:dayId/places')
  async addPlace(
    @CurrentUser() user: AuthenticatedUser,
    @Param('tripId', ParseIntPipe) tripId: number,
    @Param('dayId', ParseIntPipe) dayId: number,
    @Body() dto: AddTripPlaceDto,
  ) {
    const userId = user.id;
    await this.verifyTripOwnership(tripId, userId);

    const day = await this.prisma.tripDay.findUnique({
      where: { id: dayId },
      include: { places: { orderBy: { orderIndex: 'asc' } } },
    });

    if (!day || day.tripId !== tripId) {
      throw new NotFoundException('Ngày lịch trình không tồn tại trong chuyến đi này');
    }

    return this.prisma.$transaction(async (tx) => {
      const existingPlaces = day.places;
      const targetIndex =
        dto.targetOrderIndex !== undefined && dto.targetOrderIndex !== null
          ? Math.max(0, Math.min(dto.targetOrderIndex, existingPlaces.length))
          : existingPlaces.length; // Mặc định chèn cuối ngày

      // Nếu chèn vào đầu hoặc giữa: dời index các điểm từ targetIndex trở đi (2-phase để tránh unique collision)
      if (targetIndex < existingPlaces.length) {
        for (let i = existingPlaces.length - 1; i >= targetIndex; i--) {
          await tx.tripPlace.update({
            where: { id: existingPlaces[i].id },
            data: { orderIndex: -(existingPlaces[i].orderIndex + 2) },
          });
        }
        for (let i = existingPlaces.length - 1; i >= targetIndex; i--) {
          await tx.tripPlace.update({
            where: { id: existingPlaces[i].id },
            data: { orderIndex: existingPlaces[i].orderIndex + 1 },
          });
        }
      }

      let isVerified = false;
      if (dto.placeCacheId) {
        const placeCache = await tx.placeCache.findUnique({
          where: { id: dto.placeCacheId },
        });
        if (placeCache) {
          isVerified = true;
        }
      }

      // Xác định arrivalTime ban đầu
      let initialArrivalTime: Date | null = null;
      if (dto.arrivalTime) {
        initialArrivalTime = new Date(`2027-01-01T${dto.arrivalTime}:00+07:00`);
        if (targetIndex === 0) {
          await tx.tripDay.update({
            where: { id: dayId },
            data: { dayStartTime: initialArrivalTime },
          });
        }
      }

      const created = await tx.tripPlace.create({
        data: {
          tripDayId: dayId,
          tripId,
          itemType: dto.itemType ?? 'PLACE',
          orderIndex: targetIndex,
          placeCacheId: dto.placeCacheId ?? null,
          aiPlaceName: dto.aiPlaceName ?? null,
          aiDescription: dto.aiDescription ?? null,
          arrivalTime: initialArrivalTime,
          duration: dto.duration ?? 60,
          estimatedCost: dto.estimatedCost ?? null,
          transportation: dto.transportation ?? null,
          note: dto.note ?? null,
          isVerified,
        },
        include: {
          placeCache: {
            include: {
              photos: {
                take: 5,
                orderBy: [{ isPrimary: 'desc' as const }, { createdAt: 'desc' as const }],
              },
            },
          },
        },
      });

      // Dồn giờ tự động cho các điểm từ vị trí chèn trở đi
      const cascadeRes = await cascadePlacesInDay(tx, dayId, targetIndex);

      // Transform photos cho mobile
      const transformedCreated = {
        ...created,
        placeCache: created.placeCache
          ? {
              ...created.placeCache,
              photos: AiTripsController.mapPhotos(created.placeCache.photos, 1),
            }
          : null,
      };

      return { ...transformedCreated, ...cascadeRes };
    });
  }

  /**
   * Đổi thứ tự địa điểm hoặc di chuyển sang ngày khác trong lịch trình (kéo thả hoặc mũi tên).
   */
  @Patch(':tripId/places/reorder')
  async reorderPlace(
    @CurrentUser() user: AuthenticatedUser,
    @Param('tripId', ParseIntPipe) tripId: number,
    @Body() dto: ReorderTripPlaceDto,
  ) {
    const userId = user.id;
    await this.verifyTripOwnership(tripId, userId);

    const place = await this.prisma.tripPlace.findUnique({
      where: { id: dto.placeId },
      include: { tripDay: true },
    });

    if (!place || place.tripDay.tripId !== tripId) {
      throw new NotFoundException('Địa điểm không tồn tại trong chuyến đi này');
    }

    const targetDay = await this.prisma.tripDay.findUnique({
      where: { id: dto.targetDayId },
    });

    if (!targetDay || targetDay.tripId !== tripId) {
      throw new NotFoundException('Ngày đích không tồn tại trong chuyến đi này');
    }

    const sourceDayId = place.tripDayId;
    const targetDayId = dto.targetDayId;

    return this.prisma.$transaction(async (tx) => {
      let overflowWarning: string | undefined;

      if (sourceDayId === targetDayId) {
        // Cùng ngày: đổi thứ tự trong ngày
        const dayPlaces = await tx.tripPlace.findMany({
          where: { tripDayId: sourceDayId },
          orderBy: { orderIndex: 'asc' },
        });

        const others = dayPlaces.filter((p) => p.id !== dto.placeId);
        const clampedIndex = Math.max(0, Math.min(dto.targetOrderIndex, others.length));
        others.splice(clampedIndex, 0, place);

        // Phase 1: gán orderIndex âm tạm thời để tránh đụng unique constraint @@unique([tripDayId, orderIndex])
        for (let i = 0; i < others.length; i++) {
          await tx.tripPlace.update({
            where: { id: others[i].id },
            data: { orderIndex: -(i + 1) },
          });
        }
        // Phase 2: gán orderIndex chuẩn 0..n-1
        for (let i = 0; i < others.length; i++) {
          await tx.tripPlace.update({
            where: { id: others[i].id },
            data: { orderIndex: i },
          });
        }

        // Cascade lại toàn bộ giờ trong ngày từ dayStartTime
        const cascadeRes = await cascadePlacesInDay(tx, sourceDayId, 0);
        overflowWarning = cascadeRes.overflowWarning;
      } else {
        // Khác ngày: chuyển place sang targetDayId
        const sourcePlaces = (
          await tx.tripPlace.findMany({
            where: { tripDayId: sourceDayId },
            orderBy: { orderIndex: 'asc' },
          })
        ).filter((p) => p.id !== dto.placeId);

        const targetPlaces = await tx.tripPlace.findMany({
          where: { tripDayId: targetDayId },
          orderBy: { orderIndex: 'asc' },
        });

        const clampedIndex = Math.max(0, Math.min(dto.targetOrderIndex, targetPlaces.length));
        targetPlaces.splice(clampedIndex, 0, place);

        // 1. Re-index ngày nguồn (phase 1: âm, phase 2: dương)
        for (let i = 0; i < sourcePlaces.length; i++) {
          await tx.tripPlace.update({
            where: { id: sourcePlaces[i].id },
            data: { orderIndex: -(i + 1) },
          });
        }
        for (let i = 0; i < sourcePlaces.length; i++) {
          await tx.tripPlace.update({
            where: { id: sourcePlaces[i].id },
            data: { orderIndex: i },
          });
        }

        // 2. Chuyển place sang ngày đích (đặt tạm orderIndex âm)
        await tx.tripPlace.update({
          where: { id: dto.placeId },
          data: { tripDayId: targetDayId, orderIndex: -9999 },
        });

        // 3. Re-index ngày đích
        for (let i = 0; i < targetPlaces.length; i++) {
          await tx.tripPlace.update({
            where: { id: targetPlaces[i].id },
            data: { orderIndex: -(i + 1) },
          });
        }
        for (let i = 0; i < targetPlaces.length; i++) {
          await tx.tripPlace.update({
            where: { id: targetPlaces[i].id },
            data: { orderIndex: i },
          });
        }

        // 4. Cascade cả ngày đích và ngày nguồn từ dayStartTime của từng ngày
        const targetRes = await cascadePlacesInDay(tx, targetDayId, 0);
        await cascadePlacesInDay(tx, sourceDayId, 0);
        overflowWarning = targetRes.overflowWarning;
      }

      return {
        success: true,
        message: 'Đã cập nhật thứ tự địa điểm thành công',
        overflowWarning,
      };
    });
  }

  /**
   * Cập nhật thông tin địa điểm trong lịch trình.
   */
  @Patch(':tripId/places/:placeId')
  async updatePlace(
    @CurrentUser() user: AuthenticatedUser,
    @Param('tripId', ParseIntPipe) tripId: number,
    @Param('placeId', ParseIntPipe) placeId: number,
    @Body() dto: UpdateTripPlaceDto,
  ) {
    const userId = user.id;
    await this.verifyTripOwnership(tripId, userId);

    const place = await this.prisma.tripPlace.findUnique({
      where: { id: placeId },
      include: { tripDay: true },
    });

    if (!place || place.tripDay.tripId !== tripId) {
      throw new NotFoundException('Địa điểm không tồn tại trong chuyến đi này');
    }

    const dataToUpdate: any = {};
    if (dto.itemType !== undefined) dataToUpdate.itemType = dto.itemType;
    if (dto.aiPlaceName !== undefined) dataToUpdate.aiPlaceName = dto.aiPlaceName;
    if (dto.aiDescription !== undefined) dataToUpdate.aiDescription = dto.aiDescription;
    if (dto.duration !== undefined) dataToUpdate.duration = dto.duration;
    if (dto.estimatedCost !== undefined) dataToUpdate.estimatedCost = dto.estimatedCost;
    if (dto.transportation !== undefined) dataToUpdate.transportation = dto.transportation;
    if (dto.note !== undefined) dataToUpdate.note = dto.note;
    if (dto.placeCacheId !== undefined) {
      dataToUpdate.placeCacheId = dto.placeCacheId;
      if (dto.placeCacheId) {
        dataToUpdate.isVerified = true;
        dataToUpdate.itemType = 'PLACE';
      } else {
        dataToUpdate.isVerified = false;
      }
    }
    if (dto.arrivalTime !== undefined) {
      dataToUpdate.arrivalTime = dto.arrivalTime
        ? new Date(`2027-01-01T${dto.arrivalTime}:00+07:00`)
        : null;
    }

    return this.prisma.$transaction(async (tx) => {
      // Khi liên kết placeCacheId mới: đồng bộ tên từ PlaceCache (tránh ID một đằng tên một nẻo)
      if (dataToUpdate.placeCacheId) {
        const linkedPlace = await tx.placeCache.findUnique({
          where: { id: dataToUpdate.placeCacheId },
          select: { name: true },
        });
        if (linkedPlace) {
          dataToUpdate.aiPlaceName = linkedPlace.name;
        }
      }

      // Nếu user chủ động sửa giờ của điểm ở vị trí 0 -> cập nhật luôn dayStartTime cho ngày đó
      if (place.orderIndex === 0 && dataToUpdate.arrivalTime) {
        await tx.tripDay.update({
          where: { id: place.tripDayId },
          data: { dayStartTime: dataToUpdate.arrivalTime },
        });
      }

      const updated = await tx.tripPlace.update({
        where: { id: placeId },
        data: dataToUpdate,
        include: {
          placeCache: {
            include: {
              photos: {
                take: 5,
                orderBy: [{ isPrimary: 'desc' as const }, { createdAt: 'desc' as const }],
              },
            },
          },
        },
      });

      // Nếu có sửa arrivalTime hoặc duration -> cascade dồn giờ cho các điểm phía sau
      let overflowInfo: { overflowWarning?: string } = {};
      if (dto.arrivalTime !== undefined || dto.duration !== undefined) {
        overflowInfo = await cascadePlacesInDay(tx, place.tripDayId, place.orderIndex + 1);
      } else {
        await tx.tripDay.update({
          where: { id: place.tripDayId },
          data: { version: { increment: 1 } },
        });
      }

      // Transform photos cho mobile
      const transformedUpdated = {
        ...updated,
        placeCache: updated.placeCache
          ? {
              ...updated.placeCache,
              photos: AiTripsController.mapPhotos(updated.placeCache.photos, 1),
            }
          : null,
      };

      return { ...transformedUpdated, ...overflowInfo };
    });
  }

  /**
   * Xóa địa điểm khỏi lịch trình và re-index + cascade lại các place còn lại trong ngày.
   */
  @Delete(':tripId/places/:placeId')
  async deletePlace(
    @CurrentUser() user: AuthenticatedUser,
    @Param('tripId', ParseIntPipe) tripId: number,
    @Param('placeId', ParseIntPipe) placeId: number,
  ) {
    const userId = user.id;
    await this.verifyTripOwnership(tripId, userId);

    const place = await this.prisma.tripPlace.findUnique({
      where: { id: placeId },
      include: { tripDay: true },
    });

    if (!place || place.tripDay.tripId !== tripId) {
      throw new NotFoundException('Địa điểm không tồn tại trong chuyến đi này');
    }

    const dayId = place.tripDayId;
    const deletedOrder = place.orderIndex;

    return this.prisma.$transaction(async (tx) => {
      // 1. Xóa place
      await tx.tripPlace.delete({
        where: { id: placeId },
      });

      // 2. Lấy các place còn lại sắp xếp theo orderIndex asc
      const remainingPlaces = await tx.tripPlace.findMany({
        where: { tripDayId: dayId },
        orderBy: { orderIndex: 'asc' },
      });

      // 3. Đánh số lại từ 0..n-1 để tránh gap và tránh unique constraint violation
      for (let i = 0; i < remainingPlaces.length; i++) {
        await tx.tripPlace.update({
          where: { id: remainingPlaces[i].id },
          data: { orderIndex: -(i + 1) },
        });
      }
      for (let i = 0; i < remainingPlaces.length; i++) {
        await tx.tripPlace.update({
          where: { id: remainingPlaces[i].id },
          data: { orderIndex: i },
        });
      }

      // 4. Cascade các điểm từ vị trí bị xóa trở đi
      const cascadeRes = await cascadePlacesInDay(tx, dayId, deletedOrder);

      return { success: true, message: 'Đã xóa địa điểm thành công', ...cascadeRes };
    });
  }

  /**
   * Bỏ qua cảnh báo bữa ăn cho ngày cụ thể (lưu vào CSDL TripDay.dismissedMealWarnings).
   */
  @Patch(':tripId/days/:dayId/dismiss-meal-warning')
  async dismissMealWarning(
    @CurrentUser() user: AuthenticatedUser,
    @Param('tripId', ParseIntPipe) tripId: number,
    @Param('dayId', ParseIntPipe) dayId: number,
    @Body() dto: DismissMealWarningDto,
  ) {
    const userId = user.id;
    await this.verifyTripOwnership(tripId, userId);

    const day = await this.prisma.tripDay.findUnique({
      where: { id: dayId },
    });

    if (!day || day.tripId !== tripId) {
      throw new NotFoundException('Ngày lịch trình không tồn tại trong chuyến đi này');
    }

    const meal = dto.meal.toUpperCase();
    const current = day.dismissedMealWarnings || [];
    if (!current.includes(meal)) {
      await this.prisma.tripDay.update({
        where: { id: dayId },
        data: {
          dismissedMealWarnings: { push: meal },
        },
      });
    }

    return { success: true, message: `Đã bỏ qua cảnh báo bữa ăn ${meal}` };
  }

  /**
   * Hoàn tác chỉnh sửa lịch trình từ tin nhắn edit gần nhất.
   */
  @Post(':tripId/messages/:messageId/undo-edit')
  async undoLatestTripEdit(
    @CurrentUser() user: AuthenticatedUser,
    @Param('tripId', ParseIntPipe) tripId: number,
    @Param('messageId', ParseIntPipe) messageId: number,
  ) {
    const userId = user.id;
    await this.verifyTripOwnership(tripId, userId);
    return this.aiConversationService.undoLatestTripEditMessage(tripId, messageId, userId);
  }

  /**
   * Quy đổi 1 credit tạo chuyến (remainingTrips) thành +5 lượt chỉnh sửa AI cho trip.
   * Chỉ dành cho owner của trip, khi trip ở trạng thái DRAFT hoặc PLANNING.
   */
  @Post(':tripId/convert-credit-to-edits')
  async convertCreditToEdits(
    @CurrentUser() user: AuthenticatedUser,
    @Param('tripId', ParseIntPipe) tripId: number,
  ) {
    const trip = await this.verifyTripOwnership(tripId, user.id);
    if (trip.status !== 'DRAFT' && trip.status !== 'PLANNING') {
      throw new BadRequestException(
        'Chỉ có thể quy đổi lượt chỉnh sửa khi chuyến đi ở trạng thái DRAFT hoặc PLANNING',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const userUpdate = await tx.user.updateMany({
        where: { id: user.id, remainingTrips: { gte: 1 } },
        data: { remainingTrips: { decrement: 1 } },
      });

      if (userUpdate.count === 0) {
        throw new BadRequestException({
          code: 'INSUFFICIENT_TRIP_CREDIT',
          message: 'Bạn không đủ lượt tạo chuyến để quy đổi. Vui lòng mua thêm gói Trip Credit.',
        });
      }

      const updatedTrip = await tx.trip.update({
        where: { id: tripId },
        data: { freeAIEditLimit: { increment: 5 } },
        select: { id: true, freeAIEditLimit: true, usedAIEditCount: true },
      });

      const updatedUser = await tx.user.findUnique({
        where: { id: user.id },
        select: { remainingTrips: true },
      });

      return {
        success: true,
        message: 'Đã quy đổi 1 lượt tạo chuyến thành +5 lượt chỉnh sửa AI thành công!',
        tripId,
        freeAIEditLimit: updatedTrip.freeAIEditLimit,
        usedAIEditCount: updatedTrip.usedAIEditCount,
        remainingTrips: updatedUser?.remainingTrips ?? 0,
      };
    });
  }
}

// ============================================================
// CONVERSATIONS CONTROLLER  — prefix: /ai/conversations
// ============================================================

@UseGuards(JwtAuthGuard)
@Controller('ai/conversations')
export class AiConversationsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly aiTripPlannerService: AiTripPlannerService,
    private readonly aiConversationService: AiConversationService,
    private readonly aiRateLimiterService: AiRateLimiterService,
  ) {}

  // ─── create conversation ───────────────────────────────────────────────────

  /** Tạo conversation mới (free chat hoặc gắn trip). */
  @Post()
  async createConversation(
    @CurrentUser() user: AuthenticatedUser,
    @Body('title') title?: string,
    @Body('tripId') tripId?: number,
    @Body('forceNew') forceNew?: boolean,
  ) {
    const userId = user.id;
    if (tripId) {
      const trip = await this.prisma.trip.findUniqueOrThrow({ where: { id: tripId } });
      if (trip.userId !== userId) {
        throw new ForbiddenException(
          'Chỉ chủ kế hoạch mới có thể tạo cuộc trò chuyện cho chuyến đi này',
        );
      }

      if (!forceNew) {
        // Tái sử dụng cuộc hội thoại ACTIVE hiện tại của chuyến đi để giữ trọn vẹn lịch sử chat
        const existingConv = await this.prisma.conversation.findFirst({
          where: { tripId, userId, status: 'ACTIVE' },
          orderBy: { updatedAt: 'desc' },
        });
        if (existingConv) {
          return existingConv;
        }
      }
    }
    return this.prisma.conversation.create({
      data: {
        userId,
        tripId: tripId ?? null,
        title: title ?? (tripId ? `Chỉnh sửa chuyến đi #${tripId}` : 'Chat với WeGo AI'),
        status: 'ACTIVE',
      },
    });
  }

  // ─── list conversations ────────────────────────────────────────────────────

  /** Danh sách conversations của user. */
  @Get()
  async listConversations(@CurrentUser() user: AuthenticatedUser) {
    const userId = user.id;
    return this.prisma.conversation.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      include: {
        messages: {
          take: 1,
          orderBy: { createdAt: 'desc' },
          select: { content: true, createdAt: true },
        },
      },
    });
  }

  // ─── get conversation detail ────────────────────────────────────────────────

  /** Lịch sử chat của 1 conversation. */
  @Get(':id')
  async getConversation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) conversationId: number,
  ) {
    const userId = user.id;
    const conversation = await this.prisma.conversation.findUniqueOrThrow({
      where: { id: conversationId },
      include: {
        messages: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (conversation.userId !== userId) {
      throw new ForbiddenException('Không có quyền truy cập hội thoại này');
    }
    return conversation;
  }

  // ─── build-trip-draft ───────────────────────────────────────────────────────

  /**
   * Chat → Form bridge. Dùng Groq extract context từ conversation history,
   * cache kết quả vào Conversation.extracted*, trả TripDraftResponse cho FE.
   */
  @Post(':id/build-trip-draft')
  async buildTripDraft(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) conversationId: number,
    @Body() dto: BuildTripDraftDto,
  ) {
    const userId = user.id;

    const conversation = await this.prisma.conversation.findUniqueOrThrow({
      where: { id: conversationId },
    });
    if (conversation.userId !== userId) {
      throw new ForbiddenException('Không có quyền truy cập hội thoại này');
    }

    return this.aiRateLimiterService.executeWithRateLimitAndLock(userId, conversationId, () =>
      this.aiTripPlannerService.buildTripDraft(conversationId, dto),
    );
  }

  // ─── send message ───────────────────────────────────────────────────────────

  /**
   * Gửi message vào conversation.
   * - Nếu conversation.tripId != null → owner-only, chat sửa lịch trình
   * - Nếu conversation.tripId == null → free chat, 2-step Google Places flow
   */
  @Post(':id/messages')
  async sendMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) conversationId: number,
    @Body() dto: SendMessageDto,
  ) {
    const userId = user.id;
    return this.aiRateLimiterService.executeWithRateLimitAndLock(userId, conversationId, () =>
      this.aiConversationService.sendMessage(conversationId, userId, dto.content),
    );
  }

  /**
   * Gửi message vào conversation qua Server-Sent Events (SSE Streaming).
   * Stream text_delta mượt mà, sau đó gửi thẻ lịch trình / địa điểm hợp lệ, và phát done kèm messageId.
   */
  @Post(':id/messages/stream')
  async sendMessageStream(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) conversationId: number,
    @Body() dto: SendMessageDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const userId = user.id;

    // Headers cho SSE
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const sendSse = (event: string, data: any) => {
      if (res.writableEnded) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      (res as any).flush?.();
    };

    const abortController = new AbortController();
    req.on('close', () => {
      abortController.abort();
    });

    const emitter: SseStreamEmitter = {
      emitStatus: (stage, message) => sendSse('status', { stage, message }),
      emitTextDelta: (delta) => sendSse('text_delta', { delta }),
      emitItineraryCard: (proposal) => sendSse('itinerary_card', { proposal }),
      emitDayPlanOptions: (options) => sendSse('day_plan_options', { options }),
      emitSuggestedPlaces: (places) => sendSse('suggested_places', { places }),
      emitDone: (messageId) => sendSse('done', { messageId, success: true }),
      emitError: (errorMessage) => sendSse('error', { message: errorMessage }),
    };

    try {
      await this.aiRateLimiterService.executeWithRateLimitAndLock(userId, conversationId, () =>
        this.aiConversationService.sendMessageStream(
          conversationId,
          userId,
          dto.content,
          emitter,
          dto.clientMessageId,
          abortController.signal,
        ),
      );
    } catch (err: any) {
      if (!abortController.signal.aborted) {
        emitter.emitError(err?.message || 'Có lỗi xảy ra khi xử lý phản hồi AI');
      }
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  }

  // ─── delete conversation ───────────────────────────────────────────────────

  /**
   * Xóa vĩnh viễn cuộc trò chuyện (chỉ cho phép đối với free-chat, không gắn tripId).
   */
  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async deleteConversation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) conversationId: number,
  ) {
    return this.aiConversationService.deleteConversation(conversationId, user.id);
  }
}
