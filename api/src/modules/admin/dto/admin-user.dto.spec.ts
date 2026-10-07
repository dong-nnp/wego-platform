import { UserStatus } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { AdjustUserCreditDto, ChangeUserStatusDto } from './admin-user.dto';

describe('Admin user DTOs', () => {
  it('rejects a zero credit adjustment', async () => {
    const dto = plainToInstance(AdjustUserCreditDto, { changeTrips: 0, reason: 'Correction' });
    const errors = await validate(dto);

    expect(errors.some((error) => error.property === 'changeTrips')).toBe(true);
  });

  it('trims and rejects a whitespace-only reason', async () => {
    const dto = plainToInstance(ChangeUserStatusDto, {
      status: UserStatus.BANNED,
      reason: '   ',
    });
    const errors = await validate(dto);

    expect(errors.some((error) => error.property === 'reason')).toBe(true);
  });
});
