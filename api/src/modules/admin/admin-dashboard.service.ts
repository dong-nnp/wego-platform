import { Injectable } from '@nestjs/common';
import {
  ClosureReportStatus,
  ContentReportStatus,
  PaymentStatus,
  TripStatus,
  UserStatus,
} from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class AdminDashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getDashboard() {
    const now = new Date();
    const last24Hours = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const [
      pendingContentReports,
      pendingClosureReports,
      pendingPayments,
      failedTrips,
      bannedUsers,
    ] = await this.prisma.$transaction([
      this.prisma.contentReport.count({ where: { status: ContentReportStatus.PENDING } }),
      this.prisma.placeClosureReport.count({
        where: { status: ClosureReportStatus.PENDING },
      }),
      this.prisma.payment.count({
        where: {
          status: PaymentStatus.PENDING,
          OR: [{ expiresAt: { lte: now } }, { providerPaymentId: { not: null } }],
        },
      }),
      this.prisma.trip.count({
        where: { status: TripStatus.GENERATION_FAILED, updatedAt: { gte: last24Hours } },
      }),
      this.prisma.user.count({ where: { status: UserStatus.BANNED } }),
    ]);

    return {
      pendingContentReports,
      pendingClosureReports,
      pendingPayments,
      failedTripsLast24Hours: failedTrips,
      bannedUsers,
    };
  }
}
