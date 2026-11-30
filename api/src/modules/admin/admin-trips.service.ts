import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import type { ListAdminTripsQueryDto } from './dto/admin-trip.dto';

@Injectable()
export class AdminTripsService {
  constructor(private readonly prisma: PrismaService) {}

  async listTrips(query: ListAdminTripsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Prisma.TripWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.search
        ? {
            OR: [
              { title: { contains: query.search, mode: 'insensitive' } },
              { user: { fullName: { contains: query.search, mode: 'insensitive' } } },
              { user: { email: { contains: query.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const orderBy: Prisma.TripOrderByWithRelationInput =
      query.sort === 'oldest' ? { createdAt: 'asc' } : { createdAt: 'desc' };

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.trip.count({ where }),
      this.prisma.trip.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          title: true,
          status: true,
          visibility: true,
          numberOfPeople: true,
          estimatedCost: true,
          usedAIEditCount: true,
          createdAt: true,
          user: {
            select: {
              id: true,
              fullName: true,
              email: true,
            },
          },
          _count: {
            select: {
              days: true,
              places: true,
            },
          },
        },
      }),
    ]);

    return {
      data: rows.map((row) => ({
        id: row.id,
        title: row.title,
        status: row.status,
        visibility: row.visibility,
        numberOfPeople: row.numberOfPeople,
        estimatedCost: row.estimatedCost ? Number(row.estimatedCost) : null,
        usedAIEditCount: row.usedAIEditCount,
        daysCount: row._count.days,
        placesCount: row._count.places,
        createdAt: row.createdAt,
        user: row.user,
      })),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }
}
