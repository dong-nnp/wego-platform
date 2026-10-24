import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaymentStatus } from '@prisma/client';

import { NotificationDispatcherService } from '../notifications/notification-dispatcher.service';
import { PrismaService } from '../../prisma/prisma.service';
import { PayosGateway } from './payos.gateway';
import { PaymentsService } from './payments.service';

describe('PaymentsService webhook processing', () => {
  let service: PaymentsService;
  let prisma: {
    payment: { findUnique: jest.Mock; updateMany: jest.Mock };
    user: { update: jest.Mock };
    tripQuotaLog: { create: jest.Mock };
    $transaction: jest.Mock;
  };
  let payos: { verifyWebhook: jest.Mock };

  const webhook = {
    code: '00',
    desc: 'success',
    success: true,
    signature: 'signed',
    data: {
      orderCode: 12345678901234,
      amount: 3000,
      description: '4FR5HUGNF',
      accountNumber: '12345678',
      reference: 'BANK-REFERENCE',
      transactionDateTime: '2026-09-26 20:00:00',
      currency: 'VND',
      paymentLinkId: 'payos-link-id',
      code: '00',
      desc: 'success',
    },
  };

  const pendingPayment = {
    id: 7,
    userId: 2,
    status: PaymentStatus.PENDING,
    amount: { toNumber: () => 3000 },
    tripPackage: { tripCount: 5 },
  };

  beforeEach(() => {
    prisma = {
      payment: {
        findUnique: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      user: {
        update: jest.fn().mockResolvedValue({ remainingTrips: 8 }),
      },
      tripQuotaLog: {
        create: jest.fn().mockResolvedValue({}),
      },
      $transaction: jest.fn(async (callback: (tx: typeof prisma) => unknown) => callback(prisma)),
    };
    payos = { verifyWebhook: jest.fn().mockReturnValue(webhook) };
    service = new PaymentsService(
      prisma as unknown as PrismaService,
      payos as unknown as PayosGateway,
      {
        getOrThrow: jest.fn().mockReturnValue({
          returnUrl: 'http://localhost/success',
          cancelUrl: 'http://localhost/cancel',
          paymentTtlMinutes: 15,
        }),
      } as unknown as ConfigService,
    );
  });

  it('atomically completes a payment and grants its trip quota', async () => {
    prisma.payment.findUnique
      .mockResolvedValueOnce({ providerPaymentId: 'payos-link-id' })
      .mockResolvedValueOnce(pendingPayment);

    await expect(service.handleWebhook(webhook)).resolves.toEqual({
      success: true,
      processed: true,
    });
    expect(prisma.payment.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: 7 }),
        data: expect.objectContaining({ status: PaymentStatus.SUCCESS }),
      }),
    );
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { remainingTrips: { increment: 5 } } }),
    );
    expect(prisma.tripQuotaLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ beforeTrips: 3, changeTrips: 5, afterTrips: 8 }),
    });
  });

  it('does not grant quota again for a duplicate successful webhook', async () => {
    prisma.payment.findUnique
      .mockResolvedValueOnce({ providerPaymentId: 'payos-link-id' })
      .mockResolvedValueOnce({ ...pendingPayment, status: PaymentStatus.SUCCESS });

    await expect(service.handleWebhook(webhook)).resolves.toEqual({
      success: true,
      processed: false,
    });
    expect(prisma.payment.updateMany).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.tripQuotaLog.create).not.toHaveBeenCalled();
  });

  it('enqueues transactional outbox notification with PAYMENT:id:SUCCESS key', async () => {
    const mockDispatcher = { enqueueOutbox: jest.fn().mockResolvedValue({}) };
    const serviceWithDispatcher = new PaymentsService(
      prisma as unknown as PrismaService,
      payos as unknown as PayosGateway,
      {
        getOrThrow: jest.fn().mockReturnValue({
          returnUrl: 'http://localhost/success',
          cancelUrl: 'http://localhost/cancel',
          paymentTtlMinutes: 15,
        }),
      } as unknown as ConfigService,
      mockDispatcher as unknown as NotificationDispatcherService,
    );

    prisma.payment.findUnique
      .mockResolvedValueOnce({ providerPaymentId: 'payos-link-id' })
      .mockResolvedValueOnce({
        ...pendingPayment,
        tripPackage: { name: 'Gói 5 chuyến đi', tripCount: 5 },
      });

    await expect(serviceWithDispatcher.handleWebhook(webhook)).resolves.toEqual({
      success: true,
      processed: true,
    });

    expect(mockDispatcher.enqueueOutbox).toHaveBeenCalledWith(
      expect.objectContaining({
        eventKey: 'PAYMENT:7:SUCCESS',
        eventType: 'PAYMENT_SUCCESS',
        payload: expect.objectContaining({
          userId: 2,
          eventKey: 'PAYMENT:7:SUCCESS',
        }),
      }),
      expect.anything(),
    );
  });

  it('rejects a signed webhook whose amount differs from the database order', async () => {
    prisma.payment.findUnique
      .mockResolvedValueOnce({ providerPaymentId: 'payos-link-id' })
      .mockResolvedValueOnce({ ...pendingPayment, amount: { toNumber: () => 4000 } });

    await expect(service.handleWebhook(webhook)).rejects.toThrow(BadRequestException);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('acknowledges the signed sample webhook used by payOS during URL confirmation', async () => {
    prisma.payment.findUnique.mockResolvedValueOnce(null);

    await expect(service.handleWebhook(webhook)).resolves.toEqual({
      success: true,
      processed: false,
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

describe('PaymentsService payment status reconciliation', () => {
  const pendingPayment = {
    id: 7,
    userId: 2,
    tripPackageId: 1,
    transactionCode: '12345678901234',
    providerPaymentId: 'payos-link-id',
    amount: { toNumber: () => 39000 },
    paymentMethod: 'PAYOS',
    status: PaymentStatus.PENDING,
    checkoutUrl: 'https://pay.payos.vn/web/test',
    expiresAt: null,
    paidAt: null,
    createdAt: new Date('2026-09-28T09:22:14.163Z'),
    tripPackage: {
      id: 1,
      code: 'STARTER',
      name: 'Starter Pack',
      tripCount: 3,
      price: { toNumber: () => 39000 },
      description: null,
    },
  };

  function createService() {
    const prisma = {
      payment: { findFirst: jest.fn().mockResolvedValue(pendingPayment) },
    };
    const payos = {};
    const service = new PaymentsService(
      prisma as unknown as PrismaService,
      payos as unknown as PayosGateway,
      {
        getOrThrow: jest.fn().mockReturnValue({
          returnUrl: 'http://localhost/success',
          cancelUrl: 'http://localhost/cancel',
          paymentTtlMinutes: 15,
        }),
      } as unknown as ConfigService,
    );
    return { service };
  }

  it('automatically reconciles a pending payment when its status is requested', async () => {
    const { service } = createService();
    const synced = { ...pendingPayment, status: PaymentStatus.SUCCESS };
    const syncSpy = jest
      .spyOn(service, 'syncPayment')
      .mockResolvedValue(synced as unknown as Awaited<ReturnType<PaymentsService['getPayment']>>);

    await expect(service.getPayment(2, 7)).resolves.toEqual(synced);
    expect(syncSpy).toHaveBeenCalledWith(2, 7);
  });

  it('returns the local pending status when automatic reconciliation is temporarily unavailable', async () => {
    const { service } = createService();
    jest.spyOn(service, 'syncPayment').mockRejectedValue(new Error('payOS timeout'));

    await expect(service.getPayment(2, 7)).resolves.toMatchObject({
      id: 7,
      status: PaymentStatus.PENDING,
    });
  });
});

describe('PaymentsService administrator reconciliation', () => {
  it('uses the payOS state and never accepts a desired status from the caller', async () => {
    const pendingPayment = {
      id: 7,
      userId: 2,
      tripPackageId: 1,
      transactionCode: '12345678901234',
      providerPaymentId: 'payos-link-id',
      amount: { toNumber: () => 39000 },
      paymentMethod: 'PAYOS',
      status: PaymentStatus.PENDING,
      checkoutUrl: 'https://pay.payos.vn/web/test',
      expiresAt: null,
      paidAt: null,
      createdAt: new Date('2026-09-28T09:22:14.163Z'),
      tripPackage: {
        id: 1,
        code: 'STARTER',
        name: 'Starter Pack',
        tripCount: 3,
        price: { toNumber: () => 39000 },
        description: null,
      },
    };
    const prisma = {
      payment: {
        findUnique: jest
          .fn()
          .mockResolvedValueOnce(pendingPayment)
          .mockResolvedValueOnce({ ...pendingPayment, status: PaymentStatus.CANCELLED }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    const payos = {
      getPaymentLink: jest.fn().mockResolvedValue({
        orderCode: 12345678901234,
        amount: 39000,
        paymentLinkId: 'payos-link-id',
        status: 'CANCELLED',
      }),
    };
    const service = new PaymentsService(
      prisma as unknown as PrismaService,
      payos as unknown as PayosGateway,
      {
        getOrThrow: jest.fn().mockReturnValue({
          returnUrl: 'http://localhost/success',
          cancelUrl: 'http://localhost/cancel',
          paymentTtlMinutes: 15,
        }),
      } as unknown as ConfigService,
    );

    await expect(service.syncPaymentForAdmin(7)).resolves.toMatchObject({
      id: 7,
      status: PaymentStatus.CANCELLED,
    });
    expect(payos.getPaymentLink).toHaveBeenCalledWith('12345678901234');
    expect(prisma.payment.updateMany).toHaveBeenCalledWith({
      where: { id: 7, status: { notIn: [PaymentStatus.SUCCESS, PaymentStatus.REFUNDED] } },
      data: {
        status: PaymentStatus.CANCELLED,
        providerPaymentId: 'payos-link-id',
      },
    });
  });
});
