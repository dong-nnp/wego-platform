import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';
import { AiTripPlannerService } from './ai-trip-planner.service';

@Injectable()
export class AiCleanupService implements OnModuleInit {
  private readonly logger = new Logger(AiCleanupService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly aiTripPlannerService: AiTripPlannerService,
  ) {}

  async onModuleInit() {
    this.logger.log(
      'AiCleanupService khởi động — tự động kiểm tra và dọn dẹp các trip bị kẹt từ trước (phục hồi sau restart server)...',
    );
    try {
      await this.cleanupStuckTrips();
    } catch (err: any) {
      this.logger.error('Lỗi khi chạy cleanupStuckTrips lúc onModuleInit:', err?.message);
    }
  }

  /**
   * Dọn dẹp các trip bị kẹt (status = GENERATING và không cập nhật > 5 phút).
   * Chạy mỗi 2 tiếng làm safety net (vì AiTripPlannerService đã tự động bắt lỗi và hoàn tiền
   * ngay lập tức khi phát sinh sự cố, đồng thời onModuleInit đã dọn dẹp lúc server khởi động).
   * Giúp Neon DB có thể ngủ liên tục nhiều giờ mà không bị đánh thức định kỳ.
   */
  @Cron('0 */2 * * *')
  async cleanupStuckTrips() {
    // Coi một trip là bị kẹt nếu đang GENERATING và không cập nhật trong hơn 5 phút (Groq + enrich places tối đa ~3-4 phút)
    const threshold = new Date(Date.now() - 5 * 60 * 1000); // 5 minutes ago

    // Find stuck trips
    const stuckTrips = await this.prisma.trip.findMany({
      where: {
        status: 'GENERATING',
        updatedAt: { lt: threshold },
      },
      select: { id: true, userId: true },
    });

    for (const trip of stuckTrips) {
      const refunded = await this.aiTripPlannerService.failAndRefundTrip(
        trip.id,
        'Auto-cleaned stuck trip by AiCleanupService',
        undefined,
        threshold,
      );
      if (refunded) {
        this.logger.warn(`Auto-cleaned stuck trip ${trip.id} and refunded 1 credit`);
      }
    }
  }
}
