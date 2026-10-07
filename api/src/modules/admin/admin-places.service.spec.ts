import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  BusinessStatus,
  CacheStatus,
  ClosureReportReason,
  ClosureReportStatus,
  Role,
} from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/types/jwt-payload.type';
import { AdminAuditService } from './admin-audit.service';
import { AdminPlacesService } from './admin-places.service';
import { ClosureReportDecision } from './dto/admin-place.dto';

describe('AdminPlacesService', () => {
  const admin: AuthenticatedUser = { id: 1, email: 'admin@example.com', role: Role.ADMIN };
  let service: AdminPlacesService;
  let prisma: {
    placeCache: {
      count: jest.Mock;
      findMany: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
      updateManyAndReturn: jest.Mock;
    };
    placeReview: { aggregate: jest.Mock; count: jest.Mock };
    placeClosureReport: {
      create: jest.Mock;
      findUnique: jest.Mock;
      findMany: jest.Mock;
      groupBy: jest.Mock;
      updateMany: jest.Mock;
    };
    user: { findUnique: jest.Mock };
    tripPlace: { count: jest.Mock };
    favorite: { count: jest.Mock };
    adminAuditLog: { findMany: jest.Mock };
    $transaction: jest.Mock;
  };
  let audit: { record: jest.Mock };
  let config: { get: jest.Mock };

  beforeEach(() => {
    prisma = {
      placeCache: {
        count: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        updateManyAndReturn: jest.fn(),
      },
      placeReview: { aggregate: jest.fn(), count: jest.fn() },
      placeClosureReport: {
        create: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        groupBy: jest.fn(),
        updateMany: jest.fn(),
      },
      user: { findUnique: jest.fn() },
      tripPlace: { count: jest.fn() },
      favorite: { count: jest.fn() },
      adminAuditLog: { findMany: jest.fn() },
      $transaction: jest.fn(async (input: unknown) => {
        if (typeof input === 'function') {
          return (input as (tx: typeof prisma) => unknown)(prisma);
        }
        return Promise.all(input as Promise<unknown>[]);
      }),
    };
    audit = { record: jest.fn().mockResolvedValue(undefined) };
    config = { get: jest.fn().mockReturnValue(30) };
    service = new AdminPlacesService(
      prisma as unknown as PrismaService,
      audit as unknown as AdminAuditService,
      config as unknown as ConfigService,
    );
  });

  it.each(['Museum', 'Hanoi', 'google-10'])(
    'searches only place names and addresses for %s',
    async (search) => {
      prisma.placeCache.count.mockResolvedValue(0);
      prisma.placeCache.findMany.mockResolvedValue([]);

      await service.listPlaces({
        page: 2,
        limit: 10,
        search: `  ${search}  `,
        businessStatus: BusinessStatus.OPERATIONAL,
        isCurated: true,
        sort: 'updated_desc',
      });

      const where = {
        businessStatus: BusinessStatus.OPERATIONAL,
        isCurated: true,
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { formattedAddress: { contains: search, mode: 'insensitive' } },
        ],
      };
      expect(prisma.placeCache.count).toHaveBeenCalledWith({ where });
      expect(prisma.placeCache.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where, skip: 10, take: 10 }),
      );
    },
  );

  it.each(['Museum', 'Hanoi', 'REPORTER@example.com', 'google-10'])(
    'searches closure reports by place name, address, or reporter email for %s',
    async (search) => {
      const createdAt = new Date('2026-10-02T00:00:00.000Z');
      const latestReport = {
        id: 50,
        placeCacheId: 10,
        reason: ClosureReportReason.CLOSED_TEMPORARILY,
        createdAt,
        reporter: { id: 2, fullName: 'Reporter', email: 'reporter@example.com' },
      };
      prisma.placeClosureReport.groupBy.mockResolvedValueOnce([{ placeCacheId: 10 }]);
      prisma.placeClosureReport.groupBy.mockResolvedValueOnce([
        { placeCacheId: 10, _count: { _all: 1 }, _max: { createdAt } },
      ]);
      prisma.placeCache.findMany.mockResolvedValue([{ id: 10, name: 'Museum' }]);
      prisma.placeClosureReport.findMany.mockResolvedValue([latestReport]);

      const result = await service.listClosureReports({
        page: 2,
        limit: 10,
        search: `  ${search}  `,
        status: ClosureReportStatus.PENDING,
        reason: ClosureReportReason.CLOSED_TEMPORARILY,
        from: '2026-10-01T00:00:00.000Z',
        to: '2026-10-03T00:00:00.000Z',
        sort: 'most_reported',
      });

      const where = {
        status: ClosureReportStatus.PENDING,
        reason: ClosureReportReason.CLOSED_TEMPORARILY,
        createdAt: {
          gte: new Date('2026-10-01T00:00:00.000Z'),
          lte: new Date('2026-10-03T00:00:00.000Z'),
        },
        OR: [
          { placeCache: { name: { contains: search, mode: 'insensitive' } } },
          { placeCache: { formattedAddress: { contains: search, mode: 'insensitive' } } },
          { reporter: { email: { contains: search, mode: 'insensitive' } } },
        ],
      };
      expect(prisma.placeClosureReport.groupBy).toHaveBeenNthCalledWith(1, {
        by: ['placeCacheId'],
        where,
      });
      expect(prisma.placeClosureReport.groupBy).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({ where, skip: 10, take: 10 }),
      );
      expect(prisma.placeClosureReport.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { ...where, placeCacheId: { in: [10] } } }),
      );
      expect(result.meta).toEqual({ total: 1, page: 2, limit: 10, totalPages: 1 });
      expect(result.data[0]).toEqual(
        expect.objectContaining({
          reportCount: 1,
          reasonCounts: { CLOSED_TEMPORARILY: 1, CLOSED_PERMANENTLY: 0 },
          latestReport,
        }),
      );
    },
  );

  it.each([undefined, '', '   '])('omits empty place and closure search: %s', async (search) => {
    prisma.placeCache.count.mockResolvedValue(0);
    prisma.placeCache.findMany.mockResolvedValue([]);
    prisma.placeClosureReport.groupBy.mockResolvedValue([]);
    prisma.placeClosureReport.findMany.mockResolvedValue([]);

    await service.listPlaces({ page: 1, limit: 20, search, sort: 'updated_desc' });
    await service.listClosureReports({
      page: 1,
      limit: 20,
      search,
      status: ClosureReportStatus.PENDING,
      sort: 'most_reported',
    });

    expect(prisma.placeCache.count).toHaveBeenCalledWith({
      where: expect.objectContaining({ OR: undefined }),
    });
    expect(prisma.placeClosureReport.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ OR: undefined }) }),
    );
  });

  it('lists filtered places with standard pagination metadata', async () => {
    prisma.placeCache.count.mockResolvedValue(1);
    prisma.placeCache.findMany.mockResolvedValue([
      {
        id: 10,
        googlePlaceId: 'google-10',
        name: 'Museum',
        formattedAddress: 'Hanoi',
        businessStatus: BusinessStatus.OPERATIONAL,
        cacheStatus: CacheStatus.VALID,
        isCurated: true,
        lastUpdated: new Date('2026-10-01T00:00:00.000Z'),
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        _count: { photos: 3 },
      },
    ]);

    const result = await service.listPlaces({
      page: 1,
      limit: 20,
      search: 'museum',
      isCurated: true,
      sort: 'updated_desc',
    });

    expect(result.meta).toEqual({ total: 1, page: 1, limit: 20, totalPages: 1 });
    expect(result.data[0]).toEqual(expect.objectContaining({ id: 10, photoCount: 3 }));
    expect(prisma.placeCache.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 0, take: 20 }),
    );
  });

  it('changes curation and records the reason in the same transaction', async () => {
    prisma.placeCache.findUnique.mockResolvedValue({ id: 10, isCurated: false });
    prisma.placeCache.updateManyAndReturn.mockResolvedValue([
      { id: 10, googlePlaceId: 'google-10', name: 'Museum', isCurated: true },
    ]);

    await service.changeCuration(admin, 10, { isCurated: true, reason: 'Protect curated data' });

    expect(audit.record).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({
        adminId: admin.id,
        action: 'PLACE_CURATION_CHANGED',
        targetId: 10,
        reason: 'Protect curated data',
      }),
    );
  });

  it('accepts a closure report from an account old enough to be trusted', async () => {
    prisma.placeCache.findUnique.mockResolvedValue({
      id: 10,
      googlePlaceId: 'google-10',
      name: 'Museum',
    });
    prisma.user.findUnique.mockResolvedValue({
      id: 2,
      createdAt: new Date(Date.now() - 31 * 24 * 60 * 60 * 1000),
    });
    prisma.tripPlace.count.mockResolvedValue(0);
    prisma.placeReview.count.mockResolvedValue(0);
    prisma.favorite.count.mockResolvedValue(0);
    prisma.placeClosureReport.create.mockResolvedValue({ id: 50 });

    await service.createClosureReport(2, 'google-10', {
      reason: ClosureReportReason.CLOSED_TEMPORARILY,
      comment: 'Closed this week',
    });

    expect(prisma.placeClosureReport.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          reporterId: 2,
          placeCacheId: 10,
          reason: ClosureReportReason.CLOSED_TEMPORARILY,
        }),
      }),
    );
  });

  it('rejects an untrusted closure report from a new account', async () => {
    prisma.placeCache.findUnique.mockResolvedValue({
      id: 10,
      googlePlaceId: 'google-10',
      name: 'Museum',
    });
    prisma.user.findUnique.mockResolvedValue({ id: 2, createdAt: new Date() });
    prisma.tripPlace.count.mockResolvedValue(0);
    prisma.placeReview.count.mockResolvedValue(0);
    prisma.favorite.count.mockResolvedValue(0);

    await expect(
      service.createClosureReport(2, 'google-10', {
        reason: ClosureReportReason.CLOSED_PERMANENTLY,
      }),
    ).rejects.toThrow(ForbiddenException);
    expect(prisma.placeClosureReport.create).not.toHaveBeenCalled();
  });

  it('resolves every pending report and closes the place atomically', async () => {
    prisma.placeClosureReport.findUnique.mockResolvedValue({
      id: 50,
      placeCacheId: 10,
      status: ClosureReportStatus.PENDING,
      placeCache: {
        id: 10,
        googlePlaceId: 'google-10',
        name: 'Museum',
        businessStatus: BusinessStatus.OPERATIONAL,
      },
    });
    prisma.placeCache.update.mockResolvedValue({ id: 10 });
    prisma.placeClosureReport.updateMany.mockResolvedValue({ count: 3 });

    const result = await service.resolveClosureReport(admin, 50, {
      decision: ClosureReportDecision.CLOSE_PERMANENTLY,
      resolutionNote: 'Verified against official source',
    });

    expect(prisma.placeCache.update).toHaveBeenCalledWith({
      where: { id: 10 },
      data: { businessStatus: BusinessStatus.CLOSED_PERMANENTLY },
    });
    expect(result).toEqual(
      expect.objectContaining({
        businessStatus: BusinessStatus.CLOSED_PERMANENTLY,
        reportStatus: ClosureReportStatus.RESOLVED,
        resolvedReportCount: 3,
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({ action: 'PLACE_CLOSURE_REPORTS_RESOLVED' }),
    );
  });

  it('dismisses reports without changing the place business status', async () => {
    prisma.placeClosureReport.findUnique.mockResolvedValue({
      id: 50,
      placeCacheId: 10,
      status: ClosureReportStatus.PENDING,
      placeCache: {
        id: 10,
        googlePlaceId: 'google-10',
        name: 'Museum',
        businessStatus: BusinessStatus.OPERATIONAL,
      },
    });
    prisma.placeClosureReport.updateMany.mockResolvedValue({ count: 1 });

    await service.resolveClosureReport(admin, 50, {
      decision: ClosureReportDecision.DISMISS,
      resolutionNote: 'Place is still operating',
    });

    expect(prisma.placeCache.update).not.toHaveBeenCalled();
    expect(prisma.placeClosureReport.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: ClosureReportStatus.DISMISSED }),
      }),
    );
  });

  it('blocks attempts to downgrade a permanently closed place', async () => {
    prisma.placeClosureReport.findUnique.mockResolvedValue({
      id: 50,
      placeCacheId: 10,
      status: ClosureReportStatus.PENDING,
      placeCache: {
        id: 10,
        googlePlaceId: 'google-10',
        name: 'Museum',
        businessStatus: BusinessStatus.CLOSED_PERMANENTLY,
      },
    });

    await expect(
      service.resolveClosureReport(admin, 50, {
        decision: ClosureReportDecision.CLOSE_TEMPORARILY,
        resolutionNote: 'Temporary closure',
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
