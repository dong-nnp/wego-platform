import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  BusinessStatus,
  CacheStatus,
  ClosureReportReason,
  ClosureReportStatus,
} from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

const toBoolean = ({ value }: { value: unknown }): unknown => {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return value;
};

export const ADMIN_PLACE_SORTS = ['updated_desc', 'updated_asc', 'newest', 'name'] as const;
export type AdminPlaceSort = (typeof ADMIN_PLACE_SORTS)[number];

export class ListAdminPlacesQueryDto {
  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;

  @ApiPropertyOptional({
    description: 'Case-insensitive substring search by place name or address',
    maxLength: 255,
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(255)
  search?: string;

  @ApiPropertyOptional({ enum: BusinessStatus })
  @IsOptional()
  @IsEnum(BusinessStatus)
  businessStatus?: BusinessStatus;

  @ApiPropertyOptional({ enum: CacheStatus })
  @IsOptional()
  @IsEnum(CacheStatus)
  cacheStatus?: CacheStatus;

  @ApiPropertyOptional({ type: Boolean })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  isCurated?: boolean;

  @ApiPropertyOptional({ enum: ADMIN_PLACE_SORTS, default: 'updated_desc' })
  @IsOptional()
  @IsIn(ADMIN_PLACE_SORTS)
  sort: AdminPlaceSort = 'updated_desc';
}

export class ChangePlaceCurationDto {
  @ApiProperty()
  @IsBoolean()
  isCurated: boolean;

  @ApiProperty({ minLength: 1, maxLength: 1000 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  reason: string;
}

export class CreateClosureReportDto {
  @ApiProperty({ enum: ClosureReportReason })
  @IsEnum(ClosureReportReason)
  reason: ClosureReportReason;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  comment?: string;
}

export const CLOSURE_REPORT_SORTS = ['most_reported', 'newest', 'oldest'] as const;
export type ClosureReportSort = (typeof CLOSURE_REPORT_SORTS)[number];

export class ListClosureReportsQueryDto {
  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;

  @ApiPropertyOptional({ enum: ClosureReportStatus, default: ClosureReportStatus.PENDING })
  @IsOptional()
  @IsEnum(ClosureReportStatus)
  status: ClosureReportStatus = ClosureReportStatus.PENDING;

  @ApiPropertyOptional({ enum: ClosureReportReason })
  @IsOptional()
  @IsEnum(ClosureReportReason)
  reason?: ClosureReportReason;

  @ApiPropertyOptional({
    description: 'Case-insensitive substring search by place name, address, or reporter email',
    maxLength: 255,
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(255)
  search?: string;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsDateString()
  to?: string;

  @ApiPropertyOptional({ enum: CLOSURE_REPORT_SORTS, default: 'most_reported' })
  @IsOptional()
  @IsIn(CLOSURE_REPORT_SORTS)
  sort: ClosureReportSort = 'most_reported';
}

export enum ClosureReportDecision {
  CLOSE_TEMPORARILY = 'CLOSE_TEMPORARILY',
  CLOSE_PERMANENTLY = 'CLOSE_PERMANENTLY',
  DISMISS = 'DISMISS',
}

export class ResolveClosureReportDto {
  @ApiProperty({ enum: ClosureReportDecision })
  @IsEnum(ClosureReportDecision)
  decision: ClosureReportDecision;

  @ApiProperty({ minLength: 1, maxLength: 1000 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  resolutionNote: string;
}

export class RefreshPlaceDto {
  @ApiProperty({ minLength: 1, maxLength: 1000 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  reason: string;
}
