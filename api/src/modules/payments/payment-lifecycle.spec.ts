import { BadGatewayException, ConflictException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaymentMethod, PaymentStatus, PaymentType, Prisma, TripPackageCode } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { PayosGateway } from './payos.gateway';
import { PaymentsService } from './payments.service';

const now = new Date('2026-10-24T10:00:00Z');
const pack = {
  id: 1,
  code: TripPackageCode.STARTER,
  name: 'Starter',
  tripCount: 3,
  price: new Prisma.Decimal(29000),
  description: null,
};
const makePayment = () => ({
  id: 7,
  userId: 2,
  tripPackageId: 1,
  tripPackage: pack,
  paymentType: PaymentType.USER_TRIP_PACKAGE,
  paymentMethod: PaymentMethod.PAYOS,
  amount: new Prisma.Decimal(29000),
  transactionCode: '12345678901234',
  providerPaymentId: 'provider-id' as string | null,
  checkoutUrl: 'https://pay.payos.vn/web/provider-id' as string | null,
  status: PaymentStatus.PENDING as PaymentStatus,
  note: null,
  createdAt: new Date(now.getTime() - 600_000),
  updatedAt: new Date(now.getTime() - 240_000),
  expiresAt: new Date(now.getTime() + 300_000) as Date | null,
  paidAt: null,
});

function setup(initial = makePayment()) {
  let payment = initial;
  const remote = {
    orderCode: 12345678901234,
    paymentLinkId: 'provider-id',
    amount: 29000,
    status: 'PENDING',
    amountPaid: 0,
  };
  const prisma = {
    $queryRaw: jest.fn().mockResolvedValue([{ locked: 1 }]),
    tripPackage: { findFirst: jest.fn().mockResolvedValue(pack) },
    payment: {
      findFirst: jest.fn().mockImplementation(async () => payment),
      findUnique: jest.fn().mockImplementation(async () => payment),
      findMany: jest.fn().mockImplementation(async () => [payment]),
      create: jest.fn().mockImplementation(async ({ data }: { data: Partial<typeof payment> }) => {
        payment = {
          ...payment,
          ...data,
          amount: new Prisma.Decimal(data.amount ?? payment.amount),
          checkoutUrl: null,
          providerPaymentId: null,
          createdAt: now,
          updatedAt: now,
        };
        return payment;
      }),
      updateMany: jest
        .fn()
        .mockImplementation(async ({ data }: { data: Partial<typeof payment> }) => {
          payment = { ...payment, ...data };
          return { count: 1 };
        }),
    },
    user: { update: jest.fn().mockResolvedValue({ remainingTrips: 8 }) },
    tripQuotaLog: { create: jest.fn().mockResolvedValue({}) },
    $transaction: jest.fn(),
  };
  // Serialize DB transactions to emulate the advisory lock, never provider calls.
  let previous: Promise<unknown> = Promise.resolve();
  prisma.$transaction.mockImplementation((callback: (tx: typeof prisma) => Promise<unknown>) => {
    const result = previous.then(() => callback(prisma));
    previous = result.catch(() => undefined);
    return result;
  });
  const gateway = {
    getPaymentLink: jest.fn().mockResolvedValue(remote),
    createPaymentLink: jest.fn().mockImplementation(async (input: { orderCode: number }) => ({
      ...remote,
      orderCode: input.orderCode,
      checkoutUrl: 'https://pay.payos.vn/web/provider-id',
    })),
    cancelPaymentLink: jest.fn().mockResolvedValue({ ...remote, status: 'CANCELLED' }),
  };
  const service = new PaymentsService(
    prisma as unknown as PrismaService,
    gateway as unknown as PayosGateway,
    {
      getOrThrow: () => ({
        paymentTtlMinutes: 15,
        returnUrl: 'http://localhost:3001/payment/success',
        cancelUrl: 'http://localhost:3001/payment/cancel',
      }),
    } as unknown as ConfigService,
  );
  return { service, prisma, gateway, current: () => payment };
}

