import { PaymentStatus } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { ListAdminPaymentsQueryDto, SyncAdminPaymentDto } from './admin-payment.dto';

describe('Admin payment DTOs', () => {
  it('accepts supported payment filters', async () => {
    const dto = plainToInstance(ListAdminPaymentsQueryDto, {
      page: '2',
      limit: '10',
      status: PaymentStatus.PENDING,
      sort: 'oldest',
    });

    await expect(validate(dto)).resolves.toHaveLength(0);
    expect(dto).toEqual(expect.objectContaining({ page: 2, limit: 10 }));
  });

  it('rejects a whitespace-only sync reason', async () => {
    const dto = plainToInstance(SyncAdminPaymentDto, { reason: '   ' });

    expect((await validate(dto)).some((error) => error.property === 'reason')).toBe(true);
  });
});
