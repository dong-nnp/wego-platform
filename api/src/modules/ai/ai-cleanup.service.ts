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
   * Chạy mỗi 10 phút (thay vì 2 phút) để cho phép Neon DB tự động vào trạng thái ngủ (auto-suspend),
   * giúp tiết kiệm 95% compute hours và không làm cạn kiệt connection pool.
   */
  @Cron('*/10 * * * *')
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
