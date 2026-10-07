import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { ListAuditLogsQueryDto } from './dto/list-audit-logs-query.dto';

export interface CreateAdminAuditLogInput {
  adminId: number;
  action: string;
  targetType: string;
  targetId: string | number;
  reason: string;
  beforeData?: Prisma.InputJsonValue;
  afterData?: Prisma.InputJsonValue;
}

@Injectable()
export class AdminAuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(tx: Prisma.TransactionClient, input: CreateAdminAuditLogInput): Promise<void> {
    await tx.adminAuditLog.create({
      data: {
        adminId: input.adminId,
        action: input.action,
        targetType: input.targetType,
        targetId: String(input.targetId),
        reason: input.reason,
        beforeData: input.beforeData,
        afterData: input.afterData,
      },
    });
  }

  async list(query: ListAuditLogsQueryDto) {
    const createdAt = this.dateRange(query.from, query.to);
    const search = query.search?.trim();
    const where: Prisma.AdminAuditLogWhereInput = {
      adminId: query.adminId,
      action: query.action,
      targetType: query.targetType,
      targetId: query.targetId,
      createdAt,
      admin: search
        ? {
            OR: [
              { fullName: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
            ],
          }
        : undefined,
    };
    const skip = (query.page - 1) * query.limit;

    const [total, data] = await this.prisma.$transaction([
      this.prisma.adminAuditLog.count({ where }),
      this.prisma.adminAuditLog.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: {
          id: true,
          action: true,
          targetType: true,
          targetId: true,
          reason: true,
          beforeData: true,
          afterData: true,
          createdAt: true,
          admin: { select: { id: true, fullName: true, email: true } },
        },
      }),
    ]);

    return {
      data,
      meta: {
        total,
        page: query.page,
        limit: query.limit,
        totalPages: Math.ceil(total / query.limit),
      },
    };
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