describe('Payment checkout lifecycle', () => {
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
    jest.setSystemTime(now);
  });
  afterEach(() => jest.useRealTimers());

  it('resumes an owned pending checkout without creating a link or extending its deadline', async () => {
    const { service, prisma, gateway } = setup();
    const result = await service.createCheckout(
      { id: 2, email: 'test@example.com' },
      { tripPackageId: 1 },
    );
    expect(result).toMatchObject({
      id: 7,
      transactionCode: '12345678901234',
      expiresAt: new Date(now.getTime() + 300_000),
    });
    expect(gateway.createPaymentLink).not.toHaveBeenCalled();
    expect(prisma.payment.create).not.toHaveBeenCalled();
    expect(prisma.payment.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 2, tripPackageId: 1, paymentMethod: 'PAYOS', status: 'PENDING' },
      }),
    );
  });

  it('creates a new reservation using the configured TTL, without provider work inside the transaction', async () => {
    const { service, prisma, gateway } = setup();
    prisma.payment.findFirst.mockResolvedValueOnce(null);
    const result = await service.createCheckout(
      { id: 2, email: 'test@example.com' },
      { tripPackageId: 1 },
    );
    expect(result.expiresAt).toEqual(new Date(now.getTime() + 900_000));
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    expect(gateway.createPaymentLink).toHaveBeenCalledWith(
      expect.objectContaining({
        expiredAt: Math.floor(now.getTime() / 1000) + 900,
      }),
    );
  });

  it('concurrent requests share the same reserved orderCode and do not start another creation', async () => {
    const fresh = makePayment();
    fresh.checkoutUrl = null;
    fresh.providerPaymentId = null;
    fresh.updatedAt = now;
    const { service, prisma, gateway } = setup(fresh);
    prisma.payment.findFirst.mockResolvedValueOnce(null);
    let release!: (value: object) => void;
    gateway.createPaymentLink.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );
    const first = service.createCheckout({ id: 2, email: 'a@a.test' }, { tripPackageId: 1 });
    for (let i = 0; i < 10; i++) await Promise.resolve();
    gateway.getPaymentLink.mockRejectedValueOnce(new BadGatewayException('not ready'));
    await expect(
      service.createCheckout({ id: 2, email: 'a@a.test' }, { tripPackageId: 1 }),
    ).rejects.toThrow(ConflictException);
    const orderCode = gateway.createPaymentLink.mock.calls[0][0].orderCode;
    release({
      orderCode,
      amount: 29000,
      paymentLinkId: 'provider-id',
      status: 'PENDING',
      checkoutUrl: 'https://pay.payos.vn/web/provider-id',
    });
    await first;
    expect(prisma.payment.create).toHaveBeenCalledTimes(1);
    expect(gateway.createPaymentLink).toHaveBeenCalledTimes(1);
  });

  it('creation timeout recovers the same provider order and does not fail the reservation', async () => {
    const { service, prisma, gateway, current } = setup();
    prisma.payment.findFirst.mockResolvedValueOnce(null);
    gateway.createPaymentLink.mockRejectedValueOnce(new BadGatewayException('timeout'));
    gateway.getPaymentLink.mockImplementationOnce(async () => ({
      orderCode: Number(current().transactionCode),
      amount: 29000,
      paymentLinkId: 'provider-id',
      status: 'PENDING',
    }));
    const result = await service.createCheckout({ id: 2, email: 'a@a.test' }, { tripPackageId: 1 });
    expect(result.checkoutUrl).toBe('https://pay.payos.vn/web/provider-id');
    expect(current().status).toBe(PaymentStatus.PENDING);
  });

  it('provider outage does not create another order or pretend it was canceled', async () => {
    const { service, gateway, prisma } = setup();
    gateway.getPaymentLink.mockRejectedValueOnce(new BadGatewayException('offline'));
    await expect(
      service.createCheckout({ id: 2, email: 'a@a.test' }, { tripPackageId: 1 }),
    ).rejects.toThrow();
    expect(prisma.payment.create).not.toHaveBeenCalled();
    expect(prisma.payment.updateMany).not.toHaveBeenCalled();
  });

  it('does not reuse a pending order after the package price changed', async () => {
    const old = makePayment();
    old.amount = new Prisma.Decimal(10000);
    const { service, gateway } = setup(old);
    gateway.getPaymentLink.mockResolvedValueOnce({
      orderCode: 12345678901234,
      paymentLinkId: 'provider-id',
      amount: 10000,
      status: 'PENDING',
    });
    await expect(
      service.createCheckout({ id: 2, email: 'a@a.test' }, { tripPackageId: 1 }),
    ).rejects.toThrow(ConflictException);
    expect(gateway.createPaymentLink).not.toHaveBeenCalled();
  });

  it('cancels an unpaid overdue provider link and records EXPIRED without touching paid/refunded rows', async () => {
    const expired = makePayment();
    expired.expiresAt = new Date(now.getTime() - 1);
    const { service, gateway, prisma } = setup(expired);
    await expect(service.syncPayment(2, 7)).resolves.toMatchObject({ status: 'EXPIRED' });
    expect(gateway.cancelPaymentLink).toHaveBeenCalledWith(
      '12345678901234',
      'Payment deadline reached',
    );
    expect(prisma.payment.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 7, status: { notIn: ['SUCCESS', 'REFUNDED'] } },
      }),
    );
  });

  it('a PAID response wins a race with cancellation and credits the user once', async () => {
    const expired = makePayment();
    expired.expiresAt = new Date(now.getTime() - 1);
    const { service, gateway, prisma } = setup(expired);
    gateway.cancelPaymentLink.mockRejectedValueOnce(new BadGatewayException('already paid'));
    gateway.getPaymentLink
      .mockResolvedValueOnce({
        orderCode: 12345678901234,
        paymentLinkId: 'provider-id',
        amount: 29000,
        status: 'PENDING',
        amountPaid: 0,
      })
      .mockResolvedValueOnce({
        orderCode: 12345678901234,
        paymentLinkId: 'provider-id',
        amount: 29000,
        status: 'PAID',
      });
    await expect(service.syncPayment(2, 7)).resolves.toMatchObject({ status: 'SUCCESS' });
    await service.syncPayment(2, 7);
    expect(prisma.user.update).toHaveBeenCalledTimes(1);
    expect(prisma.tripQuotaLog.create).toHaveBeenCalledTimes(1);
  });

  it.each([
    { status: 'PROCESSING', amountPaid: 0 },
    { status: 'PENDING', amountPaid: 10000 },
  ])('does not cancel money already processing: %j', async (remote) => {
    const expired = makePayment();
    expired.expiresAt = new Date(now.getTime() - 1);
    const { service, gateway, current } = setup(expired);
    gateway.getPaymentLink.mockResolvedValueOnce({
      orderCode: 12345678901234,
      paymentLinkId: 'provider-id',
      amount: 29000,
      ...remote,
    });
    await service.syncPayment(2, 7);
    expect(gateway.cancelPaymentLink).not.toHaveBeenCalled();
    expect(current().status).toBe('PENDING');
  });

  it('does not guess a missing legacy deadline or cancel based only on creation time', async () => {
    const legacy = makePayment();
    legacy.expiresAt = null;
    const { service, gateway } = setup(legacy);
    await service.syncPayment(2, 7);
    expect(gateway.cancelPaymentLink).not.toHaveBeenCalled();
  });

  it('expires an uninitialized reservation only after a definitive provider not-found response', async () => {
    const orphan = makePayment();
    orphan.providerPaymentId = null;
    orphan.checkoutUrl = null;
    orphan.expiresAt = new Date(now.getTime() - 1);
    const { service, gateway } = setup(orphan);
    gateway.getPaymentLink.mockRejectedValueOnce(new NotFoundException());
    await expect(service.syncPayment(2, 7)).resolves.toMatchObject({ status: 'EXPIRED' });
  });

  it('expiry batch skips a lease claimed by another instance', async () => {
    const { service, prisma, gateway } = setup();
    prisma.payment.updateMany.mockResolvedValueOnce({ count: 0 });
    await service.reconcileExpiredPayments();
    expect(gateway.getPaymentLink).not.toHaveBeenCalled();
  });

  it('expiry batch processes claimed rows and isolates provider failures', async () => {
    const { service, prisma, gateway } = setup();
    prisma.payment.findMany.mockResolvedValueOnce([makePayment(), { ...makePayment(), id: 8 }]);
    gateway.getPaymentLink.mockRejectedValueOnce(new BadGatewayException('temporary outage'));
    await service.reconcileExpiredPayments();
    expect(gateway.getPaymentLink).toHaveBeenCalledTimes(2);
  });
  it('keeps a provider-confirmed manual cancellation distinct from expiry', async () => {
    const expired = makePayment();
    expired.expiresAt = new Date(now.getTime() - 1);
    const { service, gateway } = setup(expired);
    gateway.getPaymentLink.mockResolvedValueOnce({
      orderCode: 12345678901234,
      amount: 29000,
      paymentLinkId: 'provider-id',
      status: 'CANCELLED',
      cancellationReason: 'User requested cancellation',
    });
    await expect(service.syncPayment(2, 7)).resolves.toMatchObject({ status: 'CANCELLED' });
  });

  it('recovers an abandoned initialization using the original orderCode', async () => {
    const orphan = makePayment();
    orphan.checkoutUrl = null;
    orphan.providerPaymentId = null;
    const { service, gateway, prisma } = setup(orphan);
    gateway.getPaymentLink.mockRejectedValueOnce(new BadGatewayException('not ready'));
    await expect(
      service.createCheckout({ id: 2, email: 'a@a.test' }, { tripPackageId: 1 }),
    ).resolves.toMatchObject({ id: 7, transactionCode: '12345678901234' });
    expect(prisma.payment.create).not.toHaveBeenCalled();
    expect(gateway.createPaymentLink).toHaveBeenCalledWith(
      expect.objectContaining({ orderCode: 12345678901234 }),
    );
  });

  it('an unverified overdue reservation stays pending during a provider outage', async () => {
    const orphan = makePayment();
    orphan.checkoutUrl = null;
    orphan.providerPaymentId = null;
    orphan.expiresAt = new Date(now.getTime() - 1);
    const { service, gateway, current } = setup(orphan);
    gateway.getPaymentLink.mockRejectedValueOnce(new BadGatewayException('offline'));
    await expect(service.syncPayment(2, 7)).rejects.toThrow();
    expect(current().status).toBe('PENDING');
  });
  it('an overdue link-less order already paid returns its result instead of creating another purchase', async () => {
    const orphan = makePayment();
    orphan.checkoutUrl = null;
    orphan.providerPaymentId = null;
    orphan.expiresAt = new Date(now.getTime() - 1);
    const { service, gateway, prisma } = setup(orphan);
    gateway.getPaymentLink.mockResolvedValueOnce({
      orderCode: 12345678901234,
      amount: 29000,
      paymentLinkId: 'provider-id',
      status: 'PAID',
    });
    await expect(
      service.createCheckout({ id: 2, email: 'a@a.test' }, { tripPackageId: 1 }),
    ).resolves.toMatchObject({ status: 'SUCCESS', id: 7 });
    expect(prisma.payment.create).not.toHaveBeenCalled();
    expect(gateway.createPaymentLink).not.toHaveBeenCalled();
  });

  it('does not assume a missing amountPaid means zero', async () => {
    const expired = makePayment();
    expired.expiresAt = new Date(now.getTime() - 1);
    const { service, gateway } = setup(expired);
    gateway.getPaymentLink.mockResolvedValueOnce({
      orderCode: 12345678901234,
      amount: 29000,
      paymentLinkId: 'provider-id',
      status: 'PENDING',
    });
    await service.syncPayment(2, 7);
    expect(gateway.cancelPaymentLink).not.toHaveBeenCalled();
  });
});
