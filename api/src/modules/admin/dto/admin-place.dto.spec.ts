import { ClosureReportReason } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import {
  ChangePlaceCurationDto,
  CreateClosureReportDto,
  ListAdminPlacesQueryDto,
  ResolveClosureReportDto,
} from './admin-place.dto';

describe('Admin place DTOs', () => {
  it('transforms the isCurated query value to a boolean', async () => {
    const dto = plainToInstance(ListAdminPlacesQueryDto, { isCurated: 'false' });

    await expect(validate(dto)).resolves.toHaveLength(0);
    expect(dto.isCurated).toBe(false);
  });

  it('rejects a whitespace-only curation reason', async () => {
    const dto = plainToInstance(ChangePlaceCurationDto, {
      isCurated: true,
      reason: '   ',
    });

    expect((await validate(dto)).some((error) => error.property === 'reason')).toBe(true);
  });

  it('accepts a valid closure report reason', async () => {
    const dto = plainToInstance(CreateClosureReportDto, {
      reason: ClosureReportReason.CLOSED_TEMPORARILY,
      comment: 'The entrance is closed',
    });

    await expect(validate(dto)).resolves.toHaveLength(0);
  });

  it('rejects a blank closure resolution note', async () => {
    const dto = plainToInstance(ResolveClosureReportDto, {
      decision: 'DISMISS',
      resolutionNote: '   ',
    });

    expect((await validate(dto)).some((error) => error.property === 'resolutionNote')).toBe(true);
  });
});
