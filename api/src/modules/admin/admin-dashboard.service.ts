import { BadRequestException, Injectable } from '@nestjs/common';
import {
  ClosureReportStatus,
  ContentReportStatus,
  MessageSender,
  PaymentStatus,
  Prisma,
  Role,
  TripStatus,
  UserStatus,
} from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import type { AdminDashboardTractionQueryDto } from './dto/admin-dashboard-traction.dto';

export interface TractionTrendPoint {
  label: string;
  newUsers: number;
  tripsCreated: number;
  successfulPayments: number;
  revenueVnd: number;
}

export interface AdminTractionMetrics {
  range: { from: string | null; to: string | null; granularity: 'day' | 'week' };
  activation: {
    totalAccounts: number;
    verifiedAccounts: number;
    activatedUsers: number;
    returningUsers: number;
    activationRatePercent: number;
  };
  productUsage: {
    tripsCreated: number;
    aiMessages: number;
    communityPosts: number;
    placeReviews: number;
  };
  conversion: {
    payingCustomers: number;
    successfulTransactions: number;
    totalRevenueVnd: number;
    conversionRatePercent: number;
    activationToConversionPercent: number;
  };
  trend: TractionTrendPoint[];
}

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function toVnDateKey(date: Date): string {
  const vn = new Date(date.getTime() + VN_OFFSET_MS);
  const y = vn.getUTCFullYear();
  const m = String(vn.getUTCMonth() + 1).padStart(2, '0');
  const d = String(vn.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getVnWeekStartKey(date: Date): string {
  const vn = new Date(date.getTime() + VN_OFFSET_MS);
  const dayOfWeek = vn.getUTCDay(); // 0 = Sun, 1 = Mon ...
  const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
  const monday = new Date(vn.getTime() - diffToMonday * DAY_MS);
  const y = monday.getUTCFullYear();
  const m = String(monday.getUTCMonth() + 1).padStart(2, '0');
  const d = String(monday.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatBucketLabel(isoKey: string, granularity: 'day' | 'week'): string {
  const [, month, day] = isoKey.split('-');
  return granularity === 'week' ? `Tuần ${day}/${month}` : `${day}/${month}`;
}

function parseVnRange(from?: string, to?: string): { fromDate?: Date; toDate?: Date } {
  const fromDate = from ? new Date(`${from.slice(0, 10)}T00:00:00.000+07:00`) : undefined;
  const toDate = to ? new Date(`${to.slice(0, 10)}T23:59:59.999+07:00`) : undefined;
  if (fromDate && Number.isNaN(fromDate.getTime())) {
    throw new BadRequestException('Invalid from date');
  }
  if (toDate && Number.isNaN(toDate.getTime())) {
    throw new BadRequestException('Invalid to date');
  }
  if (fromDate && toDate && fromDate.getTime() > toDate.getTime()) {
    throw new BadRequestException('Start date must be before or equal to end date');
  }
  return { fromDate, toDate };
}

@Injectable()
export class AdminDashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getDashboard() {
    const now = new Date();
    const last24Hours = new Date(now.getTime() - DAY_MS);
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

  /**
   * Computes product traction & funnel metrics (Activation -> Usage -> Conversion)
   * for customer acquisition reporting and evidence.
   */
  async getTractionMetrics(query: AdminDashboardTractionQueryDto): Promise<AdminTractionMetrics> {
    const { fromDate, toDate } = parseVnRange(query.from, query.to);
    const createdAtFilter: Prisma.DateTimeFilter | undefined =
      fromDate || toDate
        ? {
            ...(fromDate ? { gte: fromDate } : {}),
            ...(toDate ? { lte: toDate } : {}),
          }
        : undefined;

    const paymentWhere: Prisma.PaymentWhereInput = {
      status: PaymentStatus.SUCCESS,
      ...(createdAtFilter
        ? {
            OR: [{ paidAt: createdAtFilter }, { paidAt: null, createdAt: createdAtFilter }],
          }
        : {}),
    };

    // Trend chart window: use selected range or default to last 35 days (5-week campaign).
    const trendEnd = toDate ?? new Date();
    const trendStart = fromDate ?? new Date(trendEnd.getTime() - 34 * DAY_MS);
    const spanDays = Math.max(1, Math.ceil((trendEnd.getTime() - trendStart.getTime()) / DAY_MS));
    const granularity: 'day' | 'week' = spanDays <= 14 ? 'day' : 'week';
    const trendDateFilter: Prisma.DateTimeFilter = { gte: trendStart, lte: trendEnd };

    const [
      totalAccounts,
      verifiedAccounts,
      tripsByUser,
      aiMessages,
      communityPosts,
      placeReviews,
      paymentStats,
      trendUsers,
      trendTrips,
      trendPayments,
    ] = await Promise.all([
      this.prisma.user.count({
        where: {
          role: Role.USER,
          status: { not: UserStatus.DELETED },
          ...(createdAtFilter ? { createdAt: createdAtFilter } : {}),
        },
      }),
      this.prisma.user.count({
        where: {
          role: Role.USER,
          status: { not: UserStatus.DELETED },
          isVerified: true,
          ...(createdAtFilter ? { createdAt: createdAtFilter } : {}),
        },
      }),
      this.prisma.trip.groupBy({
        by: ['userId'],
        where: {
          status: { not: TripStatus.GENERATION_FAILED },
          user: {
            role: Role.USER,
            status: { not: UserStatus.DELETED },
            ...(createdAtFilter ? { createdAt: createdAtFilter } : {}),
          },
          ...(createdAtFilter ? { createdAt: createdAtFilter } : {}),
        },
        _count: { id: true },
      }),
      this.prisma.message.count({
        where: {
          sender: MessageSender.USER,
          ...(createdAtFilter ? { createdAt: createdAtFilter } : {}),
        },
      }),
      this.prisma.communityPost.count({
        where: createdAtFilter ? { createdAt: createdAtFilter } : undefined,
      }),
      this.prisma.placeReview.count({
        where: createdAtFilter ? { createdAt: createdAtFilter } : undefined,
      }),
      this.prisma.payment.groupBy({
        by: ['userId'],
        where: paymentWhere,
        _count: { id: true },
        _sum: { amount: true },
      }),
      this.prisma.user.findMany({
        where: { role: Role.USER, status: { not: UserStatus.DELETED }, createdAt: trendDateFilter },
        select: { createdAt: true },
      }),
      this.prisma.trip.findMany({
        where: {
          status: { not: TripStatus.GENERATION_FAILED },
          user: { role: Role.USER },
          createdAt: trendDateFilter,
        },
        select: { createdAt: true },
      }),
      this.prisma.payment.findMany({
        where: {
          status: PaymentStatus.SUCCESS,
          OR: [{ paidAt: trendDateFilter }, { paidAt: null, createdAt: trendDateFilter }],
        },
        select: { amount: true, paidAt: true, createdAt: true },
      }),
    ]);

    const activatedUsers = tripsByUser.length;
    const returningUsers = tripsByUser.filter((g) => g._count.id >= 2).length;
    const tripsCreated = tripsByUser.reduce((sum, g) => sum + g._count.id, 0);

    const payingCustomers = paymentStats.length;
    const successfulTransactions = paymentStats.reduce((sum, g) => sum + g._count.id, 0);
    const totalRevenueVnd = paymentStats.reduce((sum, g) => sum + Number(g._sum.amount ?? 0), 0);

    const roundPct = (num: number, den: number) =>
      den > 0 ? Math.round((num / den) * 1000) / 10 : 0;

    const trend = this.buildTrendBuckets(
      trendStart,
      trendEnd,
      granularity,
      trendUsers,
      trendTrips,
      trendPayments,
    );

    return {
      range: {
        from: query.from ?? null,
        to: query.to ?? null,
        granularity,
      },
      activation: {
        totalAccounts,
        verifiedAccounts,
        activatedUsers,
        returningUsers,
        activationRatePercent: roundPct(activatedUsers, totalAccounts),
      },
      productUsage: {
        tripsCreated,
        aiMessages,
        communityPosts,
        placeReviews,
      },
      conversion: {
        payingCustomers,
        successfulTransactions,
        totalRevenueVnd,
        conversionRatePercent: roundPct(payingCustomers, totalAccounts),
        activationToConversionPercent: roundPct(payingCustomers, activatedUsers),
      },
      trend,
    };
  }

  private buildTrendBuckets(
    start: Date,
    end: Date,
    granularity: 'day' | 'week',
    users: Array<{ createdAt: Date }>,
    trips: Array<{ createdAt: Date }>,
    payments: Array<{ amount: Prisma.Decimal; paidAt: Date | null; createdAt: Date }>,
  ): TractionTrendPoint[] {
    const getKey = granularity === 'week' ? getVnWeekStartKey : toVnDateKey;
    const buckets = new Map<string, TractionTrendPoint>();

    // Pre-populate buckets in chronological order so empty days/weeks still show.
    const stepMs = granularity === 'week' ? 7 * DAY_MS : DAY_MS;
    const cursorLimit = end.getTime();
    for (let ts = start.getTime(); ts <= cursorLimit; ts += stepMs) {
      const key = getKey(new Date(ts));
      if (!buckets.has(key)) {
        buckets.set(key, {
          label: formatBucketLabel(key, granularity),
          newUsers: 0,
          tripsCreated: 0,
          successfulPayments: 0,
          revenueVnd: 0,
        });
      }
      if (buckets.size >= 24) break;
    }

    const ensureBucket = (date: Date) => {
      const key = getKey(date);
      let entry = buckets.get(key);
      if (!entry) {
        entry = {
          label: formatBucketLabel(key, granularity),
          newUsers: 0,
          tripsCreated: 0,
          successfulPayments: 0,
          revenueVnd: 0,
        };
        buckets.set(key, entry);
      }
      return entry;
    };

    for (const u of users) ensureBucket(u.createdAt).newUsers += 1;
    for (const t of trips) ensureBucket(t.createdAt).tripsCreated += 1;
    for (const p of payments) {
      const entry = ensureBucket(p.paidAt ?? p.createdAt);
      entry.successfulPayments += 1;
      entry.revenueVnd += Number(p.amount);
    }

    return Array.from(buckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, point]) => point);
  }
}
