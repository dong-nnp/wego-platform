import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsOptional } from 'class-validator';

export class AdminDashboardTractionQueryDto {
  @ApiPropertyOptional({
    description: 'Start date (inclusive, YYYY-MM-DD in Asia/Ho_Chi_Minh)',
    example: '2026-10-20',
  })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({
    description: 'End date (inclusive, YYYY-MM-DD in Asia/Ho_Chi_Minh)',
    example: '2026-11-27',
  })
  @IsOptional()
  @IsDateString()
  to?: string;
}
