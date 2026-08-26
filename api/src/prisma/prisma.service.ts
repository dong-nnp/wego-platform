import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

/**
 * Wraps PrismaClient to follow Nest's lifecycle.
 *
 * This module is `@Global`, so any service only needs to inject `PrismaService`
 * in its constructor — no need to import `PrismaModule` again.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit(): Promise<void> {
    try {
      await this.$connect();
      this.logger.log('Database connected');
    } catch (error) {
      // Don't throw: the app still boots so /health can report the DB as down.
      // This way, a dev who just cloned the repo can still run the api before setting up Postgres.
      this.logger.error(
        `Could not connect to database: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

  /** A lightweight ping so the health check knows whether the DB is still alive. */
  async isHealthy(): Promise<boolean> {
    try {
      await this.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }
}
