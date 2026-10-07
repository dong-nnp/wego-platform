import { ApiProperty } from '@nestjs/swagger';
import { UploadPurpose } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsEnum } from 'class-validator';

export class UploadImageQueryDto {
  @ApiProperty({ enum: UploadPurpose, example: UploadPurpose.AVATAR })
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  @IsEnum(UploadPurpose, {
    message: 'Purpose must be one of AVATAR, REVIEW, POST_COVER, POST_MEDIA',
  })
  purpose: UploadPurpose;
}
