import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { ListNotificationsQueryDto } from './dto/list-notifications-query.dto';
import {
  MarkAllNotificationsReadResponseDto,
  MarkNotificationReadResponseDto,
  NotificationListResponseDto,
  UnreadCountResponseDto,
} from './dto/notification-response.dto';

const notificationSelect = Prisma.validator<Prisma.NotificationSelect>()({
  id: true,
  userId: true,
  senderId: true,
  type: true,
  referenceType: true,
  referenceId: true,
  title: true,
  content: true,
  isRead: true,
  readAt: true,
  createdAt: true,
  sender: { select: { id: true, fullName: true, avatarUrl: true } },
});

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    userId: number,
    query: ListNotificationsQueryDto,
  ): Promise<NotificationListResponseDto> {
    const where: Prisma.NotificationWhereInput = {
      userId,
      ...(query.isRead === undefined ? {} : { isRead: query.isRead }),
    };

    const [notifications, unreadCount, total] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: query.limit,
        skip: query.offset,
        select: notificationSelect,
      }),
      this.prisma.notification.count({ where: { userId, isRead: false } }),
      this.prisma.notification.count({ where }),
    ]);

    return { data: notifications, unreadCount, total };
  }

  async markRead(userId: number, id: number): Promise<MarkNotificationReadResponseDto> {
    return this.prisma.$transaction(async (tx) => {
      const notification = await tx.notification.findFirst({
        where: { id, userId },
        select: { id: true, isRead: true, readAt: true },
      });
      if (!notification) {
        throw new NotFoundException('Notification not found');
      }

      if (notification.isRead && notification.readAt) {
        return {
          id: notification.id,
          isRead: true,
          readAt: notification.readAt,
        };
      }

      const readAt = new Date();
      const updated = await tx.notification.update({
        where: { id },
        data: { isRead: true, readAt },
        select: { id: true, isRead: true, readAt: true },
      });

      return { ...updated, readAt: updated.readAt ?? readAt };
    });
  }

  async markAllRead(userId: number): Promise<MarkAllNotificationsReadResponseDto> {
    const result = await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });

    return { updatedCount: result.count };
  }

  async getUnreadCount(userId: number): Promise<UnreadCountResponseDto> {
    const unreadCount = await this.prisma.notification.count({
      where: { userId, isRead: false },
    });

    return { unreadCount };
  }
}

