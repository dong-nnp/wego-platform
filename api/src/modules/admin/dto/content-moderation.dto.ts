import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ContentReportReason,
  ContentReportStatus,
  ContentTargetType,
  PostStatus,
} from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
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

export class CreateContentReportDto {
  @ApiProperty({ enum: ContentTargetType })
  @IsEnum(ContentTargetType)
  targetType: ContentTargetType;

  @ApiProperty({ minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  targetId: number;

  @ApiProperty({ enum: ContentReportReason })
  @IsEnum(ContentReportReason)
  reason: ContentReportReason;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export const CONTENT_REPORT_SORTS = ['most_reported', 'newest', 'oldest'] as const;
export type ContentReportSort = (typeof CONTENT_REPORT_SORTS)[number];

export class ListContentReportsQueryDto {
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

  @ApiPropertyOptional({ enum: ContentReportStatus, default: ContentReportStatus.PENDING })
  @IsOptional()
  @IsEnum(ContentReportStatus)
  status: ContentReportStatus = ContentReportStatus.PENDING;

  @ApiPropertyOptional({ enum: ContentTargetType })
  @IsOptional()
  @IsEnum(ContentTargetType)
  targetType?: ContentTargetType;

  @ApiPropertyOptional({ enum: ContentReportReason })
  @IsOptional()
  @IsEnum(ContentReportReason)
  reason?: ContentReportReason;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsDateString()
  to?: string;

  @ApiPropertyOptional({ enum: CONTENT_REPORT_SORTS, default: 'most_reported' })
  @IsOptional()
  @IsIn(CONTENT_REPORT_SORTS)
  sort: ContentReportSort = 'most_reported';
}

export enum ContentReportDecision {
  RESOLVED = 'RESOLVED',
  DISMISSED = 'DISMISSED',
}

export enum ModerationAction {
  HIDE = 'HIDE',
  DELETE = 'DELETE',
  NONE = 'NONE',
}

export class ResolveContentReportDto {
  @ApiProperty({ enum: ContentReportDecision })
  @IsEnum(ContentReportDecision)
  decision: ContentReportDecision;

  @ApiProperty({ enum: ModerationAction })
  @IsEnum(ModerationAction)
  moderationAction: ModerationAction;

  @ApiProperty({ minLength: 1, maxLength: 1000 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  resolutionNote: string;
}

export class ChangeModeratedContentStatusDto {
  @ApiProperty({ enum: [PostStatus.ACTIVE, PostStatus.HIDDEN] })
  @IsIn([PostStatus.ACTIVE, PostStatus.HIDDEN])
  status: PostStatus;

  @ApiProperty({ minLength: 1, maxLength: 1000 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  reason: string;
}

export class ModerationReasonDto {
  @ApiProperty({ minLength: 1, maxLength: 1000 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  reason: string;
}

export class DeletePlacePhotoDto {
  @ApiPropertyOptional({ description: 'Required when an administrator deletes the photo' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  reason?: string;
}
