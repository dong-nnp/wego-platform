import { apiFetch } from '@/lib/api-client';
import type { TripPackage, CreatePaymentResponse, PaymentResponse } from '@/lib/types/api.types';

export const paymentsApi = {
  getPackages(): Promise<TripPackage[]> {
    return apiFetch<TripPackage[]>('/api/v1/payments/packages', undefined, { skipAuth: true });
  },

  createCheckout(tripPackageId: number): Promise<CreatePaymentResponse> {
    return apiFetch<CreatePaymentResponse>('/api/v1/payments/payos/checkout', {
      method: 'POST',
      body: JSON.stringify({ tripPackageId }),
    });
  },

  syncPayment(paymentId: number): Promise<PaymentResponse> {
    return apiFetch<PaymentResponse>(`/api/v1/payments/${paymentId}/sync`, { method: 'POST' });
  },

  getPayment(paymentId: number): Promise<PaymentResponse> {
    return apiFetch<PaymentResponse>(`/api/v1/payments/${paymentId}`);
  },
};
