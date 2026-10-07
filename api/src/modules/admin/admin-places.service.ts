import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  BusinessStatus,
  ClosureReportReason,
  ClosureReportStatus,
  Prisma,
  ReviewStatus,
  TripMemberStatus,
} from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/types/jwt-payload.type';
import { AdminAuditService } from './admin-audit.service';
import {
  ChangePlaceCurationDto,
  ClosureReportDecision,
  CreateClosureReportDto,
  ListAdminPlacesQueryDto,
  ListClosureReportsQueryDto,
  ResolveClosureReportDto,
} from './dto/admin-place.dto';

const userSummarySelect = { id: true, fullName: true, email: true, createdAt: true } as const;

@Injectable()
export class AdminPlacesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AdminAuditService,
    private readonly config: ConfigService,
  ) {}

  async listPlaces(query: ListAdminPlacesQueryDto) {
    const search = query.search?.trim();
    const where: Prisma.PlaceCacheWhereInput = {
      businessStatus: query.businessStatus,
      cacheStatus: query.cacheStatus,
      isCurated: query.isCurated,
      OR: search
        ? [
            { name: { contains: search, mode: 'insensitive' } },
            { formattedAddress: { contains: search, mode: 'insensitive' } },
            { googlePlaceId: { contains: search, mode: 'insensitive' } },
          ]
        : undefined,
    };
    const orderBy: Prisma.PlaceCacheOrderByWithRelationInput[] =
      query.sort === 'updated_asc'
        ? [{ lastUpdated: 'asc' }, { id: 'asc' }]
        : query.sort === 'newest'
          ? [{ createdAt: 'desc' }, { id: 'desc' }]
          : query.sort === 'name'
            ? [{ name: 'asc' }, { id: 'asc' }]
            : [{ lastUpdated: { sort: 'desc', nulls: 'last' } }, { id: 'desc' }];

    const [total, data] = await this.prisma.$transaction([
      this.prisma.placeCache.count({ where }),
      this.prisma.placeCache.findMany({
        where,
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        orderBy,
        select: {
          id: true,
          googlePlaceId: true,
          name: true,
          formattedAddress: true,
          businessStatus: true,
          cacheStatus: true,
          isCurated: true,
          lastUpdated: true,
          createdAt: true,
          _count: { select: { photos: true } },
        },
      }),
    ]);

    return {
      data: data.map(({ _count, ...place }) => ({ ...place, photoCount: _count.photos })),
      meta: {
        total,
        page: query.page,
        limit: query.limit,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  async getPlace(placeCacheId: number) {
    const place = await this.prisma.placeCache.findUnique({
      where: { id: placeCacheId },
      include: {
        category: { select: { id: true, name: true } },
        photos: {
          orderBy: [{ isPrimary: 'desc' }, { createdAt: 'desc' }],
          include: { uploadedBy: { select: userSummarySelect } },
        },
        placeTags: { include: { tag: true } },
        closureReports: {
          where: { status: ClosureReportStatus.PENDING },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          include: { reporter: { select: userSummarySelect } },
        },
        _count: { select: { favorites: true, tripPlaces: true } },
      },
    });
    if (!place) throw new NotFoundException('Place cache not found');

    const reviewSummary = await this.prisma.placeReview.aggregate({
      where: { placeCacheId, status: ReviewStatus.ACTIVE },
      _avg: { rating: true },
      _count: { _all: true },
    });

    const { _count, ...placeData } = place;
    return {
      ...placeData,
      stats: {
        favoriteCount: _count.favorites,
        tripAppearanceCount: _count.tripPlaces,
      },
      reviewSummary: {
        average: reviewSummary._avg.rating?.toNumber() ?? null,
        count: reviewSummary._count._all,
      },
    };
  }

  async changeCuration(
    admin: AuthenticatedUser,
    placeCacheId: number,
    dto: ChangePlaceCurationDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.placeCache.findUnique({
        where: { id: placeCacheId },
        select: { id: true, isCurated: true },
      });
      if (!current) throw new NotFoundException('Place cache not found');
      if (current.isCurated === dto.isCurated) {
        throw new ConflictException(
          `Place is already ${dto.isCurated ? 'curated' : 'not curated'}`,
        );
      }

      const [updated] = await tx.placeCache.updateManyAndReturn({
        where: { id: placeCacheId, isCurated: current.isCurated },
        data: { isCurated: dto.isCurated },
        select: { id: true, googlePlaceId: true, name: true, isCurated: true },
      });
      if (!updated) throw new ConflictException('Place curation changed concurrently');

      await this.audit.record(tx, {
        adminId: admin.id,
        action: 'PLACE_CURATION_CHANGED',
        targetType: 'PLACE_CACHE',
        targetId: placeCacheId,
        reason: dto.reason,
        beforeData: { isCurated: current.isCurated },
        afterData: { isCurated: updated.isCurated },
      });
      return updated;
    });
  }

  async createClosureReport(
    reporterId: number,
    googlePlaceId: string,
    dto: CreateClosureReportDto,
  ) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const [place, reporter] = await Promise.all([
          tx.placeCache.findUnique({
            where: { googlePlaceId },
            select: { id: true, googlePlaceId: true, name: true },
          }),
          tx.user.findUnique({ where: { id: reporterId }, select: { id: true, createdAt: true } }),
        ]);
        if (!place) throw new NotFoundException('Place cache not found');
        if (!reporter) throw new NotFoundException('Reporter not found');

        const [tripCount, reviewCount, favoriteCount] = await Promise.all([
          tx.tripPlace.count({
            where: {
              placeCacheId: place.id,
              tripDay: {
                trip: {
                  OR: [
                    { userId: reporterId },
                    {
                      members: {
                        some: { userId: reporterId, status: TripMemberStatus.ACTIVE },
                      },
                    },
                  ],
                },
              },
            },
          }),
          tx.placeReview.count({
            where: {
              placeCacheId: place.id,
              userId: reporterId,
              status: { not: ReviewStatus.DELETED },
            },
          }),
          tx.favorite.count({ where: { placeCacheId: place.id, userId: reporterId } }),
        ]);
        const minAgeDays = this.config.get<number>('closureReport.minAccountAgeDays') ?? 30;
        const accountAgeMs = Date.now() - reporter.createdAt.getTime();
        const hasMinimumAge = accountAgeMs >= minAgeDays * 24 * 60 * 60 * 1000;
        if (tripCount === 0 && reviewCount === 0 && favoriteCount === 0 && !hasMinimumAge) {
          throw new ForbiddenException(
            `Account must be at least ${minAgeDays} days old or have interacted with this place`,
          );
        }

        return tx.placeClosureReport.create({
          data: {
            reporterId,
            placeCacheId: place.id,
            reason: dto.reason,
            comment: dto.comment || null,
          },
          select: {
            id: true,
            placeCacheId: true,
            reason: true,
            comment: true,
            status: true,
            createdAt: true,
            placeCache: { select: { googlePlaceId: true, name: true } },
          },
        });
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('You already submitted this closure report');
      }
      throw error;
    }
  }

  async listClosureReports(query: ListClosureReportsQueryDto) {
    const createdAt = this.dateRange(query.from, query.to);
    const search = query.search?.trim();
    const where: Prisma.PlaceClosureReportWhereInput = {
      status: query.status,
      reason: query.reason,
      createdAt,
      placeCache: search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { formattedAddress: { contains: search, mode: 'insensitive' } },
              { googlePlaceId: { contains: search, mode: 'insensitive' } },
            ],
          }
        : undefined,
    };
    const orderBy =
      query.sort === 'newest'
        ? [{ _max: { createdAt: 'desc' as const } }]
        : query.sort === 'oldest'
          ? [{ _max: { createdAt: 'asc' as const } }]
          : [
              { _count: { placeCacheId: 'desc' as const } },
              { _max: { createdAt: 'desc' as const } },
            ];
    const allGroups = await this.prisma.placeClosureReport.groupBy({
      by: ['placeCacheId'],
      where,
    });
    const groups = await this.prisma.placeClosureReport.groupBy({
      by: ['placeCacheId'],
      where,
      _count: { _all: true },
      _max: { createdAt: true },
      orderBy,
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    });
    const placeIds = groups.map((group) => group.placeCacheId);
    const [places, reports] = await Promise.all([
      this.prisma.placeCache.findMany({
        where: { id: { in: placeIds } },
        select: {
          id: true,
          googlePlaceId: true,
          name: true,
          formattedAddress: true,
          businessStatus: true,
          cacheStatus: true,
          lastUpdated: true,
        },
      }),
      this.prisma.placeClosureReport.findMany({
        where: { ...where, placeCacheId: { in: placeIds } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: {
          id: true,
          placeCacheId: true,
          reason: true,
          comment: true,
          status: true,
          createdAt: true,
          reporter: { select: userSummarySelect },
        },
      }),
    ]);
    const placeMap = new Map(places.map((place) => [place.id, place]));

    return {
      data: groups.map((group) => {
        const related = reports.filter((report) => report.placeCacheId === group.placeCacheId);
        const reasonCounts = {
          [ClosureReportReason.CLOSED_TEMPORARILY]: related.filter(
            (report) => report.reason === ClosureReportReason.CLOSED_TEMPORARILY,
          ).length,
          [ClosureReportReason.CLOSED_PERMANENTLY]: related.filter(
            (report) => report.reason === ClosureReportReason.CLOSED_PERMANENTLY,
          ).length,
        };
        return {
          place: placeMap.get(group.placeCacheId) ?? null,
          reportCount: group._count._all,
          reasonCounts,
          latestReport: related[0] ?? null,
          latestReportedAt: group._max.createdAt,
        };
      }),
      meta: {
        total: allGroups.length,
        page: query.page,
        limit: query.limit,
        totalPages: Math.ceil(allGroups.length / query.limit),
      },
    };
  }

  async getClosureReport(reportId: number) {
    const report = await this.prisma.placeClosureReport.findUnique({
      where: { id: reportId },
      include: {
        reporter: { select: userSummarySelect },
        resolvedBy: { select: userSummarySelect },
        placeCache: {
          select: {
            id: true,
            googlePlaceId: true,
            name: true,
            formattedAddress: true,
            businessStatus: true,
            cacheStatus: true,
            lastUpdated: true,
          },
        },
      },
    });
    if (!report) throw new NotFoundException('Closure report not found');

    const [relatedReports, history] = await Promise.all([
      this.prisma.placeClosureReport.findMany({
        where: { placeCacheId: report.placeCacheId },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        include: {
          reporter: { select: userSummarySelect },
          resolvedBy: { select: userSummarySelect },
        },
      }),
      this.prisma.adminAuditLog.findMany({
        where: { targetType: 'PLACE_CACHE', targetId: String(report.placeCacheId) },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        include: { admin: { select: userSummarySelect } },
      }),
    ]);
    return { report, relatedReports, moderationHistory: history };
  }

  async resolveClosureReport(
    admin: AuthenticatedUser,
    reportId: number,
    dto: ResolveClosureReportDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const report = await tx.placeClosureReport.findUnique({
        where: { id: reportId },
        include: {
          placeCache: {
            select: { id: true, googlePlaceId: true, name: true, businessStatus: true },
          },
        },
      });
      if (!report) throw new NotFoundException('Closure report not found');
      if (report.status !== ClosureReportStatus.PENDING) {
        throw new ConflictException('Closure report has already been processed');
      }

      const nextBusinessStatus = this.businessStatusForDecision(dto.decision);
      if (
        nextBusinessStatus === BusinessStatus.CLOSED_TEMPORARILY &&
        report.placeCache.businessStatus === BusinessStatus.CLOSED_PERMANENTLY
      ) {
        throw new BadRequestException(
          'A permanently closed place cannot be downgraded to temporary',
        );
      }
      if (nextBusinessStatus) {
        await tx.placeCache.update({
          where: { id: report.placeCacheId },
          data: { businessStatus: nextBusinessStatus },
        });
      }

      const status =
        dto.decision === ClosureReportDecision.DISMISS
          ? ClosureReportStatus.DISMISSED
          : ClosureReportStatus.RESOLVED;
      const resolvedAt = new Date();
      const resolved = await tx.placeClosureReport.updateMany({
        where: { placeCacheId: report.placeCacheId, status: ClosureReportStatus.PENDING },
        data: {
          status,
          resolvedById: admin.id,
          resolutionNote: dto.resolutionNote,
          resolvedAt,
        },
      });
      if (resolved.count === 0) throw new ConflictException('Closure reports changed concurrently');

      await this.audit.record(tx, {
        adminId: admin.id,
        action: 'PLACE_CLOSURE_REPORTS_RESOLVED',
        targetType: 'PLACE_CACHE',
        targetId: report.placeCacheId,
        reason: dto.resolutionNote,
        beforeData: {
          businessStatus: report.placeCache.businessStatus,
          reportStatus: ClosureReportStatus.PENDING,
        },
        afterData: {
          businessStatus: nextBusinessStatus ?? report.placeCache.businessStatus,
          reportStatus: status,
          decision: dto.decision,
          resolvedReportCount: resolved.count,
        },
      });

      return {
        placeCacheId: report.placeCacheId,
        businessStatus: nextBusinessStatus ?? report.placeCache.businessStatus,
        reportStatus: status,
        resolvedReportCount: resolved.count,
        resolvedAt,
      };
    });
  }

  async captureRefreshSnapshot(googlePlaceId: string) {
    const place = await this.prisma.placeCache.findUnique({
      where: { googlePlaceId },
      select: {
        id: true,
        googlePlaceId: true,
        businessStatus: true,
        cacheStatus: true,
        lastUpdated: true,
      },
    });
    if (!place) throw new NotFoundException('Place cache not found');
    return {
      ...place,
      lastUpdated: place.lastUpdated?.toISOString() ?? null,
    };
  }

  async recordForceRefresh(
    admin: AuthenticatedUser,
    reason: string,
    before: Awaited<ReturnType<AdminPlacesService['captureRefreshSnapshot']>>,
  ): Promise<void> {
    const after = await this.captureRefreshSnapshot(before.googlePlaceId);
    await this.prisma.$transaction(async (tx) => {
      await this.audit.record(tx, {
        adminId: admin.id,
        action: 'PLACE_FORCE_REFRESHED',
        targetType: 'PLACE_CACHE',
        targetId: before.id,
        reason,
        beforeData: before,
        afterData: after,
      });
    });
  }

  private businessStatusForDecision(decision: ClosureReportDecision): BusinessStatus | null {
    if (decision === ClosureReportDecision.CLOSE_TEMPORARILY) {
      return BusinessStatus.CLOSED_TEMPORARILY;
    }
    if (decision === ClosureReportDecision.CLOSE_PERMANENTLY) {
      return BusinessStatus.CLOSED_PERMANENTLY;
    }
    return null;
  }

  private dateRange(from?: string, to?: string): Prisma.DateTimeFilter | undefined {
    if (!from && !to) return undefined;
    if (from && to && new Date(from) > new Date(to)) {
      throw new BadRequestException('from must be before or equal to to');
    }
    return {
      gte: from ? new Date(from) : undefined,
      lte: to ? new Date(to) : undefined,
    };
  }
}
