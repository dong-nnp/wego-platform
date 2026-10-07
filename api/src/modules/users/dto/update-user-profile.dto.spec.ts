import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { UpdateUserProfileDto } from './update-user-profile.dto';

describe('UpdateUserProfileDto', () => {
  it('accepts values and null for nullable fields', async () => {
    const dto = plainToInstance(UpdateUserProfileDto, {
      fullName: '  Nguyen Van A  ',
      avatarUrl: null,
      phoneNumber: '+84912345678',
      dateOfBirth: '2000-01-01',
      gender: null,
    });

    await expect(validate(dto)).resolves.toHaveLength(0);
    expect(dto.fullName).toBe('Nguyen Van A');
  });

  it('rejects null or blank fullName', async () => {
    const nullName = plainToInstance(UpdateUserProfileDto, { fullName: null });
    const blankName = plainToInstance(UpdateUserProfileDto, { fullName: '   ' });

    await expect(validate(nullName)).resolves.not.toHaveLength(0);
    await expect(validate(blankName)).resolves.not.toHaveLength(0);
  });

  it('requires E.164 phone numbers and date-only birth dates', async () => {
    const dto = plainToInstance(UpdateUserProfileDto, {
      phoneNumber: '0912345678',
      dateOfBirth: '2000-01-01T00:00:00.000Z',
    });

    const errors = await validate(dto);
    expect(errors.map((error) => error.property).sort()).toEqual(['dateOfBirth', 'phoneNumber']);
  });
});
