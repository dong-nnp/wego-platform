import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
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

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const { payment, created } = await this.reserveCheckout(user.id, tripPackage.id, amount);
      if (payment.checkoutUrl) {
        await this.reconcilePayment(payment);
        const current = await this.findOwnedPayment(user.id, payment.id);
        if (current.status === PaymentStatus.SUCCESS) return this.checkoutResponse(current);
        if (current.status !== PaymentStatus.PENDING) continue;
        if (current.amount.toNumber() !== amount) {
          throw new ConflictException(
            'Giá gói đã thay đổi. Đơn cũ cần được đối soát trước khi mua lại.',
          );
        }
        if (this.paymentDeadline(current).getTime() <= Date.now()) {
          throw new ConflictException(
            'Giao dịch quá hạn đang được đối soát. Vui lòng kiểm tra lại kết quả.',
          );
        }
        return this.checkoutResponse(current);
      }
      if (this.paymentDeadline(payment).getTime() <= Date.now()) {
        await this.reconcilePayment(payment);
        const current = await this.findOwnedPayment(user.id, payment.id);
        if (current.status === PaymentStatus.SUCCESS) return this.checkoutResponse(current);
        if (current.status === PaymentStatus.PENDING) {
          throw new ConflictException(
            'Giao dịch quá hạn đang được đối soát. Vui lòng kiểm tra lại.',
          );
        }
        continue;
      }
      if (payment.amount.toNumber() !== amount) {
        throw new ConflictException('Đơn cũ đang được xử lý. Vui lòng kiểm tra lại kết quả.');
      }
      return this.initializeCheckout(user, tripPackage, payment, created);
    }
    throw new ConflictException('Đang đối soát đơn cũ. Vui lòng thử lại sau.');
  }

  private async initializeCheckout(
    user: { id: number; email: string },
    tripPackage: PaymentWithPackage['tripPackage'],
    payment: PaymentWithPackage,
    created: boolean,
  ): Promise<CreatePaymentResponseDto> {
    const amount = payment.amount.toNumber();
    const expiresAt = this.paymentDeadline(payment);
    let paymentLink: PayosPaymentLink | undefined;
    if (!created) {
      try {
        paymentLink = await this.payos.getPaymentLink(payment.transactionCode);
      } catch {
        // Only reclaim after bounded provider calls from an old initializer can finish.
        if (
          payment.updatedAt.getTime() >
          Date.now() - Math.max(60_000, (this.payosConfig.timeoutMs ?? 10_000) * 3 + 10_000)
        ) {
          throw new ConflictException(
            'Đơn thanh toán đang được tạo. Vui lòng thử lại sau giây lát.',
          );
        }
        const claimed = await this.prisma.payment.updateMany({
          where: {
            id: payment.id,
            status: PaymentStatus.PENDING,
            checkoutUrl: null,
            updatedAt: payment.updatedAt,
          },
          data: { updatedAt: new Date() },
        });
        if (!claimed.count)
          throw new ConflictException('Đơn thanh toán đang được xử lý. Vui lòng thử lại.');
      }
    }

    try {
      paymentLink ??= await this.payos.createPaymentLink({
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
      // A timeout may mean payOS created the link. Keep the SAME orderCode reserved.
      // A retry can recover it; never mark an uncertain request FAILED and create a new code.
      try {
        paymentLink = await this.payos.getPaymentLink(payment.transactionCode);
        this.assertRemoteMatches(payment, paymentLink);
      } catch {
        this.logger.warn('Checkout creation needs reconciliation for payment ' + payment.id);
        throw error instanceof BadGatewayException
          ? error
          : new BadGatewayException('Chưa xác minh được liên kết thanh toán. Vui lòng thử lại.');
      }
    }

    this.assertRemoteMatches(payment, paymentLink);
    await this.prisma.payment.updateMany({
      where: { id: payment.id },
      data: {
        providerPaymentId: paymentLink.paymentLinkId,
        checkoutUrl: paymentLink.checkoutUrl || this.providerCheckoutUrl(paymentLink.paymentLinkId),
        expiresAt,
      },
    });
    // A webhook may already have completed the order while the link was being created.
    if (paymentLink.status !== 'PENDING') await this.reconcilePayment(payment);
    const updated = await this.findOwnedPayment(user.id, payment.id);
    return {
      ...this.checkoutResponse(updated),
      qrCode: paymentLink.qrCode ?? '',
      accountNumber: paymentLink.accountNumber ?? '',
      accountName: paymentLink.accountName ?? '',
      bin: paymentLink.bin ?? '',
    };
  }

  private providerCheckoutUrl(id: string): string {
    return 'https://pay.payos.vn/web/' + encodeURIComponent(id);
  }

  private checkoutResponse(payment: PaymentWithPackage): CreatePaymentResponseDto {
    return {
      ...this.toResponse(payment),
      checkoutUrl: payment.checkoutUrl ?? '',
      qrCode: '',
      accountNumber: '',
      accountName: '',
      bin: '',
    };
  }

  private paymentDeadline(payment: PaymentWithPackage): Date {
    return (
      payment.expiresAt ??
      new Date(payment.createdAt.getTime() + this.payosConfig.paymentTtlMinutes * 60_000)
    );
  }

  private async reserveCheckout(
    userId: number,
    tripPackageId: number,
    amount: number,
  ): Promise<{ payment: PaymentWithPackage; created: boolean }> {
    // Serialize the short DB reservation across instances. No payOS call inside this transaction.
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(727019::int, ${userId}::int)`;
      const existing = await tx.payment.findFirst({
        where: {
          userId,
          tripPackageId,
          paymentMethod: PaymentMethod.PAYOS,
          status: PaymentStatus.PENDING,
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        include: paymentInclude,
      });
      if (existing) return { payment: existing, created: false };
      const payment = await tx.payment.create({
        data: {
          userId,
          tripPackageId,
          amount,
          paymentType: PaymentType.USER_TRIP_PACKAGE,
          paymentMethod: PaymentMethod.PAYOS,
          transactionCode: String(randomInt(10_000_000_000_000, 99_999_999_999_999)),
          status: PaymentStatus.PENDING,
          expiresAt: new Date(Date.now() + this.payosConfig.paymentTtlMinutes * 60_000),
        },
        include: paymentInclude,
      });
      return { payment, created: true };
    });
  }

  private expiryRunning = false;

  /**
   * Quét và đối soát định kỳ các thanh toán PENDING đã quá hạn.
   * Chạy mỗi 15 phút (thay vì 1 phút) để tránh thức database liên tục.
   * Lưu ý: Khi client mở giao diện thanh toán (getPayment) hoặc có webhook từ PayOS,
   * hệ thống đã tự động reconcile tức thì, cron này chỉ là dọn dẹp dự phòng (safety net).
   */
  @Cron('*/15 * * * *')
  async reconcileExpiredPayments(): Promise<void> {
    if (this.expiryRunning) return;
    this.expiryRunning = true;
    try {
      const leaseCutoff = new Date(Date.now() - 180_000);
      const legacyCutoff = new Date(Date.now() - this.payosConfig.paymentTtlMinutes * 60_000);
      const candidates = await this.prisma.payment.findMany({
        where: {
          status: PaymentStatus.PENDING,
          paymentMethod: PaymentMethod.PAYOS,
          updatedAt: { lt: leaseCutoff },
          OR: [
            { expiresAt: { lte: new Date() } },
            { expiresAt: null, createdAt: { lte: legacyCutoff } },
          ],
        },
        orderBy: [{ updatedAt: 'asc' }, { id: 'asc' }],
        take: 10,
        include: paymentInclude,
      });
      for (const payment of candidates) {
        // CAS lease prevents other replicas from picking the same row in this batch.
        const claimed = await this.prisma.payment.updateMany({
          where: { id: payment.id, status: PaymentStatus.PENDING, updatedAt: payment.updatedAt },
          data: { updatedAt: new Date() },
        });
        if (!claimed.count) continue;
        try {
          await this.reconcilePayment(payment);
        } catch {
          this.logger.warn('Could not reconcile expired payment ' + payment.id);
        }
      }
    } catch {
      this.logger.warn('Payment expiry batch could not complete');
    } finally {
      this.expiryRunning = false;
    }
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

    let remote: PayosPaymentLink;
    try {
      remote = await this.payos.getPaymentLink(payment.transactionCode);
    } catch (error) {
      // Only a definitive provider 404 can close an expired, never-initialized reservation.
      if (
        error instanceof NotFoundException &&
        !payment.providerPaymentId &&
        !payment.checkoutUrl &&
        payment.expiresAt &&
        payment.expiresAt.getTime() <= Date.now() &&
        payment.createdAt.getTime() < Date.now() - 60_000
      ) {
        await this.prisma.payment.updateMany({
          where: {
            id: payment.id,
            status: PaymentStatus.PENDING,
            providerPaymentId: null,
            checkoutUrl: null,
          },
          data: {
            status: PaymentStatus.EXPIRED,
            note: 'Expired checkout reservation; provider confirms link not found',
          },
        });
        return;
      }
      throw error;
    }
    this.assertRemoteMatches(payment, remote);

    let cancelledForExpiry = false;
    const expired = Boolean(payment.expiresAt && payment.expiresAt.getTime() <= Date.now());
    if (expired && remote.status === 'PENDING' && remote.amountPaid === 0) {
      try {
        remote = await this.payos.cancelPaymentLink(
          payment.transactionCode,
          'Payment deadline reached',
        );
        cancelledForExpiry = true;
      } catch {
        remote = await this.payos.getPaymentLink(payment.transactionCode);
      }
      this.assertRemoteMatches(payment, remote);
    }
    if (remote.status === 'PAID') {
      await this.completePayment(
        payment.transactionCode,
        remote.amount,
        remote.paymentLinkId,
        'SYNC',
      );
    } else if (remote.status === 'CANCELLED' || remote.status === 'EXPIRED') {
      await this.prisma.payment.updateMany({
        where: {
          id: payment.id,
          status: { notIn: [PaymentStatus.SUCCESS, PaymentStatus.REFUNDED] },
        },
        data: {
          status:
            cancelledForExpiry ||
            remote.status === 'EXPIRED' ||
            remote.cancellationReason === 'Payment deadline reached'
              ? PaymentStatus.EXPIRED
              : PaymentStatus.CANCELLED,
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
      returnUrl: this.payosConfig.returnUrl,
      cancelUrl: this.payosConfig.cancelUrl,
      tripPackage: {
        ...payment.tripPackage,
        price: payment.tripPackage.price.toNumber(),
      },
    };
  }
}
