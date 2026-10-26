import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma, QuotaAction, Role, UserStatus } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/types/jwt-payload.type';
import { AdminAuditService } from './admin-audit.service';
import {
  AdjustUserCreditDto,
  ChangeUserStatusDto,
  ListAdminUsersQueryDto,
  ListQuotaLogsQueryDto,
} from './dto/admin-user.dto';

const adminUserBaseSelect = Prisma.validator<Prisma.UserSelect>()({
  id: true,
  fullName: true,
  email: true,
  avatarUrl: true,
  phoneNumber: true,
  dateOfBirth: true,
  gender: true,
  role: true,
  remainingTrips: true,
  isVerified: true,
  status: true,
  createdAt: true,
  updatedAt: true,
});

@Injectable()
export class AdminUsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AdminAuditService,
  ) {}

  async getMe(adminId: number) {
    const admin = await this.prisma.user.findFirst({
      where: { id: adminId, role: Role.ADMIN, status: UserStatus.ACTIVE },
      select: { id: true, fullName: true, email: true, role: true, status: true },
    });
    if (!admin) throw new UnauthorizedException('Invalid or expired admin session');
    return admin;
  }

  async listUsers(query: ListAdminUsersQueryDto) {
    const search = query.search || undefined;
    const where: Prisma.UserWhereInput = {
      status: query.status,
      role: query.role,
      OR: search
        ? [
            { email: { contains: search, mode: 'insensitive' } },
            { fullName: { contains: search, mode: 'insensitive' } },
          ]
        : undefined,
    };
    const skip = (query.page - 1) * query.limit;

    const [total, users] = await this.prisma.$transaction([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: this.userOrderBy(query.sort),
        select: {
          id: true,
          fullName: true,
          email: true,
          avatarUrl: true,
          role: true,
          status: true,
          isVerified: true,
          remainingTrips: true,
          createdAt: true,
          _count: { select: { trips: true, placeReviews: true, communityPosts: true } },
        },
      }),
    ]);

    return {
      data: users.map(({ _count, ...user }) => ({
        ...user,
        stats: {
          tripsCount: _count.trips,
          reviewsCount: _count.placeReviews,
          postsCount: _count.communityPosts,
        },
      })),
      meta: {
        total,
        page: query.page,
        limit: query.limit,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  async getUser(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        ...adminUserBaseSelect,
        _count: {
          select: { trips: true, placeReviews: true, communityPosts: true, payments: true },
        },
        payments: {
          take: 5,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: {
            id: true,
            amount: true,
            status: true,
            transactionCode: true,
            providerPaymentId: true,
            paidAt: true,
            createdAt: true,
            tripPackage: { select: { id: true, code: true, name: true, tripCount: true } },
          },
        },
        quotaLogs: {
          take: 5,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: {
            id: true,
            action: true,
            beforeTrips: true,
            changeTrips: true,
            afterTrips: true,
            description: true,
            createdAt: true,
          },
        },
      },
    });
    if (!user) throw new NotFoundException('User not found');

    const { _count, payments, quotaLogs, ...account } = user;
    return {
      ...account,
      stats: {
        tripsCount: _count.trips,
        reviewsCount: _count.placeReviews,
        postsCount: _count.communityPosts,
        paymentsCount: _count.payments,
      },
      recentPayments: payments.map((payment) => ({
        ...payment,
        amount: payment.amount.toNumber(),
      })),
      recentQuotaLogs: quotaLogs,
    };
  }

  async changeStatus(admin: AuthenticatedUser, userId: number, dto: ChangeUserStatusDto) {
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          fullName: true,
          email: true,
          role: true,
          status: true,
          authVersion: true,
        },
      });
      if (!current) throw new NotFoundException('User not found');
      this.assertMutableTarget(admin.id, current.id, current.role);
      if (current.status === UserStatus.DELETED) {
        throw new ConflictException('Deleted users cannot be restored or banned');
      }
      if (current.status === dto.status) {
        throw new ConflictException(`User is already ${dto.status}`);
      }

      const [updated] = await tx.user.updateManyAndReturn({
        where: { id: userId, status: current.status },
        data: {
          status: dto.status,
          authVersion: dto.status === UserStatus.BANNED ? { increment: 1 } : undefined,
        },
        select: {
          id: true,
          fullName: true,
          email: true,
          role: true,
          status: true,
          authVersion: true,
          updatedAt: true,
        },
      });
      if (!updated) throw new ConflictException('User status changed concurrently');

      if (dto.status === UserStatus.BANNED) {
        await tx.refreshToken.updateMany({
          where: { userId, revoked: false },
          data: { revoked: true },
        });
      }

      await this.audit.record(tx, {
        adminId: admin.id,
        action: 'USER_STATUS_CHANGED',
        targetType: 'USER',
        targetId: userId,
        reason: dto.reason,
        beforeData: { status: current.status, authVersion: current.authVersion },
        afterData: { status: updated.status, authVersion: updated.authVersion },
      });

      const { authVersion: _authVersion, ...response } = updated;
      return response;
    });
  }

  async adjustCredit(admin: AuthenticatedUser, userId: number, dto: AdjustUserCreditDto) {
    return this.prisma.$transaction(async (tx) => {
      const target = await tx.user.findUnique({
        where: { id: userId },
        select: { id: true, role: true },
      });
      if (!target) throw new NotFoundException('User not found');
      this.assertMutableTarget(admin.id, target.id, target.role);

      const [updated] = await tx.user.updateManyAndReturn({
        where: {
          id: userId,
          remainingTrips: dto.changeTrips < 0 ? { gte: -dto.changeTrips } : undefined,
        },
        data: { remainingTrips: { increment: dto.changeTrips } },
        select: { remainingTrips: true },
      });
      if (!updated) {
        throw new UnprocessableEntityException('Credit adjustment cannot make balance negative');
      }
      const beforeTrips = updated.remainingTrips - dto.changeTrips;

      const quotaLog = await tx.tripQuotaLog.create({
        data: {
          userId,
          action: QuotaAction.ADMIN_ADJUST,
          beforeTrips,
          changeTrips: dto.changeTrips,
          afterTrips: updated.remainingTrips,
          description: dto.reason,
        },
        select: {
          id: true,
          action: true,
          beforeTrips: true,
          changeTrips: true,
          afterTrips: true,
          description: true,
          createdAt: true,
        },
      });

      await this.audit.record(tx, {
        adminId: admin.id,
        action: 'USER_CREDIT_ADJUSTED',
        targetType: 'USER',
        targetId: userId,
        reason: dto.reason,
        beforeData: { remainingTrips: beforeTrips },
        afterData: { remainingTrips: updated.remainingTrips, quotaLogId: quotaLog.id },
      });

      return {
        beforeTrips,
        changeTrips: dto.changeTrips,
        afterTrips: updated.remainingTrips,
        quotaLog,
      };
    });
  }

  async listQuotaLogs(userId: number, query: ListQuotaLogsQueryDto) {
    const exists = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!exists) throw new NotFoundException('User not found');

    const createdAt = this.dateRange(query.from, query.to);
    const where: Prisma.TripQuotaLogWhereInput = { userId, action: query.action, createdAt };
    const skip = (query.page - 1) * query.limit;
    const [total, data] = await this.prisma.$transaction([
      this.prisma.tripQuotaLog.count({ where }),
      this.prisma.tripQuotaLog.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: {
          id: true,
          action: true,
          beforeTrips: true,
          changeTrips: true,
          afterTrips: true,
          description: true,
          createdAt: true,
          payment: {
            select: {
              id: true,
              transactionCode: true,
              status: true,
              amount: true,
            },
          },
          trip: { select: { id: true, title: true, status: true } },
        },
      }),
    ]);

    return {
      data: data.map((log) => ({
        ...log,
        payment: log.payment ? { ...log.payment, amount: log.payment.amount.toNumber() } : null,
      })),
      meta: {
        total,
        page: query.page,
        limit: query.limit,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  private assertMutableTarget(adminId: number, targetId: number, targetRole: Role): void {
    if (adminId === targetId) {
      throw new ForbiddenException('Administrators cannot modify their own account');
    }
    if (targetRole === Role.ADMIN) {
      throw new ForbiddenException('Administrators cannot modify another administrator');
    }
  }

  private userOrderBy(sort: ListAdminUsersQueryDto['sort']): Prisma.UserOrderByWithRelationInput[] {
    switch (sort) {
      case 'oldest':
        return [{ createdAt: 'asc' }, { id: 'asc' }];
      case 'name_asc':
        return [{ fullName: 'asc' }, { id: 'asc' }];
      case 'name_desc':
        return [{ fullName: 'desc' }, { id: 'desc' }];
      case 'newest':
        return [{ createdAt: 'desc' }, { id: 'desc' }];
    }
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
