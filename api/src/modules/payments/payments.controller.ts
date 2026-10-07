import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type { AuthenticatedUser } from '../auth/types/jwt-payload.type';
import { CreatePaymentDto } from './dto/create-payment.dto';
import {
  CreatePaymentResponseDto,
  PaymentResponseDto,
  PaymentWebhookResponseDto,
  TripPackageResponseDto,
} from './dto/payment-response.dto';
import { PaymentsService } from './payments.service';

@ApiTags('payments')
@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Get('packages')
  @ApiOperation({ summary: 'List active trip packages' })
  @ApiOkResponse({ type: [TripPackageResponseDto] })
  listPackages(): Promise<TripPackageResponseDto[]> {
    return this.paymentsService.listPackages();
  }

  @Post('payos/checkout')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a payOS checkout for a trip package' })
  @ApiCreatedResponse({ type: CreatePaymentResponseDto })
  @ApiUnauthorizedResponse({ description: 'Missing, invalid or expired access token' })
  @ApiNotFoundResponse({ description: 'Trip package not found or inactive' })
  createCheckout(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreatePaymentDto,
  ): Promise<CreatePaymentResponseDto> {
    return this.paymentsService.createCheckout(user, dto);
  }

  @Post('payos/webhook')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Receive and verify a payOS payment webhook' })
  @ApiBody({ type: 'object', description: 'Raw payOS webhook envelope' })
  @ApiOkResponse({ type: PaymentWebhookResponseDto })
  @ApiBadRequestResponse({ description: 'Malformed payload, invalid signature or order mismatch' })
  webhook(@Body() payload: unknown): Promise<PaymentWebhookResponseDto> {
    return this.paymentsService.handleWebhook(payload);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get one payment owned by the authenticated user' })
  @ApiOkResponse({ type: PaymentResponseDto })
  @ApiNotFoundResponse({ description: 'Payment not found for the current user' })
  getPayment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<PaymentResponseDto> {
    return this.paymentsService.getPayment(user.id, id);
  }

  @Post(':id/sync')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Reconcile an owned payment with payOS' })
  @ApiOkResponse({ type: PaymentResponseDto })
  @ApiNotFoundResponse({ description: 'Payment not found for the current user' })
  syncPayment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<PaymentResponseDto> {
    return this.paymentsService.syncPayment(user.id, id);
  }
}
