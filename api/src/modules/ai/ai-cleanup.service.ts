import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';
import { AiTripPlannerService } from './ai-trip-planner.service';

@Injectable()
export class AiCleanupService {
  private readonly logger = new Logger(AiCleanupService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly aiTripPlannerService: AiTripPlannerService,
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
