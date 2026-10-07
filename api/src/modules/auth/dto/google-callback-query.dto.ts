import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class GoogleCallbackQueryDto {
  @ApiProperty({ description: 'Authorization code Google appended to the redirect' })
  @IsString()
  @IsNotEmpty()
  code: string;

  @ApiPropertyOptional({
    description: 'Opaque value echoed back unchanged, ignored by login/register',
  })
  @IsOptional()
  @IsString()
  state?: string;
}
