import { ContentReportReason, ContentTargetType } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import {
  CreateContentReportDto,
  ModerationAction,
  ResolveContentReportDto,
} from './content-moderation.dto';

describe('Content moderation DTOs', () => {
  it('accepts a valid report and rejects an invalid target id', async () => {
    const valid = plainToInstance(CreateContentReportDto, {
      targetType: ContentTargetType.REVIEW,
      targetId: 10,
      reason: ContentReportReason.MISINFORMATION,
    });
    const invalid = plainToInstance(CreateContentReportDto, {
      targetType: ContentTargetType.REVIEW,
      targetId: 0,
      reason: ContentReportReason.MISINFORMATION,
    });

    await expect(validate(valid)).resolves.toHaveLength(0);
    expect((await validate(invalid)).some((error) => error.property === 'targetId')).toBe(true);
  });

  it('rejects a blank resolution note', async () => {
    const dto = plainToInstance(ResolveContentReportDto, {
      decision: 'RESOLVED',
      moderationAction: ModerationAction.HIDE,
      resolutionNote: '   ',
    });

    expect((await validate(dto)).some((error) => error.property === 'resolutionNote')).toBe(true);
  });
});
