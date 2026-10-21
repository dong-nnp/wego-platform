import { NotFoundException } from '@nestjs/common';
import { NotificationType, ReferenceType } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from './notifications.service';

const createdAt = new Date('2026-09-20T08:00:00.000Z');
const notification = {
  id: 10,
  userId: 1,
  senderId: 2,
  type: NotificationType.LIKE,
  referenceType: ReferenceType.POST,
  referenceId: 5,
  title: 'New like',
  content: 'Someone liked your post',
  isRead: false,
  readAt: null,
  createdAt,
  sender: { id: 2, fullName: 'Sender', avatarUrl: null },
};

describe('NotificationsService', () => {
  let service: NotificationsService;
  let prisma: {
    notification: {
      findMany: jest.Mock;
      findFirst: jest.Mock;
      count: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    $transaction: jest.Mock;
  };

  beforeEach(() => {
    prisma = {
      notification: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        count: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      $transaction: jest.fn(async (input: unknown) => {
        if (Array.isArray(input)) return Promise.all(input);
        return (input as (tx: typeof prisma) => unknown)(prisma);
      }),
    };
    service = new NotificationsService(prisma as unknown as PrismaService);
  });

  it('lists only the current user notifications and preserves an isRead=false filter', async () => {
    prisma.notification.findMany.mockResolvedValue([notification]);
    prisma.notification.count.mockResolvedValueOnce(3).mockResolvedValueOnce(8);

    await expect(service.list(1, { isRead: false, limit: 20, offset: 0 })).resolves.toEqual({
      data: [notification],
      unreadCount: 3,
      total: 8,
    });
    expect(prisma.notification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 1, isRead: false },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 20,
        skip: 0,
      }),
    );
    expect(prisma.notification.count).toHaveBeenNthCalledWith(1, {
      where: { userId: 1, isRead: false },
    });
  });

  it('supports notifications without a sender', async () => {
    const systemNotification = {
      ...notification,
      senderId: null,
      sender: null,
      type: NotificationType.SYSTEM,
      referenceType: null,
      referenceId: null,
    };
    prisma.notification.findMany.mockResolvedValue([systemNotification]);
    prisma.notification.count.mockResolvedValue(1);

    const result = await service.list(1, { limit: 20, offset: 0 });
    expect(result.data[0].sender).toBeNull();
  });

  it('marks an owned unread notification as read', async () => {
    prisma.notification.findFirst.mockResolvedValue({ id: 10, isRead: false, readAt: null });
    prisma.notification.update.mockImplementation(({ data }: { data: { readAt: Date } }) =>
      Promise.resolve({ id: 10, isRead: true, readAt: data.readAt }),
    );

    const result = await service.markRead(1, 10);
    expect(result).toMatchObject({ id: 10, isRead: true });
    expect(result.readAt).toBeInstanceOf(Date);
    expect(prisma.notification.findFirst).toHaveBeenCalledWith({
      where: { id: 10, userId: 1 },
      select: { id: true, isRead: true, readAt: true },
    });
  });

  it('returns an already-read notification without changing its original readAt', async () => {
    const readAt = new Date('2026-09-20T09:00:00.000Z');
    prisma.notification.findFirst.mockResolvedValue({ id: 10, isRead: true, readAt });

    await expect(service.markRead(1, 10)).resolves.toEqual({ id: 10, isRead: true, readAt });
    expect(prisma.notification.update).not.toHaveBeenCalled();
  });

  it('returns 404 instead of exposing another user notification', async () => {
    prisma.notification.findFirst.mockResolvedValue(null);
    await expect(service.markRead(1, 999)).rejects.toThrow(NotFoundException);
    expect(prisma.notification.update).not.toHaveBeenCalled();
  });

  it('marks only unread notifications of the current user and returns the affected count', async () => {
    prisma.notification.updateMany.mockResolvedValue({ count: 5 });

    await expect(service.markAllRead(1)).resolves.toEqual({ updatedCount: 5 });
    expect(prisma.notification.updateMany).toHaveBeenCalledWith({
      where: { userId: 1, isRead: false },
      data: { isRead: true, readAt: expect.any(Date) },
    });
  });

  it('queries only the unread count with isRead=false', async () => {
    prisma.notification.count.mockResolvedValue(4);

    await expect(service.getUnreadCount(1)).resolves.toEqual({ unreadCount: 4 });
    expect(prisma.notification.count).toHaveBeenCalledWith({
      where: { userId: 1, isRead: false },
    });
  });
});

