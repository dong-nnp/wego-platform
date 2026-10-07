import { PaymentStatus, Role } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/types/jwt-payload.type';
import { PaymentsService } from '../payments/payments.service';
import { AdminAuditService } from './admin-audit.service';
import { AdminPaymentsService } from './admin-payments.service';

describe('AdminPaymentsService', () => {
  const admin: AuthenticatedUser = { id: 1, email: 'admin@example.com', role: Role.ADMIN };
  let service: AdminPaymentsService;
  let prisma: {
    payment: { count: jest.Mock; findMany: jest.Mock; findUnique: jest.Mock };
    adminAuditLog: { findMany: jest.Mock };
    $transaction: jest.Mock;
  };
  let payments: { syncPaymentForAdmin: jest.Mock };
  let audit: { record: jest.Mock };

  beforeEach(() => {
    prisma = {
      payment: { count: jest.fn(), findMany: jest.fn(), findUnique: jest.fn() },
      adminAuditLog: { findMany: jest.fn() },
      $transaction: jest.fn(async (input: unknown) => {
        if (typeof input === 'function') {
          return (input as (tx: typeof prisma) => unknown)(prisma);
        }
        return Promise.all(input as Promise<unknown>[]);
      }),
    };
    payments = { syncPaymentForAdmin: jest.fn() };
    audit = { record: jest.fn().mockResolvedValue(undefined) };
    service = new AdminPaymentsService(
      prisma as unknown as PrismaService,
      payments as unknown as PaymentsService,
      audit as unknown as AdminAuditService,
    );
  });

  it('lists payments with filters and pagination', async () => {
    prisma.payment.count.mockResolvedValue(1);
    prisma.payment.findMany.mockResolvedValue([
      {
        id: 7,
        amount: { toNumber: () => 39000 },
        paymentMethod: 'PAYOS',
        status: PaymentStatus.PENDING,
        transactionCode: '12345678901234',
        providerPaymentId: 'payos-link',
        createdAt: new Date('2026-10-02T00:00:00.000Z'),
        paidAt: null,
        expiresAt: new Date('2026-10-02T00:15:00.000Z'),
        user: { id: 2, fullName: 'User', email: 'user@example.com' },
        tripPackage: { id: 1, code: 'STARTER', name: 'Starter', tripCount: 3 },
      },
    ]);

    const result = await service.listPayments({
      page: 1,
      limit: 20,
      search: 'user@example.com',
      status: PaymentStatus.PENDING,
      sort: 'newest',
    });

    expect(result.meta).toEqual({ total: 1, page: 1, limit: 20, totalPages: 1 });
    expect(result.data[0]).toEqual(expect.objectContaining({ id: 7, amount: 39000 }));
  });

  it.each(['12345678901234', 'Nguyễn Văn An', 'USER@example.com', '2', 'payos-link'])(
    'searches only transaction codes, user names, and emails for %s',
    async (search) => {
      prisma.payment.count.mockResolvedValue(0);
      prisma.payment.findMany.mockResolvedValue([]);

      await service.listPayments({
        page: 2,
        limit: 10,
        search: `  ${search}  `,
        status: PaymentStatus.PENDING,
        sort: 'oldest',
        from: '2026-10-01T00:00:00.000Z',
        to: '2026-10-03T00:00:00.000Z',
      });

      const where = {
        status: PaymentStatus.PENDING,
        createdAt: {
          gte: new Date('2026-10-01T00:00:00.000Z'),
          lte: new Date('2026-10-03T00:00:00.000Z'),
        },
        OR: [
          { transactionCode: { contains: search, mode: 'insensitive' } },
          { user: { fullName: { contains: search, mode: 'insensitive' } } },
          { user: { email: { contains: search, mode: 'insensitive' } } },
        ],
      };
      expect(prisma.payment.count).toHaveBeenCalledWith({ where });
      expect(prisma.payment.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where,
          skip: 10,
          take: 10,
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        }),
      );
    },
  );

  it.each([undefined, '', '   '])('omits empty payment search: %s', async (search) => {
    prisma.payment.count.mockResolvedValue(0);
    prisma.payment.findMany.mockResolvedValue([]);

    await service.listPayments({ page: 1, limit: 20, search, sort: 'newest' });

    expect(prisma.payment.count).toHaveBeenCalledWith({
      where: expect.objectContaining({ OR: undefined }),
    });
  });

  it('syncs through PaymentsService and records the resulting state', async () => {
    const before = {
      id: 7,
      status: PaymentStatus.PENDING,
      transactionCode: '12345678901234',
      providerPaymentId: 'payos-link',
      amount: { toNumber: () => 39000 },
      note: null,
      paidAt: null,
      expiresAt: null,
      updatedAt: new Date('2026-10-02T00:00:00.000Z'),
    };
    prisma.payment.findUnique.mockResolvedValueOnce(before).mockResolvedValueOnce({
      ...before,
      status: PaymentStatus.SUCCESS,
      paidAt: new Date('2026-10-02T00:01:00.000Z'),
      updatedAt: new Date('2026-10-02T00:01:00.000Z'),
    });
    payments.syncPaymentForAdmin.mockResolvedValue({ id: 7, status: PaymentStatus.SUCCESS });

    await service.syncPayment(admin, 7, { reason: 'Manual reconciliation' });

    expect(payments.syncPaymentForAdmin).toHaveBeenCalledWith(7);
    expect(audit.record).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({
        adminId: admin.id,
        action: 'PAYMENT_SYNCED',
        targetType: 'PAYMENT',
        targetId: 7,
        reason: 'Manual reconciliation',
        afterData: expect.objectContaining({
          status: PaymentStatus.SUCCESS,
          syncSucceeded: true,
        }),
      }),
    );
  });

  it('audits a failed payOS reconciliation before surfacing the error', async () => {
    prisma.payment.findUnique.mockResolvedValue({
      id: 7,
      status: PaymentStatus.PENDING,
      transactionCode: '12345678901234',
      providerPaymentId: 'payos-link',
      amount: { toNumber: () => 39000 },
      note: null,
      paidAt: null,
      expiresAt: null,
      updatedAt: new Date('2026-10-02T00:00:00.000Z'),
    });
    payments.syncPaymentForAdmin.mockRejectedValue(new Error('payOS timeout'));

    await expect(
      service.syncPayment(admin, 7, { reason: 'Investigate pending payment' }),
    ).rejects.toThrow('payOS timeout');
    expect(audit.record).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({
        afterData: { syncSucceeded: false, error: 'payOS timeout' },
      }),
    );
  });
});
