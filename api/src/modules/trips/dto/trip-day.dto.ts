import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateTripDayDto {
  @ApiPropertyOptional({
    description: 'Tiêu đề ngày (ví dụ: Khám phá Bà Nà Hills)',
    example: 'Ngày 4: Khám phá Bà Nà Hills',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  title?: string;

  @ApiPropertyOptional({
    description: 'Ngày diễn ra theo chuẩn ISO Date (YYYY-MM-DD)',
    example: '2026-10-04',
  })
  @IsOptional()
  @IsDateString()
  date?: string;

  @ApiPropertyOptional({
    description: 'Ghi chú cho ngày',
    example: 'Chuẩn bị áo ấm đi cáp treo',
  })
  @IsOptional()
  @IsString()
  note?: string;
}
