import { PaymentStatus, TripStatus, UserStatus } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { AdminDashboardService } from './admin-dashboard.service';

describe('AdminDashboardService', () => {
  it('returns only the five operational counters required by the MVP', async () => {
    const prisma = {
      contentReport: { count: jest.fn().mockResolvedValue(4) },
      placeClosureReport: { count: jest.fn().mockResolvedValue(3) },
      payment: { count: jest.fn().mockResolvedValue(2) },
      trip: { count: jest.fn().mockResolvedValue(1) },
      user: { count: jest.fn().mockResolvedValue(5) },
      $transaction: jest.fn((operations: Promise<unknown>[]) => Promise.all(operations)),
    };
    const service = new AdminDashboardService(prisma as unknown as PrismaService);

    await expect(service.getDashboard()).resolves.toEqual({
      pendingContentReports: 4,
      pendingClosureReports: 3,
      pendingPayments: 2,
      failedTripsLast24Hours: 1,
      bannedUsers: 5,
    });
    expect(prisma.payment.count).toHaveBeenCalledWith({
      where: {
        status: PaymentStatus.PENDING,
        OR: [
          expect.objectContaining({ expiresAt: expect.any(Object) }),
          { providerPaymentId: { not: null } },
        ],
      },
    });
    expect(prisma.trip.count).toHaveBeenCalledWith({
      where: {
        status: TripStatus.GENERATION_FAILED,
        updatedAt: { gte: expect.any(Date) },
      },
    });
    expect(prisma.user.count).toHaveBeenCalledWith({ where: { status: UserStatus.BANNED } });
  });
});
