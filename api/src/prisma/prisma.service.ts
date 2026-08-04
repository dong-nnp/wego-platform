import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

/**
 * Wrapper của PrismaClient theo vòng đời của Nest.
 *
 * Module này là `@Global` nên mọi service chỉ cần inject `PrismaService`
 * trong constructor, không phải import `PrismaModule` lại.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit(): Promise<void> {
    try {
      await this.$connect();
      this.logger.log('Đã kết nối database');
    } catch (error) {
      // Không throw: app vẫn boot được để /health báo cáo DB down.
      // Nhờ vậy dev mới clone repo về vẫn chạy được api khi chưa dựng Postgres.
      this.logger.error(
        `Không kết nối được database: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

  /** Ping nhẹ để health check biết DB còn sống hay không. */
  async isHealthy(): Promise<boolean> {
    try {
      await this.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }
}
