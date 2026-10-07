import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Role } from '@prisma/client';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { AuthenticatedUser } from '../auth/types/jwt-payload.type';
import { AdminPlacesService } from './admin-places.service';
import {
  ChangePlaceCurationDto,
  ListAdminPlacesQueryDto,
  ListClosureReportsQueryDto,
  ResolveClosureReportDto,
} from './dto/admin-place.dto';

@ApiTags('admin places')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing, invalid, expired, or inactive session' })
@ApiForbiddenResponse({ description: 'The authenticated user is not an administrator' })
@Roles(Role.ADMIN)
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('admin')
export class AdminPlacesController {
  constructor(private readonly places: AdminPlacesService) {}

  @Get('places')
  @ApiOperation({ summary: 'List and search cached places' })
  listPlaces(
    @Query() query: ListAdminPlacesQueryDto,
  ): ReturnType<AdminPlacesService['listPlaces']> {
    return this.places.listPlaces(query);
  }

  @Get('places/:placeCacheId')
  @ApiOperation({ summary: 'Get cached place details for administration' })
  getPlace(
    @Param('placeCacheId', ParseIntPipe) placeCacheId: number,
  ): ReturnType<AdminPlacesService['getPlace']> {
    return this.places.getPlace(placeCacheId);
  }

  @Patch('places/:placeCacheId/curation')
  @ApiOperation({ summary: 'Enable or disable place curation' })
  changeCuration(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('placeCacheId', ParseIntPipe) placeCacheId: number,
    @Body() dto: ChangePlaceCurationDto,
  ): ReturnType<AdminPlacesService['changeCuration']> {
    return this.places.changeCuration(admin, placeCacheId, dto);
  }

  @Get('closure-reports')
  @ApiOperation({ summary: 'List closure reports grouped by place' })
  listClosureReports(
    @Query() query: ListClosureReportsQueryDto,
  ): ReturnType<AdminPlacesService['listClosureReports']> {
    return this.places.listClosureReports(query);
  }

  @Get('closure-reports/:reportId')
  @ApiOperation({ summary: 'Get a closure report and all reports for its place' })
  getClosureReport(
    @Param('reportId', ParseIntPipe) reportId: number,
  ): ReturnType<AdminPlacesService['getClosureReport']> {
    return this.places.getClosureReport(reportId);
  }

  @Patch('closure-reports/:reportId/resolve')
  @ApiOperation({ summary: 'Resolve or dismiss all pending closure reports for a place' })
  resolveClosureReport(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('reportId', ParseIntPipe) reportId: number,
    @Body() dto: ResolveClosureReportDto,
  ): ReturnType<AdminPlacesService['resolveClosureReport']> {
    return this.places.resolveClosureReport(admin, reportId, dto);
  }
}
