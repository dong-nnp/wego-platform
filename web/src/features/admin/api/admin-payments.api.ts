import type {
  AdminPayment,
  AdminPaymentDetail,
  PaginatedResponse,
  PaymentStatus,
} from '../types/admin.types';
import { adminApiFetch, toQueryString } from './admin-api-client';

export function listAdminPayments(
  params: {
    page?: number;
    limit?: number;
    search?: string;
    status?: PaymentStatus;
    from?: string;
    to?: string;
    sort?: 'newest' | 'oldest';
  },
  signal?: AbortSignal,
) {
  return adminApiFetch<PaginatedResponse<AdminPayment>>(
    `/api/v1/admin/payments${toQueryString(params)}`,
    { signal },
  );
}

export function getAdminPayment(paymentId: number, signal?: AbortSignal) {
  return adminApiFetch<AdminPaymentDetail>(`/api/v1/admin/payments/${paymentId}`, { signal });
}

export function syncAdminPayment(paymentId: number, reason: string) {
  return adminApiFetch<AdminPayment>(`/api/v1/admin/payments/${paymentId}/sync`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}
