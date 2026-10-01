import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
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
import { AdminAuditService } from './admin-audit.service';
import { AdminUsersService } from './admin-users.service';
import {
  AdjustUserCreditDto,
  ChangeUserStatusDto,
  ListAdminUsersQueryDto,
  ListQuotaLogsQueryDto,
} from './dto/admin-user.dto';
import { ListAuditLogsQueryDto } from './dto/list-audit-logs-query.dto';

@ApiTags('admin')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing, invalid, expired, or inactive session' })
@ApiForbiddenResponse({ description: 'The authenticated user is not an administrator' })
@Roles(Role.ADMIN)
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('admin')
export class AdminController {
  constructor(
    private readonly users: AdminUsersService,
    private readonly audit: AdminAuditService,
  ) {}

  @Get('me')
  @ApiOperation({ summary: 'Validate the current administrator session' })
  getMe(@CurrentUser() admin: AuthenticatedUser): ReturnType<AdminUsersService['getMe']> {
    return this.users.getMe(admin.id);
  }

  @Get('users')
  @ApiOperation({ summary: 'List and search users' })
  listUsers(@Query() query: ListAdminUsersQueryDto): ReturnType<AdminUsersService['listUsers']> {
    return this.users.listUsers(query);
  }

  @Get('users/:userId')
  @ApiOperation({ summary: 'Get a user and recent account activity' })
  getUser(@Param('userId', ParseIntPipe) userId: number): ReturnType<AdminUsersService['getUser']> {
    return this.users.getUser(userId);
  }

  @Patch('users/:userId/status')
  @ApiOperation({ summary: 'Ban or reactivate a user' })
  changeUserStatus(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('userId', ParseIntPipe) userId: number,
    @Body() dto: ChangeUserStatusDto,
  ): ReturnType<AdminUsersService['changeStatus']> {
    return this.users.changeStatus(admin, userId, dto);
  }

  @Post('users/:userId/credit-adjustments')
  @ApiOperation({ summary: 'Add or subtract user trip credit' })
  adjustUserCredit(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('userId', ParseIntPipe) userId: number,
    @Body() dto: AdjustUserCreditDto,
  ): ReturnType<AdminUsersService['adjustCredit']> {
    return this.users.adjustCredit(admin, userId, dto);
  }

  @Get('users/:userId/quota-logs')
  @ApiOperation({ summary: "List a user's trip quota history" })
  listUserQuotaLogs(
    @Param('userId', ParseIntPipe) userId: number,
    @Query() query: ListQuotaLogsQueryDto,
  ): ReturnType<AdminUsersService['listQuotaLogs']> {
    return this.users.listQuotaLogs(userId, query);
  }

  @Get('audit-logs')
  @ApiOperation({ summary: 'Search administrator audit history' })
  listAuditLogs(@Query() query: ListAuditLogsQueryDto): ReturnType<AdminAuditService['list']> {
    return this.audit.list(query);
  }
}
