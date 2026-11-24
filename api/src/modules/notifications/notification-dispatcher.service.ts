import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Notification, NotificationOutbox, NotificationType, Prisma, ReferenceType } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';

export interface DispatchNotificationDto {
  userId: number; // Người nhận
  senderId?: number | null; // Người gửi / Tác nhân
  type: NotificationType; // LIKE, COMMENT, INVITE, SUGGESTION, SYSTEM
  referenceType?: ReferenceType | null; // POST, COMMENT, TRIP
  referenceId?: number | null;
  title: string;
  content: string;
  eventKey?: string; // Khóa duy nhất chống duplicate (ví dụ: LIKE:12:34, COMMENT:56, INVITE:78:90)
}

export interface EnqueueOutboxDto {
  eventKey: string;
  eventType: string; // ví dụ: "TRIP_INVITE", "PAYMENT_SUCCESS"
  payload: DispatchNotificationDto;
}

@Injectable()
export class NotificationDispatcherService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationDispatcherService.name);

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit(): Promise<void> {
    // Tự động quét dọn Outbox tồn đọng ngay khi server khởi động (phục hồi sau restart)
    try {
      await this.processOutboxBatch(25);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.debug(`[OutboxInit] Bỏ qua lỗi quét outbox lúc khởi động: ${msg}`);
    }
  }

  onModuleDestroy(): void {
    if (this.processingTimeout) {
      clearTimeout(this.processingTimeout);
      this.processingTimeout = null;
    }
  }

  /**
   * Tạo thông báo an toàn với các chốt chặn:
   * 1. Self-notification Guard: Bỏ qua nếu người gửi và người nhận là cùng một user
   * 2. DB Atomic Deduplication: Dùng unique eventKey và upsert / catch P2002 để chống race condition
   * 3. Hỗ trợ truyền transaction client `tx` để đảm bảo ACID với luồng nghiệp vụ
   */
  async dispatch(
    dto: DispatchNotificationDto,
    tx?: Prisma.TransactionClient,
  ): Promise<Notification | null> {
    // 1. Self-notification Guard: Không tự gửi thông báo cho chính mình
    if (dto.senderId != null && dto.senderId === dto.userId) {
      this.logger.debug(
        `[SelfGuard] Bỏ qua thông báo tự gửi: senderId=${dto.senderId}, userId=${dto.userId}, type=${dto.type}`,
      );
      return null;
    }

    const client = tx ?? this.prisma;

    // 2. Nếu có eventKey -> Dùng Atomic Upsert / P2002 Conflict Guard
    if (dto.eventKey) {
      try {
        const notification = await client.notification.upsert({
          where: { eventKey: dto.eventKey },
          create: {
            userId: dto.userId,
            senderId: dto.senderId ?? null,
            type: dto.type,
            referenceType: dto.referenceType ?? null,
            referenceId: dto.referenceId ?? null,
            title: dto.title,
            content: dto.content,
            eventKey: dto.eventKey,
            isRead: false,
          },
          update: {
            // Không đặt lại isRead = false đối với các hành động lặp lại (như Like -> Unlike -> Like)
            // để tránh quấy rầy người nhận bằng thông báo cũ
            title: dto.title,
            content: dto.content,
          },
        });

        return notification;
      } catch (err: unknown) {
        const prismaError = err as { code?: string; message?: string };
        if (prismaError?.code === 'P2002') {
          // Trùng lặp eventKey do race condition giữa các replica -> Hấp thụ an toàn, không nổ lỗi
          this.logger.debug(`[Deduplication] Bỏ qua eventKey trùng: ${dto.eventKey}`);
          return await client.notification.findUnique({
            where: { eventKey: dto.eventKey },
          });
        }
        this.logger.error(`[DispatchError] Lỗi khi tạo notification với eventKey ${dto.eventKey}:`, err);
        throw err;
      }
    }

    // 3. Nếu không có eventKey -> Tạo thông thường
    return client.notification.create({
      data: {
        userId: dto.userId,
        senderId: dto.senderId ?? null,
        type: dto.type,
        referenceType: dto.referenceType ?? null,
        referenceId: dto.referenceId ?? null,
        title: dto.title,
        content: dto.content,
        isRead: false,
      },
    });
  }

  private processingTimeout: NodeJS.Timeout | null = null;

  /**
   * Lên lịch kích hoạt xử lý Outbox tức thì sau khi có event mới.
   * Delay 1 giây để bảo đảm transaction nghiệp vụ cha đã commit xong vào DB.
   * Giúp thông báo được gửi đi gần như realtime mà không cần cron polling dồn dập vào DB.
   */
  public scheduleImmediateProcessing(delayMs = 1000): void {
    if (this.processingTimeout) return;
    this.processingTimeout = setTimeout(() => {
      this.processingTimeout = null;
      this.processOutboxBatch(25).catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.debug(`[OutboxTrigger] Lỗi khi xử lý outbox tức thì: ${msg}`);
      });
    }, delayMs);
    if (typeof this.processingTimeout.unref === 'function') {
      this.processingTimeout.unref();
    }
  }

  /**
   * Lưu sự kiện quan trọng (Trip Invite, Payment) vào Transactional Outbox.
   * Chạy cùng Transaction với thay đổi nghiệp vụ để bảo đảm 100% không mất dữ liệu.
   */
  async enqueueOutbox(
    dto: EnqueueOutboxDto,
    tx?: Prisma.TransactionClient,
  ): Promise<NotificationOutbox> {
    const client = tx ?? this.prisma;

    const outboxRecord = await client.notificationOutbox.upsert({
      where: { eventKey: dto.eventKey },
      create: {
        eventKey: dto.eventKey,
        eventType: dto.eventType,
        payload: dto.payload as unknown as Prisma.InputJsonValue,
        status: 'PENDING',
      },
      update: {},
    });

    // Kích hoạt xử lý tức thì thay vì phải chờ chu kỳ cron tiếp theo
    this.scheduleImmediateProcessing();

    return outboxRecord;
  }

  /**
   * Worker định kỳ quét và xử lý Outbox (Reconciliation Fallback).
   * Chạy mỗi 2 tiếng để dọn các event bị treo nếu server bị restart đột ngột.
   * Kết hợp với Event-Driven tức thì và onModuleInit, cron không cần chạy dày đặc,
   * cho phép Database Neon tự động ngủ (auto-suspend) liên tục khi không có người dùng.
   */
  @Cron('0 */2 * * *')
  async handleOutboxCron(): Promise<void> {
    try {
      await this.processOutboxBatch(25);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.debug(`[OutboxCron] Bỏ qua lỗi vòng lặp: ${msg}`);
    }
  }

  /**
   * 1. Claim batch nguyên tử bằng FOR UPDATE SKIP LOCKED & đánh dấu 'PROCESSING' với lease (claimedAt) và ownership token (claimToken)
   * 2. Xử lý TỪNG event bằng một Transaction riêng biệt (ngăn chặn lỗi của 1 event làm abort transaction của cả batch)
   * 3. Phục hồi an toàn các event bị treo nếu worker bị crash hoặc quá hạn lease (2 phút tính từ claimedAt)
   * 4. Token Ownership Guard: chỉ worker sở hữu đúng claimToken mới được commit PROCESSED hoặc FAILED, tránh race condition ghi đè
   */
  async processOutboxBatch(batchSize = 10): Promise<{ processed: number; failed: number }> {
    const startTime = Date.now();
    const claimToken = randomUUID();

    // 1. Claim batch nguyên tử (cấu hình maxWait & timeout để tránh nghẽn pool trên cloud DB)
    const claimed = await this.prisma.$transaction(
      async (tx) => {
        return tx.$queryRaw<
          Array<{
            id: number;
            eventKey: string;
            eventType: string;
            payload: unknown;
            retryCount: number;
            claimToken: string;
          }>
        >`
        WITH claim AS (
          SELECT id
          FROM "NotificationOutbox"
          WHERE status = 'PENDING'
             OR (status = 'PROCESSING' AND "claimedAt" < NOW() - INTERVAL '2 minutes')
          ORDER BY "createdAt" ASC
          LIMIT ${batchSize}
          FOR UPDATE SKIP LOCKED
        )
        UPDATE "NotificationOutbox" o
        SET status = 'PROCESSING',
            "claimedAt" = NOW(),
            "claimToken" = ${claimToken}
        FROM claim
        WHERE o.id = claim.id
        RETURNING o.id, o."eventKey", o."eventType", o.payload, o."retryCount", o."claimToken"
      `;
      },
      { maxWait: 10000, timeout: 15000 },
    );

    if (!claimed || claimed.length === 0) {
      return { processed: 0, failed: 0 };
    }

    let processed = 0;
    let failed = 0;

    // 2. Xử lý TỪNG item bằng dedicated transaction riêng biệt (cô lập hoàn toàn lỗi)
    for (const item of claimed) {
      try {
        await this.prisma.$transaction(
          async (itemTx) => {
            const payload = item.payload as DispatchNotificationDto;
            await this.dispatch(payload, itemTx);

            // Token ownership guard: Chỉ cập nhật nếu worker này vẫn sở hữu claimToken (tránh worker cũ ghi đè worker mới)
            const updateRes = await itemTx.notificationOutbox.updateMany({
              where: {
                id: item.id,
                claimToken: item.claimToken,
                status: 'PROCESSING',
              },
              data: {
                status: 'PROCESSED',
                processedAt: new Date(),
                lastError: null,
              },
            });

            if (updateRes.count !== 1) {
              // Ném lỗi để rollback toàn bộ itemTx (bao gồm cả dispatch notification vừa thực hiện)
              throw new Error('OUTBOX_LEASE_LOST');
            }
          },
          { maxWait: 5000, timeout: 10000 },
        );
        processed++;
      } catch (err: unknown) {
        failed++;
        const errorMessage = err instanceof Error ? err.message : String(err);

        if (errorMessage === 'OUTBOX_LEASE_LOST') {
          this.logger.warn(
            `[OutboxItemLost] Event ${item.id} (${item.eventKey}) đã bị worker khác reclaim do quá hạn lease, rollback transaction an toàn`,
          );
          continue;
        }

        this.logger.warn(
          `[OutboxItemError] Lỗi khi xử lý event ${item.id} (${item.eventKey}): ${errorMessage}`,
        );

        // Cập nhật trạng thái lỗi trên connection độc lập với token guard
        try {
          await this.prisma.notificationOutbox.updateMany({
            where: {
              id: item.id,
              claimToken: item.claimToken,
              status: 'PROCESSING',
            },
            data: {
              status: item.retryCount >= 2 ? 'FAILED' : 'PENDING',
              retryCount: { increment: 1 },
              lastError: errorMessage,
            },
          });
        } catch {
          // non-blocking
        }
      }
    }

    const elapsedMs = Date.now() - startTime;
    if (claimed.length > 0) {
      this.logger.debug(
        `[OutboxBatch] Đã xử lý ${processed} thành công, ${failed} lỗi trong ${elapsedMs}ms (workerToken: ${claimToken.slice(0, 8)})`,
      );
    }

    return { processed, failed };
  }

  /**
   * Dọn dẹp dữ liệu cũ định kỳ (chạy lúc 04:00 sáng Chủ Nhật giờ Việt Nam - Asia/Ho_Chi_Minh)
   * Sử dụng Transaction-level PostgreSQL Advisory Lock (pg_try_advisory_xact_lock) trong 1 Prisma transaction duy nhất:
   * 1. Tuyệt đối an toàn với connection pool: toàn bộ thao tác chạy trên cùng connection tx
   * 2. Tự động giải phóng khóa ngay khi transaction kết thúc (commit hoặc rollback), không phụ thuộc vào unlock thủ công
   */
  @Cron('0 4 * * 0', { timeZone: 'Asia/Ho_Chi_Minh' })
  async handleRetentionCleanup(): Promise<{ deletedNotifications: number; deletedOutbox: number }> {
    const ADVISORY_LOCK_ID = 847291;

    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const lockRes = await tx.$queryRaw<Array<{ acquired: boolean }>>`
            SELECT pg_try_advisory_xact_lock(${ADVISORY_LOCK_ID}) AS acquired;
          `;
          const lockAcquired = Boolean(lockRes?.[0]?.acquired);
          if (!lockAcquired) {
            this.logger.debug(
              '[RetentionCleanup] Khóa phân tán đang do replica khác nắm giữ, bỏ qua trên instance này.',
            );
            return { deletedNotifications: 0, deletedOutbox: 0 };
          }

          const now = Date.now();
          const thirtyDaysAgo = new Date(now - 30 * 24 * 60 * 60 * 1000);
          const sixtyDaysAgo = new Date(now - 60 * 24 * 60 * 60 * 1000);
          const fourteenDaysAgo = new Date(now - 14 * 24 * 60 * 60 * 1000);

          let deletedNotifications = 0;
          let deletedOutbox = 0;

          // 1. Xóa thông báo đã đọc > 30 ngày (batch 500)
          const readOldIds = await tx.notification.findMany({
            where: { isRead: true, readAt: { lt: thirtyDaysAgo } },
            select: { id: true },
            take: 500,
          });
          if (readOldIds.length > 0) {
            const res = await tx.notification.deleteMany({
              where: { id: { in: readOldIds.map((r) => r.id) } },
            });
            deletedNotifications += res.count;
          }

          // 2. Xóa thông báo chưa đọc > 60 ngày (batch 500)
          const unreadOldIds = await tx.notification.findMany({
            where: { isRead: false, createdAt: { lt: sixtyDaysAgo } },
            select: { id: true },
            take: 500,
          });
          if (unreadOldIds.length > 0) {
            const res = await tx.notification.deleteMany({
              where: { id: { in: unreadOldIds.map((u) => u.id) } },
            });
            deletedNotifications += res.count;
          }

          // 3. Xóa Outbox đã xử lý hoặc thất bại > 14 ngày (batch 500)
          const processedOutboxIds = await tx.notificationOutbox.findMany({
            where: {
              status: { in: ['PROCESSED', 'FAILED'] },
              createdAt: { lt: fourteenDaysAgo },
            },
            select: { id: true },
            take: 500,
          });
          if (processedOutboxIds.length > 0) {
            const res = await tx.notificationOutbox.deleteMany({
              where: { id: { in: processedOutboxIds.map((p) => p.id) } },
            });
            deletedOutbox += res.count;
          }

          if (deletedNotifications > 0 || deletedOutbox > 0) {
            this.logger.log(
              `[RetentionCleanup] Hoàn tất dọn dẹp: ${deletedNotifications} notifications, ${deletedOutbox} outbox records`,
            );
          }

          return { deletedNotifications, deletedOutbox };
        },
        { timeout: 15000 },
      );
    } catch (err: unknown) {
      this.logger.error('[RetentionCleanup] Lỗi trong quá trình dọn dẹp dữ liệu cũ:', err);
      return { deletedNotifications: 0, deletedOutbox: 0 };
    }
  }
}

