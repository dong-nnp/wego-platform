import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Role } from '@prisma/client';

import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { AdminDashboardService } from './admin-dashboard.service';
import { AdminDashboardTractionQueryDto } from './dto/admin-dashboard-traction.dto';

@ApiTags('admin')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing, invalid, expired, or inactive session' })
@ApiForbiddenResponse({ description: 'The authenticated user is not an administrator' })
@Roles(Role.ADMIN)
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('admin')
export class AdminDashboardController {
  constructor(private readonly dashboard: AdminDashboardService) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Get the minimal administrator operations dashboard' })
  getDashboard(): ReturnType<AdminDashboardService['getDashboard']> {
    return this.dashboard.getDashboard();
  }

  @Get('dashboard/traction')
  @ApiOperation({
    summary: 'Get customer acquisition traction, product usage, and conversion metrics',
  })
  getTractionMetrics(
    @Query() query: AdminDashboardTractionQueryDto,
  ): ReturnType<AdminDashboardService['getTractionMetrics']> {
    return this.dashboard.getTractionMetrics(query);
  }
}
