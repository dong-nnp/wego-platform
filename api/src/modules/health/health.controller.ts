import { Controller, Get, HttpCode, HttpStatus, Res, VERSION_NEUTRAL } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';

import { HealthService } from './health.service';
import type { LivenessResult, ReadinessResult } from './health.service';

// Health sits outside the /api/v1 prefix and isn't versioned, so infrastructure
// (load balancer, Docker healthcheck, uptime monitor) can call a fixed /health.
@ApiTags('health')
@Controller({ path: 'health', version: VERSION_NEUTRAL })
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Liveness — whether the app is still running' })
  @ApiResponse({ status: 200, description: 'App is running' })
  getLiveness(): LivenessResult {
    return this.healthService.getLiveness();
  }

  @Get('ready')
  @ApiOperation({
    summary: 'Readiness — whether the app is ready to receive traffic (checks database)',
  })
  @ApiResponse({ status: 200, description: 'All dependencies are up' })
  @ApiResponse({ status: 503, description: 'A dependency is down, e.g. database' })
  async getReadiness(@Res({ passthrough: true }) res: Response): Promise<ReadinessResult> {
    const result = await this.healthService.getReadiness();

    // Return 503 so the load balancer / orchestrator knows to stop sending traffic.
    res.status(result.status === 'ok' ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);

    return result;
  }
}
