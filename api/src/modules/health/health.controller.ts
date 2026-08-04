import { Controller, Get, HttpCode, HttpStatus, Res, VERSION_NEUTRAL } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';

import { HealthService } from './health.service';
import type { LivenessResult, ReadinessResult } from './health.service';

// Health nằm ngoài prefix /api/v1 và không gắn version, để hạ tầng
// (load balancer, Docker healthcheck, uptime monitor) gọi bằng /health cố định.
@ApiTags('health')
@Controller({ path: 'health', version: VERSION_NEUTRAL })
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Liveness — app còn chạy hay không' })
  @ApiResponse({ status: 200, description: 'App đang chạy' })
  getLiveness(): LivenessResult {
    return this.healthService.getLiveness();
  }

  @Get('ready')
  @ApiOperation({ summary: 'Readiness — app đã sẵn sàng nhận traffic chưa (có check database)' })
  @ApiResponse({ status: 200, description: 'Mọi dependency đều sống' })
  @ApiResponse({ status: 503, description: 'Có dependency chết, ví dụ database' })
  async getReadiness(@Res({ passthrough: true }) res: Response): Promise<ReadinessResult> {
    const result = await this.healthService.getReadiness();

    // Trả 503 để load balancer / orchestrator biết mà tạm ngừng gửi traffic.
    res.status(result.status === 'ok' ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);

    return result;
  }
}
