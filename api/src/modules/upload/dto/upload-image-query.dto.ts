import { ApiProperty } from '@nestjs/swagger';
import { UploadPurpose } from '@prisma/client';
import { IsEnum } from 'class-validator';

export class UploadImageQueryDto {
  @ApiProperty({ enum: UploadPurpose, example: UploadPurpose.AVATAR })
  @IsEnum(UploadPurpose, { message: 'Purpose must be one of AVATAR, REVIEW, POST_COVER' })
  purpose: UploadPurpose;
}
