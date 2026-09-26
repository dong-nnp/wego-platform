import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';
import { AiTripPlannerService } from './ai-trip-planner.service';

@Injectable()
export class AiCleanupService {
  private readonly logger = new Logger(AiCleanupService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly aiTripPlannerService: AiTripPlannerService
  ) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async cleanupStuckTrips() {
    const threshold = new Date(Date.now() - 3 * 60 * 1000); // 3 minutes ago

    // Find stuck trips
    const stuckTrips = await this.prisma.trip.findMany({
      where: {
        status: 'GENERATING',
        updatedAt: { lt: threshold },
      },
      select: { id: true, userId: true },
    });

    for (const trip of stuckTrips) {
      // Atomic transition: chống double-refund
      const result = await this.prisma.trip.updateMany({
        where: {
          id: trip.id,
          status: 'GENERATING',        // re-check status at DB level
          updatedAt: { lt: threshold }, // re-check freshness
        },
        data: { status: 'GENERATION_FAILED' },
      });

      // Chỉ refund nếu chính request này là người chuyển status thành công
      if (result.count === 1) {
        // Refund credit (assuming cost is 1, maybe need to generalize later or depend on action)
        await this.prisma.user.update({
          where: { id: trip.userId },
          data: { remainingTrips: { increment: 1 } }, // refund cost
        });
        this.logger.warn(`Auto-cleaned stuck trip ${trip.id}`);
      }
    }
  }
}
