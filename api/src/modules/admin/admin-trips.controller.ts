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
import { AdminTripsService } from './admin-trips.service';
import { ListAdminTripsQueryDto } from './dto/admin-trip.dto';

@ApiTags('admin')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing, invalid, expired, or inactive session' })
@ApiForbiddenResponse({ description: 'The authenticated user is not an administrator' })
@Roles(Role.ADMIN)
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('admin/trips')
export class AdminTripsController {
  constructor(private readonly tripsService: AdminTripsService) {}

  @Get()
  @ApiOperation({ summary: 'List AI-generated trips across all users' })
  listTrips(@Query() query: ListAdminTripsQueryDto): ReturnType<AdminTripsService['listTrips']> {
    return this.tripsService.listTrips(query);
  }
}
