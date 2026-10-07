import type { PaymentStatus, UserStatus } from '../types/admin.types';
import { listAdminPayments } from './admin-payments.api';
import { listAdminUsers } from './admin-users.api';

export interface StatusCount<T extends string> {
  status: T;
  count: number;
}

async function loadStatusCounts<T extends string>(
  statuses: readonly T[],
  load: (status: T) => Promise<{ meta: { total: number } }>,
): Promise<StatusCount<T>[]> {
  return Promise.all(
    statuses.map(async (status) => {
      const { meta } = await load(status);
      if (!Number.isSafeInteger(meta.total) || meta.total < 0) {
        throw new Error('Số liệu thống kê không hợp lệ. Vui lòng thử lại.');
      }
      return { status, count: meta.total };
    }),
  );
}

/** Use existing list totals, not the length of a sampled page or a full-data download. */
export function getDashboardUserCounts(signal?: AbortSignal) {
  return loadStatusCounts<UserStatus>(['ACTIVE', 'BANNED', 'DELETED'], (status) =>
    listAdminUsers({ page: 1, limit: 1, status }, signal),
  );
}

export function getDashboardPaymentCounts(signal?: AbortSignal) {
  return loadStatusCounts<PaymentStatus>(
    ['SUCCESS', 'PENDING', 'FAILED', 'CANCELLED', 'EXPIRED', 'REFUNDED'],
    (status) => listAdminPayments({ page: 1, limit: 1, status }, signal),
  );
}
