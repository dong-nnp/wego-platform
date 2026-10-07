import { BadRequestException } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';
import { AdminAuditService } from './admin-audit.service';

describe('AdminAuditService', () => {
  let service: AdminAuditService;
  let prisma: {
    adminAuditLog: { count: jest.Mock; findMany: jest.Mock };
    $transaction: jest.Mock;
  };

  beforeEach(() => {
    prisma = {
      adminAuditLog: {
        count: jest.fn().mockResolvedValue(0),
        findMany: jest.fn().mockResolvedValue([]),
      },
      $transaction: jest.fn(async (input: Promise<unknown>[]) => Promise.all(input)),
    };
    service = new AdminAuditService(prisma as unknown as PrismaService);
  });

  it.each(['Nguyễn Văn An', 'ADMIN@example.com'])(
    'searches administrator names and emails while preserving other filters for %s',
    async (search) => {
      const log = {
        id: 7,
        admin: { id: 1, fullName: 'Nguyễn Văn An', email: 'admin@example.com' },
      };
      prisma.adminAuditLog.count.mockResolvedValue(11);
      prisma.adminAuditLog.findMany.mockResolvedValue([log]);

      const result = await service.list({
        page: 2,
        limit: 10,
        search: `  ${search}  `,
        adminId: 1,
        action: 'USER_STATUS_CHANGED',
        targetType: 'USER',
        targetId: '2',
        from: '2026-10-01T00:00:00.000Z',
        to: '2026-10-03T00:00:00.000Z',
      });

      const where = {
        adminId: 1,
        action: 'USER_STATUS_CHANGED',
        targetType: 'USER',
        targetId: '2',
        createdAt: {
          gte: new Date('2026-10-01T00:00:00.000Z'),
          lte: new Date('2026-10-03T00:00:00.000Z'),
        },
        admin: {
          OR: [
            { fullName: { contains: search, mode: 'insensitive' } },
            { email: { contains: search, mode: 'insensitive' } },
          ],
        },
      };
      expect(prisma.adminAuditLog.count).toHaveBeenCalledWith({ where });
      expect(prisma.adminAuditLog.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where,
          skip: 10,
          take: 10,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        }),
      );
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(result).toEqual({
        data: [log],
        meta: { total: 11, page: 2, limit: 10, totalPages: 2 },
      });
    },
  );

  it.each([undefined, '', '   '])('omits empty administrator search: %s', async (search) => {
    const result = await service.list({ page: 1, limit: 20, search });

    expect(prisma.adminAuditLog.count).toHaveBeenCalledWith({
      where: expect.objectContaining({ admin: undefined }),
    });
    expect(result.meta).toEqual({ total: 0, page: 1, limit: 20, totalPages: 0 });
  });

  it('rejects an inverted date range before querying', async () => {
    await expect(
      service.list({
        page: 1,
        limit: 20,
        search: 'Admin',
        from: '2026-10-03T00:00:00.000Z',
        to: '2026-10-01T00:00:00.000Z',
      }),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
