import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiNoContentResponse,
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
import { ContentModerationService } from './content-moderation.service';
import {
  ChangeModeratedContentStatusDto,
  ListContentReportsQueryDto,
  ModerationReasonDto,
  ResolveContentReportDto,
} from './dto/content-moderation.dto';

@ApiTags('admin moderation')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing, invalid, expired, or inactive session' })
@ApiForbiddenResponse({ description: 'The authenticated user is not an administrator' })
@Roles(Role.ADMIN)
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('admin')
export class AdminModerationController {
  constructor(private readonly moderation: ContentModerationService) {}

  @Get('content-reports')
  @ApiOperation({ summary: 'List the moderation queue grouped by target' })
  listReports(
    @Query() query: ListContentReportsQueryDto,
  ): ReturnType<ContentModerationService['listReports']> {
    return this.moderation.listReports(query);
  }

  @Get('content-reports/:reportId')
  @ApiOperation({
    summary: 'Get a content report, related reports, target, and moderation history',
  })
  getReport(
    @Param('reportId', ParseIntPipe) reportId: number,
  ): ReturnType<ContentModerationService['getReport']> {
    return this.moderation.getReport(reportId);
  }

  @Patch('content-reports/:reportId/resolve')
  @ApiOperation({ summary: 'Resolve or dismiss all pending reports for the same target' })
  resolveReport(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('reportId', ParseIntPipe) reportId: number,
    @Body() dto: ResolveContentReportDto,
  ): ReturnType<ContentModerationService['resolveReport']> {
    return this.moderation.resolveReport(admin, reportId, dto);
  }

  @Patch('community/posts/:postId/status')
  @ApiOperation({ summary: 'Hide or restore a community post' })
  changePostStatus(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('postId', ParseIntPipe) postId: number,
    @Body() dto: ChangeModeratedContentStatusDto,
  ): ReturnType<ContentModerationService['changePostStatus']> {
    return this.moderation.changePostStatus(admin, postId, dto);
  }

  @Patch('reviews/:reviewId/status')
  @ApiOperation({ summary: 'Hide or restore a place review' })
  changeReviewStatus(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('reviewId', ParseIntPipe) reviewId: number,
    @Body() dto: ChangeModeratedContentStatusDto,
  ): ReturnType<ContentModerationService['changeReviewStatus']> {
    return this.moderation.changeReviewStatus(admin, reviewId, dto);
  }

  @Delete('comments/:commentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a violating comment and its replies' })
  @ApiNoContentResponse()
  deleteComment(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('commentId', ParseIntPipe) commentId: number,
    @Body() dto: ModerationReasonDto,
  ): Promise<void> {
    return this.moderation.deleteComment(admin, commentId, dto);
  }
}
