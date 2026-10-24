import {
  Injectable,
  Logger,
  ConflictException,
  HttpException,
  HttpStatus,
  OnModuleDestroy,
} from '@nestjs/common';

interface LockEntry {
  expiresAt: number;
}

@Injectable()
export class AiRateLimiterService implements OnModuleDestroy {
  private readonly logger = new Logger(AiRateLimiterService.name);

  // In-flight locks: lockKey -> LockEntry
  // Key format: "lock:{userId}:{conversationId}"
  private readonly inFlightLocks = new Map<string, LockEntry>();

  // Burst rate limiter: userId -> array of epoch millisecond timestamps
  // Limit: max 3 requests within 10,000ms
  private readonly userBurstTimestamps = new Map<number, number[]>();

  // Daily message counter: "userId:YYYY-MM-DD" -> count
  // Limit: max 100 requests per calendar day
  private readonly userDailyCounts = new Map<string, number>();

  // Lock TTL default: 45 seconds
  private readonly LOCK_TTL_MS = 45_000;
  private readonly BURST_WINDOW_MS = 6_000;
  private readonly BURST_MAX_REQUESTS = 5;
  private readonly DAILY_MAX_REQUESTS = 100;

  private cleanupInterval: NodeJS.Timeout | null = null;

  constructor() {
    // Định kỳ dọn dẹp các lock hết hạn và timestamp cũ mỗi 5 phút
    this.cleanupInterval = setInterval(() => this.cleanupExpiredData(), 5 * 60 * 1000);
  }

  onModuleDestroy() {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
  }

  /**
   * Kiểm tra và áp dụng Rate Limits (Burst + Daily) cho User.
   */
  checkRateLimits(userId: number): void {
    const now = Date.now();

    // 1. Kiểm tra Burst Limit (5 req / 6s)
    const timestamps = (this.userBurstTimestamps.get(userId) || []).filter(
      (ts) => now - ts < this.BURST_WINDOW_MS,
    );

    if (timestamps.length >= this.BURST_MAX_REQUESTS) {
      this.logger.warn(`[RateLimit] User ${userId} vượt burst limit (5 req / 6s)`);
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          code: 'AI_RATE_LIMIT_BURST',
          message: 'Bạn đang gửi tin nhắn hơi nhanh, vui lòng chờ vài giây nhé.',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // 2. Kiểm tra Daily Limit (100 req / day)
    const todayKey = this.getTodayKey(userId);
    const dailyCount = this.userDailyCounts.get(todayKey) || 0;

    if (dailyCount >= this.DAILY_MAX_REQUESTS) {
      this.logger.warn(
        `[RateLimit] User ${userId} vượt daily limit (${this.DAILY_MAX_REQUESTS} req / ngày)`,
      );
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          code: 'AI_RATE_LIMIT_DAILY',
          message: 'Bạn đã dùng hết hạn mức trò chuyện hôm nay. Hẹn gặp lại bạn vào ngày mai nhé!',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  /**
   * Giữ khóa in-flight cho cặp (userId, conversationId).
   * Ném ConflictException (409) nếu đang có request khác đang xử lý.
   */
  acquireInFlightLock(userId: number, conversationId: number): void {
    const lockKey = this.getLockKey(userId, conversationId);
    const now = Date.now();
    const existing = this.inFlightLocks.get(lockKey);

    if (existing) {
      if (now < existing.expiresAt) {
        this.logger.warn(
          `[InFlightLock] Trùng lặp request cho User ${userId}, Conversation ${conversationId}. Khóa còn hạn ${existing.expiresAt - now}ms`,
        );
        throw new ConflictException({
          statusCode: HttpStatus.CONFLICT,
          code: 'AI_REQUEST_IN_FLIGHT',
          message: 'Tin nhắn trước đang được xử lý, vui lòng chờ hoàn tất.',
        });
      } else {
        // Khóa cũ đã hết hạn (TTL expired) -> thu hồi và cấp mới
        this.inFlightLocks.delete(lockKey);
      }
    }

    this.inFlightLocks.set(lockKey, {
      expiresAt: now + this.LOCK_TTL_MS,
    });
  }

  /**
   * Giải phóng khóa in-flight. Luôn an toàn để gọi nhiều lần.
   */
  releaseInFlightLock(userId: number, conversationId: number): void {
    const lockKey = this.getLockKey(userId, conversationId);
    this.inFlightLocks.delete(lockKey);
  }

  /**
   * Ghi nhận 1 request thành công để tính vào Burst và Daily limits.
   */
  recordRequestUsage(userId: number): void {
    const now = Date.now();

    // Cập nhật Burst timestamps
    const timestamps = (this.userBurstTimestamps.get(userId) || []).filter(
      (ts) => now - ts < this.BURST_WINDOW_MS,
    );
    timestamps.push(now);
    this.userBurstTimestamps.set(userId, timestamps);

    // Cập nhật Daily count
    const todayKey = this.getTodayKey(userId);
    const currentDaily = this.userDailyCounts.get(todayKey) || 0;
    this.userDailyCounts.set(todayKey, currentDaily + 1);
  }

  /**
   * Thực thi an toàn một tác vụ AI với In-Flight Mutex và Rate Limiting.
   * Đảm bảo giải phóng lock trong khối `finally` ngay cả khi xảy ra lỗi.
   */
  async executeWithRateLimitAndLock<T>(
    userId: number,
    conversationId: number,
    operation: () => Promise<T>,
  ): Promise<T> {
    // 1. Kiểm tra rate limits
    this.checkRateLimits(userId);

    // 2. Chiếm khóa in-flight
    this.acquireInFlightLock(userId, conversationId);

    try {
      // 3. Thực thi operation chính
      const result = await operation();

      // 4. Chỉ khi operation không ném lỗi rate-limit trước đó, ghi nhận usage
      this.recordRequestUsage(userId);

      return result;
    } finally {
      // 5. Luôn giải phóng khóa an toàn
      this.releaseInFlightLock(userId, conversationId);
    }
  }

  private getLockKey(userId: number, conversationId: number): string {
    return `lock:${userId}:${conversationId}`;
  }

  private getTodayKey(userId: number): string {
    const todayStr = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
    return `${userId}:${todayStr}`;
  }

  private cleanupExpiredData(): void {
    const now = Date.now();

    // Dọn dẹp in-flight locks hết hạn
    for (const [key, entry] of this.inFlightLocks.entries()) {
      if (now >= entry.expiresAt) {
        this.inFlightLocks.delete(key);
      }
    }

    // Dọn dẹp burst timestamps rỗng
    for (const [userId, timestamps] of this.userBurstTimestamps.entries()) {
      const active = timestamps.filter((ts) => now - ts < this.BURST_WINDOW_MS);
      if (active.length === 0) {
        this.userBurstTimestamps.delete(userId);
      } else {
        this.userBurstTimestamps.set(userId, active);
      }
    }

    // Dọn dẹp daily counts của những ngày trước
    const todayPrefix = new Date().toISOString().slice(0, 10);
    for (const key of this.userDailyCounts.keys()) {
      if (!key.endsWith(todayPrefix)) {
        this.userDailyCounts.delete(key);
      }
    }
  }
}
