import { createHmac } from 'crypto';
import { BadRequestException, BadGatewayException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { PayosGateway } from './payos.gateway';

describe('PayosGateway webhook verification', () => {
  const checksumKey = '1a54716c8f0efb2744fb28b6e38b25da7f67a925d98bc1c18bd8faaecadd7675';
  let gateway: PayosGateway;

  beforeEach(() => {
    gateway = new PayosGateway({
      getOrThrow: jest.fn().mockReturnValue({
        clientId: 'client',
        apiKey: 'api-key',
        checksumKey,
        returnUrl: 'http://localhost/success',
        cancelUrl: 'http://localhost/cancel',
        baseUrl: 'https://api-merchant.payos.vn',
        paymentTtlMinutes: 15,
        timeoutMs: 10000,
      }),
    } as unknown as ConfigService);
  });

  const documentedWebhook = {
    code: '00',
    desc: 'success',
    success: true,
    data: {
      orderCode: 123,
      amount: 3000,
      description: 'VQRIO123',
      accountNumber: '12345678',
      reference: 'TF230204212323',
      transactionDateTime: '2023-02-04 18:25:00',
      currency: 'VND',
      paymentLinkId: '124c33293c43417ab7879e14c8d9eb18',
      code: '00',
      desc: 'Thành công',
      counterAccountBankId: '',
      counterAccountBankName: '',
      counterAccountName: '',
      counterAccountNumber: '',
      virtualAccountName: '',
      virtualAccountNumber: '',
    },
    signature: '412e915d2871504ed31be63c8f62a149a4410d34c4c42affc9006ef9917eaa03',
  };

  it('accepts the official payOS signed webhook example', () => {
    expect(gateway.verifyWebhook(documentedWebhook)).toEqual(documentedWebhook);
  });

  it('rejects a webhook after its amount is changed', () => {
    const tampered = {
      ...documentedWebhook,
      data: { ...documentedWebhook.data, amount: 999999 },
    };
    expect(() => gateway.verifyWebhook(tampered)).toThrow(BadRequestException);
  });
  afterEach(() => jest.restoreAllMocks());

  it('cancels the exact order and verifies the signed provider response', async () => {
    const data = { id: 'provider-id', orderCode: 123, amount: 3000, status: 'CANCELLED' };
    const canonical = Object.entries(data)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => k + '=' + v)
      .join('&');
    const signature = createHmac('sha256', checksumKey).update(canonical).digest('hex');
    const request = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(
        new Response(JSON.stringify({ code: '00', data, signature }), { status: 200 }),
      );
    await expect(
      gateway.cancelPaymentLink('123', 'Payment deadline reached'),
    ).resolves.toMatchObject({ paymentLinkId: 'provider-id', status: 'CANCELLED' });
    expect(request).toHaveBeenCalledWith(
      'https://api-merchant.payos.vn/v2/payment-requests/123/cancel',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ cancellationReason: 'Payment deadline reached' }),
      }),
    );
  });

  it('rejects cancellation responses with a tampered signature', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          code: '00',
          data: { id: 'provider-id', status: 'CANCELLED' },
          signature: 'bad',
        }),
        { status: 200 },
      ),
    );
    await expect(gateway.cancelPaymentLink('123', 'Expired')).rejects.toThrow(BadGatewayException);
  });

  it('distinguishes a definitive missing link from a provider outage', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(new Response('{}', { status: 404 }))
      .mockResolvedValueOnce(new Response('{}', { status: 503 }));
    await expect(gateway.getPaymentLink('123')).rejects.toThrow(NotFoundException);
    await expect(gateway.getPaymentLink('123')).rejects.toThrow(BadGatewayException);
  });
});
