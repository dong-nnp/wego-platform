import { ForbiddenException, UnprocessableEntityException } from '@nestjs/common';
import { QuotaAction, Role, UserStatus } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/types/jwt-payload.type';
import { AdminAuditService } from './admin-audit.service';
import { AdminUsersService } from './admin-users.service';

describe('AdminUsersService', () => {
  const admin: AuthenticatedUser = { id: 1, email: 'admin@example.com', role: Role.ADMIN };
  let service: AdminUsersService;
  let prisma: {
    user: {
      findFirst: jest.Mock;
      findUnique: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
      updateManyAndReturn: jest.Mock;
    };
    refreshToken: { updateMany: jest.Mock };
    tripQuotaLog: { create: jest.Mock; count: jest.Mock; findMany: jest.Mock };
    $transaction: jest.Mock;
  };
  let audit: { record: jest.Mock };

  beforeEach(() => {
    prisma = {
      user: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
        updateManyAndReturn: jest.fn(),
      },
      refreshToken: { updateMany: jest.fn() },
      tripQuotaLog: { create: jest.fn(), count: jest.fn(), findMany: jest.fn() },
      $transaction: jest.fn(async (input: unknown) => {
        if (typeof input === 'function') {
          return (input as (tx: typeof prisma) => unknown)(prisma);
        }
        return Promise.all(input as Promise<unknown>[]);
      }),
    };
    audit = { record: jest.fn().mockResolvedValue(undefined) };
    service = new AdminUsersService(
      prisma as unknown as PrismaService,
      audit as unknown as AdminAuditService,
    );
  });

  it('returns the minimum safe admin session payload', async () => {
    const session = {
      id: 1,
      fullName: 'Admin',
      email: 'admin@example.com',
      role: Role.ADMIN,
      status: UserStatus.ACTIVE,
    };
    prisma.user.findFirst.mockResolvedValue(session);

    await expect(service.getMe(1)).resolves.toEqual(session);
    expect(prisma.user.findFirst).toHaveBeenCalledWith({
      where: { id: 1, role: Role.ADMIN, status: UserStatus.ACTIVE },
      select: { id: true, fullName: true, email: true, role: true, status: true },
    });
  });

  it('maps user counts and returns standard pagination metadata', async () => {
    prisma.user.count.mockResolvedValue(1);
    prisma.user.findMany.mockResolvedValue([
      {
        id: 2,
        fullName: 'User',
        email: 'user@example.com',
        avatarUrl: 'https://res.cloudinary.com/wego/avatar.jpg',
        role: Role.USER,
        status: UserStatus.ACTIVE,
        isVerified: true,
        remainingTrips: 3,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        _count: { trips: 4, placeReviews: 5, communityPosts: 6 },
      },
    ]);

    const result = await service.listUsers({ page: 1, limit: 20, sort: 'newest' });

    expect(result.meta).toEqual({ total: 1, page: 1, limit: 20, totalPages: 1 });
    expect(result.data[0].stats).toEqual({ tripsCount: 4, reviewsCount: 5, postsCount: 6 });
    expect(result.data[0].avatarUrl).toBe('https://res.cloudinary.com/wego/avatar.jpg');
    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ select: expect.objectContaining({ avatarUrl: true }) }),
    );
  });

  it.each(['Nguyễn Văn An', 'USER@example.com'])(
    'keeps name and email search for %s',
    async (search) => {
      prisma.user.count.mockResolvedValue(0);
      prisma.user.findMany.mockResolvedValue([]);

      await service.listUsers({ page: 1, limit: 20, search, sort: 'newest' });

      const where = {
        OR: [
          { email: { contains: search, mode: 'insensitive' } },
          { fullName: { contains: search, mode: 'insensitive' } },
        ],
      };
      expect(prisma.user.count).toHaveBeenCalledWith({ where });
      expect(prisma.user.findMany).toHaveBeenCalledWith(expect.objectContaining({ where }));
    },
  );

  it('bans a user, revokes refresh tokens, and records the change atomically', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 2,
      fullName: 'User',
      email: 'user@example.com',
      role: Role.USER,
      status: UserStatus.ACTIVE,
      authVersion: 3,
    });
    prisma.user.updateManyAndReturn.mockResolvedValue([
      {
        id: 2,
        fullName: 'User',
        email: 'user@example.com',
        role: Role.USER,
        status: UserStatus.BANNED,
        authVersion: 4,
        updatedAt: new Date('2026-10-02T00:00:00.000Z'),
      },
    ]);

    await service.changeStatus(admin, 2, { status: UserStatus.BANNED, reason: 'Abuse' });

    expect(prisma.user.updateManyAndReturn).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 2, status: UserStatus.ACTIVE },
        data: { status: UserStatus.BANNED, authVersion: { increment: 1 } },
      }),
    );
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { userId: 2, revoked: false },
      data: { revoked: true },
    });
    expect(audit.record).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({
        adminId: 1,
        action: 'USER_STATUS_CHANGED',
        targetId: 2,
        reason: 'Abuse',
      }),
    );
  });

  it('does not let an administrator mutate another administrator', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 3,
      fullName: 'Other Admin',
      email: 'other@example.com',
      role: Role.ADMIN,
      status: UserStatus.ACTIVE,
      authVersion: 0,
    });

    await expect(
      service.changeStatus(admin, 3, { status: UserStatus.BANNED, reason: 'No' }),
    ).rejects.toThrow(ForbiddenException);
    expect(prisma.user.updateManyAndReturn).not.toHaveBeenCalled();
  });

  it('rejects a subtraction that would make the credit balance negative', async () => {
    prisma.user.findUnique.mockResolvedValueOnce({ id: 2, role: Role.USER });
    prisma.user.updateManyAndReturn.mockResolvedValue([]);

    await expect(
      service.adjustCredit(admin, 2, { changeTrips: -5, reason: 'Correction' }),
    ).rejects.toThrow(UnprocessableEntityException);
    expect(prisma.tripQuotaLog.create).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('updates credit and creates quota and audit logs in one transaction', async () => {
    prisma.user.findUnique.mockResolvedValueOnce({ id: 2, role: Role.USER });
    prisma.user.updateManyAndReturn.mockResolvedValue([{ remainingTrips: 7 }]);
    prisma.tripQuotaLog.create.mockResolvedValue({
      id: 10,
      action: QuotaAction.ADMIN_ADJUST,
      beforeTrips: 5,
      changeTrips: 2,
      afterTrips: 7,
      description: 'Support correction',
      createdAt: new Date('2026-10-02T00:00:00.000Z'),
    });

    await expect(
      service.adjustCredit(admin, 2, { changeTrips: 2, reason: 'Support correction' }),
    ).resolves.toEqual(expect.objectContaining({ beforeTrips: 5, changeTrips: 2, afterTrips: 7 }));
    expect(prisma.tripQuotaLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: 2,
          action: QuotaAction.ADMIN_ADJUST,
          beforeTrips: 5,
          changeTrips: 2,
          afterTrips: 7,
        }),
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({ action: 'USER_CREDIT_ADJUSTED', targetId: 2 }),
    );
  });
});
