import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { ListNotificationsQueryDto } from './list-notifications-query.dto';

describe('ListNotificationsQueryDto', () => {
  it.each([
    ['true', true],
    ['false', false],
  ])('parses isRead=%s as %s', async (input, expected) => {
    const dto = plainToInstance(ListNotificationsQueryDto, { isRead: input });
    await expect(validate(dto)).resolves.toHaveLength(0);
    expect(dto.isRead).toBe(expected);
  });

  it('applies documented pagination defaults', async () => {
    const dto = plainToInstance(ListNotificationsQueryDto, {});
    await expect(validate(dto)).resolves.toHaveLength(0);
    expect(dto).toMatchObject({ limit: 20, offset: 0 });
  });

  it('rejects invalid booleans and pagination values', async () => {
    const dto = plainToInstance(ListNotificationsQueryDto, {
      isRead: 'yes',
      limit: 0,
      offset: -1,
    });
    expect(await validate(dto)).toHaveLength(3);
  });
});
