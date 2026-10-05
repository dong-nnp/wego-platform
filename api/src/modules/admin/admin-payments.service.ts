import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/types/jwt-payload.type';
import { PaymentsService } from '../payments/payments.service';
import { AdminAuditService } from './admin-audit.service';
import { ListAdminPaymentsQueryDto, SyncAdminPaymentDto } from './dto/admin-payment.dto';

@Injectable()
export class AdminPaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
    private readonly audit: AdminAuditService,
  ) {}

  async listPayments(query: ListAdminPaymentsQueryDto) {
    const search = query.search?.trim();
    const numericUserId = search && /^\d+$/.test(search) ? Number(search) : undefined;
    const where: Prisma.PaymentWhereInput = {
      status: query.status,
      createdAt: this.dateRange(query.from, query.to),
      OR: search
        ? [
            { transactionCode: { contains: search, mode: 'insensitive' } },
            { providerPaymentId: { contains: search, mode: 'insensitive' } },
            { user: { email: { contains: search, mode: 'insensitive' } } },
            ...(numericUserId && Number.isSafeInteger(numericUserId)
              ? [{ userId: numericUserId }]
              : []),
          ]
        : undefined,
    };
    const orderBy: Prisma.PaymentOrderByWithRelationInput[] = [
      { createdAt: query.sort === 'oldest' ? 'asc' : 'desc' },
      { id: query.sort === 'oldest' ? 'asc' : 'desc' },
    ];
    const [total, payments] = await this.prisma.$transaction([
      this.prisma.payment.count({ where }),
      this.prisma.payment.findMany({
        where,
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        orderBy,
        select: {
          id: true,
          amount: true,
          paymentMethod: true,
          status: true,
          transactionCode: true,
          providerPaymentId: true,
          createdAt: true,
          paidAt: true,
          expiresAt: true,
          user: { select: { id: true, fullName: true, email: true } },
          tripPackage: { select: { id: true, code: true, name: true, tripCount: true } },
        },
      }),
    ]);

    return {
      data: payments.map((payment) => ({
        ...payment,
        amount: payment.amount.toNumber(),
      })),
      meta: {
        total,
        page: query.page,
        limit: query.limit,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  async getPayment(paymentId: number) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        user: { select: { id: true, fullName: true, email: true, status: true } },
        tripPackage: true,
        tripQuotaLogs: {
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          include: {
            trip: { select: { id: true, title: true } },
          },
        },
      },
    });
    if (!payment) throw new NotFoundException('Payment not found');

    const auditLogs = await this.prisma.adminAuditLog.findMany({
      where: { targetType: 'PAYMENT', targetId: String(paymentId) },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: { admin: { select: { id: true, fullName: true, email: true } } },
    });

    return {
      ...payment,
      amount: payment.amount.toNumber(),
      tripPackage: { ...payment.tripPackage, price: payment.tripPackage.price.toNumber() },
      auditLogs,
    };
  }

  async syncPayment(admin: AuthenticatedUser, paymentId: number, dto: SyncAdminPaymentDto) {
    const before = await this.getAuditSnapshot(paymentId);
    let payment: Awaited<ReturnType<PaymentsService['syncPaymentForAdmin']>>;
    let after: Awaited<ReturnType<AdminPaymentsService['getAuditSnapshot']>>;
    try {
      payment = await this.payments.syncPaymentForAdmin(paymentId);
      after = await this.getAuditSnapshot(paymentId);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await this.recordSyncAudit(admin, paymentId, dto.reason, before, {
        syncSucceeded: false,
        error: message.slice(0, 500),
      });
      throw error;
    }
    await this.recordSyncAudit(admin, paymentId, dto.reason, before, {
      ...after,
      syncSucceeded: true,
    });
    return payment;
  }

  private async getAuditSnapshot(paymentId: number) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      select: {
        id: true,
        status: true,
        transactionCode: true,
        providerPaymentId: true,
        amount: true,
        note: true,
        paidAt: true,
        expiresAt: true,
        updatedAt: true,
      },
    });
    if (!payment) throw new NotFoundException('Payment not found');
    return {
      ...payment,
      amount: payment.amount.toNumber(),
      paidAt: payment.paidAt?.toISOString() ?? null,
      expiresAt: payment.expiresAt?.toISOString() ?? null,
      updatedAt: payment.updatedAt.toISOString(),
    };
  }

  private async recordSyncAudit(
    admin: AuthenticatedUser,
    paymentId: number,
    reason: string,
    beforeData: Awaited<ReturnType<AdminPaymentsService['getAuditSnapshot']>>,
    afterData: Prisma.InputJsonObject,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await this.audit.record(tx, {
        adminId: admin.id,
        action: 'PAYMENT_SYNCED',
        targetType: 'PAYMENT',
        targetId: paymentId,
        reason,
        beforeData,
        afterData,
      });
    });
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
