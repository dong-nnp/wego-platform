import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type { AuthenticatedUser } from '../auth/types/jwt-payload.type';
import { ContentModerationService } from './content-moderation.service';
import { CreateContentReportDto } from './dto/content-moderation.dto';

@ApiTags('content reports')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing, invalid, expired, or inactive session' })
@UseGuards(JwtAuthGuard)
@Controller('content-reports')
export class ContentReportsController {
  constructor(private readonly moderation: ContentModerationService) {}

  @Post()
  @ApiOperation({ summary: 'Report community or place content for moderation' })
  @ApiCreatedResponse({ description: 'The report was accepted into the moderation queue' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateContentReportDto,
  ): ReturnType<ContentModerationService['createReport']> {
    return this.moderation.createReport(user.id, dto);
  }
}
