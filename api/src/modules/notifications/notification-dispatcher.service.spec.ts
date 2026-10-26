jest.mock('@nestjs/schedule', () => ({ Cron: () => () => {} }));

import { NotificationType, ReferenceType } from '@prisma/client';
import {
  DispatchNotificationDto,
  NotificationDispatcherService,
} from './notification-dispatcher.service';

describe('NotificationDispatcherService', () => {
  let service: NotificationDispatcherService;
  let prisma: {
    $transaction: jest.Mock;
    $queryRaw: jest.Mock;
    notification: {
      create: jest.Mock;
      upsert: jest.Mock;
      findUnique: jest.Mock;
      findMany: jest.Mock;
      deleteMany: jest.Mock;
    };
    notificationOutbox: {
      upsert: jest.Mock;
      findMany: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
      deleteMany: jest.Mock;
    };
  };

  beforeEach(() => {
    prisma = {
      $transaction: jest.fn((cb) => cb(prisma)),
      $queryRaw: jest.fn(),
      notification: {
        create: jest.fn(),
        upsert: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        deleteMany: jest.fn(),
      },
      notificationOutbox: {
        upsert: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        deleteMany: jest.fn(),
      },
    };

    service = new NotificationDispatcherService(prisma as any);
  });

  describe('Self-notification Guard', () => {
    it('ignores notification when senderId === userId (self-notification)', async () => {
      const dto: DispatchNotificationDto = {
        userId: 10,
        senderId: 10,
        type: NotificationType.LIKE,
        referenceType: ReferenceType.POST,
        referenceId: 55,
        title: 'Like',
        content: 'Bạn đã thích bài viết của chính mình',
        eventKey: 'LIKE:55:10',
      };

      const result = await service.dispatch(dto);

      expect(result).toBeNull();
      expect(prisma.notification.upsert).not.toHaveBeenCalled();
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it('proceeds when senderId is null (system notification)', async () => {
      const dto: DispatchNotificationDto = {
        userId: 10,
        senderId: null,
        type: NotificationType.SYSTEM,
        title: 'Chào mừng',
        content: 'Chào mừng đến với WeGo!',
        eventKey: 'WELCOME:10',
      };

      prisma.notification.upsert.mockResolvedValue({
        id: 1,
        userId: 10,
        eventKey: 'WELCOME:10',
      });

      const result = await service.dispatch(dto);

      expect(result).not.toBeNull();
      expect(prisma.notification.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { eventKey: 'WELCOME:10' },
        }),
      );
    });

    it('proceeds when senderId !== userId', async () => {
      const dto: DispatchNotificationDto = {
        userId: 10,
        senderId: 20,
        type: NotificationType.LIKE,
        referenceType: ReferenceType.POST,
        referenceId: 99,
        title: 'Lượt thích mới',
        content: 'User 20 đã thích bài viết của bạn',
        eventKey: 'LIKE:99:20',
      };

      prisma.notification.upsert.mockResolvedValue({
        id: 2,
        userId: 10,
        senderId: 20,
        eventKey: 'LIKE:99:20',
      });

      const result = await service.dispatch(dto);

      expect(result).not.toBeNull();
      expect(prisma.notification.upsert).toHaveBeenCalled();
    });
  });

  describe('Deduplication with eventKey & P2002 Race Condition Guard', () => {
    it('uses upsert with eventKey to guarantee atomicity', async () => {
      const dto: DispatchNotificationDto = {
        userId: 10,
        senderId: 5,
        type: NotificationType.COMMENT,
        referenceType: ReferenceType.POST,
        referenceId: 100,
        title: 'Bình luận mới',
        content: 'Nội dung bình luận',
        eventKey: 'COMMENT:100:5',
      };

      prisma.notification.upsert.mockResolvedValue({
        id: 3,
        userId: 10,
        eventKey: 'COMMENT:100:5',
      });

      const result = await service.dispatch(dto);

      expect(prisma.notification.upsert).toHaveBeenCalledWith({
        where: { eventKey: 'COMMENT:100:5' },
        create: expect.objectContaining({
          userId: 10,
          senderId: 5,
          eventKey: 'COMMENT:100:5',
          isRead: false,
        }),
        update: expect.objectContaining({
          title: 'Bình luận mới',
          content: 'Nội dung bình luận',
        }),
      });
      expect(result?.id).toBe(3);
    });

    it('absorbs P2002 unique constraint conflict without error and returns existing record', async () => {
      const dto: DispatchNotificationDto = {
        userId: 10,
        senderId: 5,
        type: NotificationType.LIKE,
        referenceType: ReferenceType.POST,
        referenceId: 100,
        title: 'Lượt thích',
        content: 'Đã thích bài viết',
        eventKey: 'LIKE:100:5',
      };

      const p2002Error = new Error('Unique constraint failed on eventKey');
      (p2002Error as any).code = 'P2002';

      prisma.notification.upsert.mockRejectedValue(p2002Error);
      prisma.notification.findUnique.mockResolvedValue({
        id: 4,
        userId: 10,
        eventKey: 'LIKE:100:5',
      });

      const result = await service.dispatch(dto);

      expect(result).toEqual({ id: 4, userId: 10, eventKey: 'LIKE:100:5' });
      expect(prisma.notification.findUnique).toHaveBeenCalledWith({
        where: { eventKey: 'LIKE:100:5' },
      });
    });

    it('simulates 20 concurrent requests with same eventKey safely', async () => {
      const dto: DispatchNotificationDto = {
        userId: 10,
        senderId: 5,
        type: NotificationType.LIKE,
        referenceType: ReferenceType.POST,
        referenceId: 88,
        title: 'Like',
        content: 'Thích',
        eventKey: 'LIKE:88:5',
      };

      // 1st request succeeds with upsert, subsequent concurrent requests might encounter P2002 or upsert directly
      let callCount = 0;
      prisma.notification.upsert.mockImplementation(() => {
        callCount++;
        if (callCount > 1) {
          const err = new Error('Unique conflict');
          (err as any).code = 'P2002';
          return Promise.reject(err);
        }
        return Promise.resolve({ id: 50, eventKey: 'LIKE:88:5', userId: 10 });
      });
      prisma.notification.findUnique.mockResolvedValue({
        id: 50,
        eventKey: 'LIKE:88:5',
        userId: 10,
      });

      const promises = Array.from({ length: 20 }, () => service.dispatch(dto));
      const results = await Promise.all(promises);

      expect(results).toHaveLength(20);
      results.forEach((res) => {
        expect(res).not.toBeNull();
        expect(res?.id).toBe(50);
      });
    });
  });

  describe('Transactional Outbox', () => {
    it('enqueues critical events with status PENDING', async () => {
      prisma.notificationOutbox.upsert.mockResolvedValue({
        id: 1,
        eventKey: 'INVITE:12:34',
        eventType: 'TRIP_INVITE',
        status: 'PENDING',
      });

      const result = await service.enqueueOutbox({
        eventKey: 'INVITE:12:34',
        eventType: 'TRIP_INVITE',
        payload: {
          userId: 34,
          senderId: 12,
          type: NotificationType.INVITE,
          title: 'Lời mời chuyến đi',
          content: 'Bạn được mời tham gia chuyến đi Đà Lạt',
          eventKey: 'INVITE:12:34',
        },
      });

      expect(result.status).toBe('PENDING');
      expect(prisma.notificationOutbox.upsert).toHaveBeenCalledWith({
        where: { eventKey: 'INVITE:12:34' },
        create: expect.objectContaining({
          eventKey: 'INVITE:12:34',
          eventType: 'TRIP_INVITE',
          status: 'PENDING',
        }),
        update: {},
      });
    });

    it('processes a batch of pending outbox events using FOR UPDATE SKIP LOCKED and updates status to PROCESSED', async () => {
      prisma.$queryRaw.mockResolvedValue([
        {
          id: 101,
          eventKey: 'PAYMENT:999:SUCCESS',
          eventType: 'PAYMENT_SUCCESS',
          payload: {
            userId: 5,
            type: NotificationType.SYSTEM,
            title: 'Nạp credit thành công',
            content: 'Bạn đã nhận được 10 credits',
            eventKey: 'PAYMENT:999:SUCCESS',
          },
          retryCount: 0,
          claimToken: 'worker-token-1',
        },
      ]);
      prisma.notification.upsert.mockResolvedValue({ id: 10 });
      prisma.notificationOutbox.updateMany.mockResolvedValue({ count: 1 });

      const batchResult = await service.processOutboxBatch(10);

      expect(batchResult).toEqual({ processed: 1, failed: 0 });
      expect(prisma.notificationOutbox.updateMany).toHaveBeenCalledWith({
        where: { id: 101, claimToken: 'worker-token-1', status: 'PROCESSING' },
        data: expect.objectContaining({ status: 'PROCESSED' }),
      });
    });

    it('isolates error when one outbox item fails, allowing valid items in the same batch to succeed', async () => {
      prisma.$queryRaw.mockResolvedValue([
        {
          id: 201,
          eventKey: 'BAD_PAYLOAD:1',
          eventType: 'CORRUPTED',
          payload: { userId: 99, eventKey: 'BAD_PAYLOAD:1' },
          retryCount: 0,
          claimToken: 'worker-token-2',
        },
        {
          id: 202,
          eventKey: 'VALID_PAYLOAD:2',
          eventType: 'TRIP_INVITE',
          payload: {
            userId: 7,
            senderId: 3,
            type: NotificationType.INVITE,
            title: 'Hợp lệ',
            content: 'Chuyến đi',
            eventKey: 'VALID_PAYLOAD:2',
          },
          retryCount: 0,
          claimToken: 'worker-token-2',
        },
      ]);

      // 201 throws in transaction
      prisma.notification.upsert
        .mockRejectedValueOnce(new Error('Invalid payload userId'))
        .mockResolvedValueOnce({ id: 55, eventKey: 'VALID_PAYLOAD:2' });

      prisma.notificationOutbox.updateMany.mockResolvedValue({ count: 1 });

      const batchResult = await service.processOutboxBatch(10);

      expect(batchResult).toEqual({ processed: 1, failed: 1 });
      // Item 201 was updated with retryCount increment and lastError guarded by claimToken
      expect(prisma.notificationOutbox.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 201, claimToken: 'worker-token-2', status: 'PROCESSING' },
          data: expect.objectContaining({
            status: 'PENDING',
            retryCount: { increment: 1 },
          }),
        }),
      );
      // Item 202 succeeded as PROCESSED guarded by claimToken
      expect(prisma.notificationOutbox.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 202, claimToken: 'worker-token-2', status: 'PROCESSING' },
          data: expect.objectContaining({
            status: 'PROCESSED',
          }),
        }),
      );
    });

    it('gracefully handles expired lease when event is reclaimed by another worker (claimToken mismatch)', async () => {
      prisma.$queryRaw.mockResolvedValue([
        {
          id: 301,
          eventKey: 'SLOW_EVENT:1',
          eventType: 'TRIP_INVITE',
          payload: {
            userId: 9,
            senderId: 2,
            type: NotificationType.INVITE,
            title: 'Chậm',
            content: 'Lời mời',
            eventKey: 'SLOW_EVENT:1',
          },
          retryCount: 0,
          claimToken: 'old-worker-token',
        },
      ]);

      prisma.notification.upsert.mockResolvedValue({ id: 301 });
      // Reclaimed by new worker, so updateMany returns count: 0
      prisma.notificationOutbox.updateMany.mockResolvedValue({ count: 0 });

      const batchResult = await service.processOutboxBatch(10);

      expect(batchResult).toEqual({ processed: 0, failed: 1 });
      expect(prisma.notificationOutbox.updateMany).toHaveBeenCalledWith({
        where: { id: 301, claimToken: 'old-worker-token', status: 'PROCESSING' },
        data: expect.objectContaining({ status: 'PROCESSED' }),
      });
    });

    it('skips retention cleanup if another replica already holds the PostgreSQL advisory xact lock', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ acquired: false }]);

      const result = await service.handleRetentionCleanup();

      expect(result).toEqual({ deletedNotifications: 0, deletedOutbox: 0 });
      expect(prisma.notification.findMany).not.toHaveBeenCalled();
      expect(prisma.notification.deleteMany).not.toHaveBeenCalled();
    });

    it('cleans up old read/unread notifications and processed outbox records when advisory xact lock acquired', async () => {
      // 1. Acquire transaction-level lock
      prisma.$queryRaw.mockResolvedValueOnce([{ acquired: true }]); // pg_try_advisory_xact_lock

      prisma.notification.findMany
        .mockResolvedValueOnce([{ id: 1 }, { id: 2 }]) // read > 30 days
        .mockResolvedValueOnce([{ id: 3 }]); // unread > 60 days
      prisma.notification.deleteMany
        .mockResolvedValueOnce({ count: 2 })
        .mockResolvedValueOnce({ count: 1 });

      prisma.notificationOutbox.findMany.mockResolvedValueOnce([{ id: 10 }]); // outbox > 14 days
      prisma.notificationOutbox.deleteMany.mockResolvedValueOnce({ count: 1 });

      const result = await service.handleRetentionCleanup();

      expect(result).toEqual({ deletedNotifications: 3, deletedOutbox: 1 });
      expect(prisma.notification.deleteMany).toHaveBeenCalledTimes(2);
      expect(prisma.notificationOutbox.deleteMany).toHaveBeenCalledTimes(1);
    });
  });
});
