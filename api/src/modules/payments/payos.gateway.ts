import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'crypto';

import type { AppConfig } from '../../config/configuration';
import type { PayosCreatePaymentInput, PayosPaymentLink, PayosWebhookBody } from './payos.types';

interface PayosEnvelope<T> {
  code: string;
  desc: string;
  data: T;
  signature: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Small, dependency-free client for the payOS Merchant payment-request API. */
@Injectable()
export class PayosGateway {
  private readonly config: AppConfig['payos'];

  constructor(configService: ConfigService) {
    this.config = configService.getOrThrow<AppConfig['payos']>('payos');
  }

  async createPaymentLink(input: PayosCreatePaymentInput): Promise<PayosPaymentLink> {
    const signature = this.sign({
      amount: input.amount,
      cancelUrl: input.cancelUrl,
      description: input.description,
      orderCode: input.orderCode,
      returnUrl: input.returnUrl,
    });

    const result = await this.request<PayosPaymentLink>('/v2/payment-requests', {
      method: 'POST',
      body: JSON.stringify({ ...input, signature }),
    });

    if (result.orderCode !== input.orderCode || result.amount !== input.amount) {
      throw new BadGatewayException('payOS returned payment data that does not match the order');
    }

    return result;
  }

  async getPaymentLink(orderCode: string): Promise<PayosPaymentLink> {
    const result = await this.request<PayosPaymentLink & { id?: string }>(
      `/v2/payment-requests/${encodeURIComponent(orderCode)}`,
      { method: 'GET' },
    );
    const paymentLinkId = result.paymentLinkId ?? result.id;
    if (!paymentLinkId) throw new BadGatewayException('payOS response is missing payment link id');
    return { ...result, paymentLinkId };
  }

  async cancelPaymentLink(orderCode: string, reason: string): Promise<PayosPaymentLink> {
    const result = await this.request<PayosPaymentLink & { id?: string }>(
      '/v2/payment-requests/' + encodeURIComponent(orderCode) + '/cancel',
      { method: 'POST', body: JSON.stringify({ cancellationReason: reason }) },
    );
    const paymentLinkId = result.paymentLinkId ?? result.id;
    if (!paymentLinkId) throw new BadGatewayException('payOS response is missing payment link id');
    return { ...result, paymentLinkId };
  }

  verifyWebhook(payload: unknown): PayosWebhookBody {
    if (!isRecord(payload) || !isRecord(payload.data) || typeof payload.signature !== 'string') {
      throw new BadRequestException('Invalid payOS webhook payload');
    }

    if (!this.hasValidSignature(payload.data, payload.signature)) {
      throw new BadRequestException('Invalid payOS webhook signature');
    }

    return payload as unknown as PayosWebhookBody;
  }

  private async request<T>(path: string, init: RequestInit): Promise<T> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.config.timeoutMs);

    try {
      const response = await fetch(`${this.config.baseUrl}${path}`, {
        ...init,
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'x-client-id': this.config.clientId,
          'x-api-key': this.config.apiKey,
          ...init.headers,
        },
      });
      if (response.status === 404 && init.method === 'GET')
        throw new NotFoundException('payOS payment link not found');
      const payload: unknown = await response.json().catch(() => null);

      if (!response.ok || !isRecord(payload) || payload.code !== '00' || !isRecord(payload.data)) {
        const description =
          isRecord(payload) && typeof payload.desc === 'string' ? payload.desc : '';
        throw new BadGatewayException(
          description ? `payOS request failed: ${description}` : 'payOS request failed',
        );
      }

      const envelope = payload as unknown as PayosEnvelope<T>;
      if (
        typeof envelope.signature !== 'string' ||
        !this.hasValidSignature(envelope.data as object, envelope.signature)
      ) {
        throw new BadGatewayException('payOS response signature is invalid');
      }

      return envelope.data;
    } catch (error) {
      if (error instanceof BadGatewayException || error instanceof NotFoundException) throw error;
      throw new BadGatewayException('Unable to reach payOS');
    } finally {
      clearTimeout(timeout);
    }
  }

  private hasValidSignature(data: object, signature: string): boolean {
    if (!/^[a-fA-F0-9]{64}$/.test(signature)) return false;
    const expected = Buffer.from(this.sign(data), 'hex');
    const actual = Buffer.from(signature, 'hex');
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  }

  /** Canonicalization follows payOS payment-request/webhook signature documentation. */
  private sign(data: object): string {
    const query = Object.entries(data)
      .filter(([, value]) => value !== undefined)
      .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
      .map(([key, originalValue]) => {
        let value: unknown = originalValue;
        if (Array.isArray(value)) {
          value = JSON.stringify(
            value.map((item) =>
              isRecord(item)
                ? Object.fromEntries(
                    Object.entries(item).sort(([left], [right]) =>
                      left < right ? -1 : left > right ? 1 : 0,
                    ),
                  )
                : item,
            ),
          );
        }
        if (value === null || value === 'null' || value === 'undefined') value = '';
        return `${key}=${String(value)}`;
      })
      .join('&');

    return createHmac('sha256', this.config.checksumKey).update(query).digest('hex');
  }
}
