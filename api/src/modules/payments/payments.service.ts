import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  NotificationType,
  PaymentMethod,
  PaymentStatus,
  PaymentType,
  Prisma,
  QuotaAction,
} from '@prisma/client';
import { randomInt } from 'crypto';

import { AppConfig } from '../../config/configuration';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationDispatcherService } from '../notifications/notification-dispatcher.service';
import { CreatePaymentDto } from './dto/create-payment.dto';
import {
  CreatePaymentResponseDto,
  PaymentResponseDto,
  PaymentWebhookResponseDto,
  TripPackageResponseDto,
} from './dto/payment-response.dto';
import { PayosGateway } from './payos.gateway';
import type { PayosPaymentLink } from './payos.types';

const paymentInclude = Prisma.validator<Prisma.PaymentInclude>()({
  tripPackage: {
    select: { id: true, code: true, name: true, tripCount: true, price: true, description: true },
  },
});

type PaymentWithPackage = Prisma.PaymentGetPayload<{ include: typeof paymentInclude }>;

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);
  private readonly payosConfig: AppConfig['payos'];

  constructor(
    private readonly prisma: PrismaService,
    private readonly payos: PayosGateway,
    configService: ConfigService,
    @Optional() private readonly notificationDispatcher?: NotificationDispatcherService,
  ) {
    this.payosConfig = configService.getOrThrow<AppConfig['payos']>('payos');
  }

  async listPackages(): Promise<TripPackageResponseDto[]> {
    const packages = await this.prisma.tripPackage.findMany({
      where: { isActive: true },
      orderBy: [{ price: 'asc' }, { id: 'asc' }],
      select: { id: true, code: true, name: true, tripCount: true, price: true, description: true },
    });

    return packages.map((item) => ({ ...item, price: item.price.toNumber() }));
  }

  async createCheckout(
    user: { id: number; email: string },
    dto: CreatePaymentDto,
  ): Promise<CreatePaymentResponseDto> {
    const tripPackage = await this.prisma.tripPackage.findFirst({
      where: { id: dto.tripPackageId, isActive: true },
      select: { id: true, code: true, name: true, tripCount: true, price: true, description: true },
    });
    if (!tripPackage) throw new NotFoundException('Trip package not found');

    const amount = tripPackage.price.toNumber();
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      throw new BadRequestException('Trip package price must be a positive whole VND amount');
    }

    const payment = await this.createPendingPayment(user.id, tripPackage.id, amount);
    const expiresAt = new Date(Date.now() + this.payosConfig.paymentTtlMinutes * 60_000);
    let paymentLink: PayosPaymentLink;

    try {
      paymentLink = await this.payos.createPaymentLink({
        orderCode: Number(payment.transactionCode),
        amount,
        // Some bank connections cap the transfer description at 9 characters.
        description: Number(payment.transactionCode).toString(36).toUpperCase(),
        buyerEmail: user.email,
        items: [{ name: tripPackage.name, quantity: 1, price: amount }],
        returnUrl: this.payosConfig.returnUrl,
        cancelUrl: this.payosConfig.cancelUrl,
        expiredAt: Math.floor(expiresAt.getTime() / 1000),
      });
    } catch (error) {
      await this.prisma.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.FAILED,
          note: error instanceof Error ? error.message.slice(0, 500) : 'payOS request failed',
        },
      });
      throw error instanceof BadGatewayException
        ? error
        : new BadGatewayException('Unable to create payOS checkout');
    }

    const updated = await this.prisma.payment.update({
      where: { id: payment.id },
      data: {
        providerPaymentId: paymentLink.paymentLinkId,
        checkoutUrl: paymentLink.checkoutUrl,
        expiresAt,
      },
      include: paymentInclude,
    });

    return {
      ...this.toResponse(updated),
      checkoutUrl: paymentLink.checkoutUrl,
      qrCode: paymentLink.qrCode,
      accountNumber: paymentLink.accountNumber,
      accountName: paymentLink.accountName,
      bin: paymentLink.bin,
    };
  }

  async getPayment(userId: number, paymentId: number): Promise<PaymentResponseDto> {
    const payment = await this.findOwnedPayment(userId, paymentId);

    // Webhooks are the primary completion path, but they can be delayed or missed when the
    // configured URL is temporarily unreachable. A client polling this endpoint should still
    // converge to the authoritative payOS state without needing a separate recovery flow.
    if (payment.status === PaymentStatus.PENDING) {
      try {
        return await this.syncPayment(userId, paymentId);
      } catch (error) {
        // Status polling must remain available during a temporary payOS outage. The explicit
        // POST /:id/sync endpoint remains strict and surfaces reconciliation errors to callers.
        this.logger.warn(
          `Could not auto-sync payment ${paymentId}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }

    return this.toResponse(payment);
  }

  async syncPayment(userId: number, paymentId: number): Promise<PaymentResponseDto> {
    const payment = await this.findOwnedPayment(userId, paymentId);
    await this.reconcilePayment(payment);
    return this.toResponse(await this.findOwnedPayment(userId, paymentId));
  }

  /** Admin-only caller entry point. Authorization remains in the admin controller/service. */
  async syncPaymentForAdmin(paymentId: number): Promise<PaymentResponseDto> {
    const payment = await this.findPayment(paymentId);
    await this.reconcilePayment(payment);
    return this.toResponse(await this.findPayment(paymentId));
  }

  private async reconcilePayment(payment: PaymentWithPackage): Promise<void> {
    if (payment.status === PaymentStatus.SUCCESS || payment.status === PaymentStatus.REFUNDED) {
      return;
    }

    const remote = await this.payos.getPaymentLink(payment.transactionCode);
    this.assertRemoteMatches(payment, remote);

    if (remote.status === 'PAID') {
      await this.completePayment(
        payment.transactionCode,
        remote.amount,
        remote.paymentLinkId,
        'SYNC',
      );
    } else if (remote.status === 'CANCELLED' || remote.status === 'EXPIRED') {
      await this.prisma.payment.updateMany({
        where: { id: payment.id, status: { not: PaymentStatus.SUCCESS } },
        data: {
          status: remote.status === 'CANCELLED' ? PaymentStatus.CANCELLED : PaymentStatus.EXPIRED,
          providerPaymentId: remote.paymentLinkId,
        },
      });
    }
  }

  async handleWebhook(payload: unknown): Promise<PaymentWebhookResponseDto> {
    const webhook = this.payos.verifyWebhook(payload);
    const data = webhook.data;

    // payOS sends a signed sample transaction while confirming a webhook URL.
    if (webhook.success !== true || webhook.code !== '00' || data.code !== '00') {
      return { success: true, processed: false };
    }
    if (
      !Number.isSafeInteger(data.orderCode) ||
      !Number.isSafeInteger(data.amount) ||
      data.currency !== 'VND'
    ) {
      throw new BadRequestException('Invalid payOS transaction data');
    }

    const payment = await this.prisma.payment.findUnique({
      where: { transactionCode: String(data.orderCode) },
      select: { providerPaymentId: true },
    });
    if (!payment) {
      this.logger.log(`Ignored signed payOS webhook probe/unknown order ${data.orderCode}`);
      return { success: true, processed: false };
    }
    if (payment.providerPaymentId && payment.providerPaymentId !== data.paymentLinkId) {
      throw new BadRequestException('payOS payment link does not match the order');
    }

    const processed = await this.completePayment(
      String(data.orderCode),
      data.amount,
      data.paymentLinkId,
      data.reference,
    );
    return { success: true, processed };
  }

  private async createPendingPayment(
    userId: number,
    tripPackageId: number,
    amount: number,
  ): Promise<{ id: number; transactionCode: string }> {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      // A 14-digit value is within JavaScript's safe integer and payOS orderCode limits.
      const transactionCode = String(randomInt(10_000_000_000_000, 99_999_999_999_999));
      try {
        return await this.prisma.payment.create({
          data: {
            userId,
            tripPackageId,
            paymentType: PaymentType.USER_TRIP_PACKAGE,
            paymentMethod: PaymentMethod.PAYOS,
            amount,
            transactionCode,
            status: PaymentStatus.PENDING,
          },
          select: { id: true, transactionCode: true },
        });
      } catch (error) {
        const isCollision =
          error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
        if (!isCollision || attempt === 2) throw error;
      }
    }
    throw new Error('Could not allocate a payment order code');
  }

  private async completePayment(
    transactionCode: string,
    amount: number,
    providerPaymentId: string,
    reference: string,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({
        where: { transactionCode },
        include: { tripPackage: { select: { name: true, tripCount: true } } },
      });
      if (!payment) return false;
      if (payment.amount.toNumber() !== amount) {
        throw new BadRequestException('payOS amount does not match the order');
      }
      if (payment.status === PaymentStatus.SUCCESS) return false;
      if (payment.status === PaymentStatus.REFUNDED) {
        throw new BadRequestException('A refunded payment cannot be completed');
      }

      // Conditional update is the idempotency claim. Concurrent webhook retries can only win once.
      const claimed = await tx.payment.updateMany({
        where: {
          id: payment.id,
          status: { notIn: [PaymentStatus.SUCCESS, PaymentStatus.REFUNDED] },
        },
        data: {
          status: PaymentStatus.SUCCESS,
          providerPaymentId,
          paidAt: new Date(),
          note: `payOS reference: ${reference}`,
        },
      });
      if (claimed.count === 0) return false;

      const user = await tx.user.update({
        where: { id: payment.userId },
        data: { remainingTrips: { increment: payment.tripPackage.tripCount } },
        select: { remainingTrips: true },
      });
      const beforeTrips = user.remainingTrips - payment.tripPackage.tripCount;

      await tx.tripQuotaLog.create({
        data: {
          userId: payment.userId,
          paymentId: payment.id,
          action: QuotaAction.PURCHASE_TRIP_PACKAGE,
          beforeTrips,
          changeTrips: payment.tripPackage.tripCount,
          afterTrips: user.remainingTrips,
          description: `payOS payment ${transactionCode}`,
        },
      });

      if (this.notificationDispatcher) {
        const packageName = payment.tripPackage?.name || 'Gói chuyến đi';
        const tripCount = payment.tripPackage.tripCount;
        await this.notificationDispatcher.enqueueOutbox(
          {
            eventKey: `PAYMENT:${payment.id}:SUCCESS`,
            eventType: 'PAYMENT_SUCCESS',
            payload: {
              userId: payment.userId,
              senderId: null,
              type: NotificationType.SYSTEM,
              referenceType: null,
              referenceId: payment.id,
              title: 'Thanh toán thành công 🎉',
              content: `Bạn đã nạp thành công ${packageName} (+${tripCount} lượt tạo chuyến). Số dư hiện tại: ${user.remainingTrips} lượt.`,
              eventKey: `PAYMENT:${payment.id}:SUCCESS`,
            },
          },
          tx,
        );
      }

      return true;
    });
  }

  private assertRemoteMatches(payment: PaymentWithPackage, remote: PayosPaymentLink): void {
    if (
      remote.orderCode !== Number(payment.transactionCode) ||
      remote.amount !== payment.amount.toNumber() ||
      (payment.providerPaymentId && remote.paymentLinkId !== payment.providerPaymentId)
    ) {
      throw new BadGatewayException('payOS returned payment data that does not match the order');
    }
  }

  private async findOwnedPayment(userId: number, paymentId: number): Promise<PaymentWithPackage> {
    const payment = await this.prisma.payment.findFirst({
      where: { id: paymentId, userId },
      include: paymentInclude,
    });
    if (!payment) throw new NotFoundException('Payment not found');
    return payment;
  }

  private async findPayment(paymentId: number): Promise<PaymentWithPackage> {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: paymentInclude,
    });
    if (!payment) throw new NotFoundException('Payment not found');
    return payment;
  }

  private toResponse(payment: PaymentWithPackage): PaymentResponseDto {
    return {
      id: payment.id,
      tripPackageId: payment.tripPackageId,
      transactionCode: payment.transactionCode,
      providerPaymentId: payment.providerPaymentId,
      amount: payment.amount.toNumber(),
      paymentMethod: payment.paymentMethod,
      status: payment.status,
      checkoutUrl: payment.checkoutUrl,
      expiresAt: payment.expiresAt,
      paidAt: payment.paidAt,
      createdAt: payment.createdAt,
      tripPackage: {
        ...payment.tripPackage,
        price: payment.tripPackage.price.toNumber(),
      },
    };
  }
}
