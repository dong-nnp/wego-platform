import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { PrismaService } from '../../prisma/prisma.service';

export type DependencyStatus = 'up' | 'down';

export interface LivenessResult {
  status: 'ok';
  environment: string;
  uptimeSeconds: number;
  timestamp: string;
}

export interface ReadinessResult {
  status: 'ok' | 'error';
  checks: {
    database: DependencyStatus;
  };
  timestamp: string;
}

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  /** Whether the app is alive — no dependency on external services. */
  getLiveness(): LivenessResult {
    return {
      status: 'ok',
      environment: this.config.get<string>('nodeEnv') ?? 'unknown',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }

  /** Whether the app is ready to receive traffic — checks the database. */
  async getReadiness(): Promise<ReadinessResult> {
    const databaseUp = await this.prisma.isHealthy();

    return {
      status: databaseUp ? 'ok' : 'error',
      checks: {
        database: databaseUp ? 'up' : 'down',
      },
      timestamp: new Date().toISOString(),
    };
  }
}
