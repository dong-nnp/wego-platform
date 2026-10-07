import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import type { ClassConstructor } from 'class-transformer';
import { validate } from 'class-validator';

import { ListAdminPaymentsQueryDto } from './admin-payment.dto';
import { ListAdminPlacesQueryDto, ListClosureReportsQueryDto } from './admin-place.dto';
import { ListAdminUsersQueryDto } from './admin-user.dto';
import { ListAuditLogsQueryDto } from './list-audit-logs-query.dto';

const searchDtos: [string, ClassConstructor<{ search?: string }>][] = [
  ['users', ListAdminUsersQueryDto],
  ['places', ListAdminPlacesQueryDto],
  ['closure reports', ListClosureReportsQueryDto],
  ['payments', ListAdminPaymentsQueryDto],
  ['audit logs', ListAuditLogsQueryDto],
];

describe.each(searchDtos)('Admin %s search DTO', (_name, Dto) => {
  it('accepts and trims search under the API whitelist rules', async () => {
    const pipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    });

    await expect(
      pipe.transform({ search: '  Nguyễn  ' }, { type: 'query', metatype: Dto }),
    ).resolves.toEqual(expect.objectContaining({ search: 'Nguyễn' }));
  });

  it.each([undefined, '', '   ', 'a'.repeat(255)])(
    'accepts optional search: %s',
    async (search) => {
      const dto = plainToInstance(Dto, { search });

      await expect(validate(dto)).resolves.toHaveLength(0);
      expect(dto.search).toBe(search?.trim());
    },
  );

  it.each(['a'.repeat(256), ['Admin', 'User']])('rejects invalid search: %s', async (search) => {
    const pipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    });

    await expect(pipe.transform({ search }, { type: 'query', metatype: Dto })).rejects.toThrow(
      BadRequestException,
    );
  });
});
