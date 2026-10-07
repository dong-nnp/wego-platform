import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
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
import { AdminPaymentsService } from './admin-payments.service';
import { ListAdminPaymentsQueryDto, SyncAdminPaymentDto } from './dto/admin-payment.dto';

@ApiTags('admin payments')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing, invalid, expired, or inactive session' })
@ApiForbiddenResponse({ description: 'The authenticated user is not an administrator' })
@Roles(Role.ADMIN)
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('admin/payments')
export class AdminPaymentsController {
  constructor(private readonly payments: AdminPaymentsService) {}

  @Get()
  @ApiOperation({ summary: 'List and filter payments' })
  listPayments(
    @Query() query: ListAdminPaymentsQueryDto,
  ): ReturnType<AdminPaymentsService['listPayments']> {
    return this.payments.listPayments(query);
  }

  @Get(':paymentId')
  @ApiOperation({ summary: 'Get a payment, quota logs, and administrator sync history' })
  getPayment(
    @Param('paymentId', ParseIntPipe) paymentId: number,
  ): ReturnType<AdminPaymentsService['getPayment']> {
    return this.payments.getPayment(paymentId);
  }

  @Post(':paymentId/sync')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reconcile a payment against its authoritative payOS status' })
  syncPayment(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('paymentId', ParseIntPipe) paymentId: number,
    @Body() dto: SyncAdminPaymentDto,
  ): ReturnType<AdminPaymentsService['syncPayment']> {
    return this.payments.syncPayment(admin, paymentId, dto);
  }
}
