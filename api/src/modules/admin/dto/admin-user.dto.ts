import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { QuotaAction, Role, UserStatus } from '@prisma/client';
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
  NotEquals,
} from 'class-validator';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export const ADMIN_USER_SORTS = ['newest', 'oldest', 'name_asc', 'name_desc'] as const;
export type AdminUserSort = (typeof ADMIN_USER_SORTS)[number];

export class ListAdminUsersQueryDto {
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

  @ApiPropertyOptional({ description: 'Case-insensitive email or full-name search' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(255)
  search?: string;

  @ApiPropertyOptional({ enum: UserStatus })
  @IsOptional()
  @IsEnum(UserStatus)
  status?: UserStatus;

  @ApiPropertyOptional({ enum: Role })
  @IsOptional()
  @IsEnum(Role)
  role?: Role;

  @ApiPropertyOptional({ enum: ADMIN_USER_SORTS, default: 'newest' })
  @IsOptional()
  @IsIn(ADMIN_USER_SORTS)
  sort: AdminUserSort = 'newest';
}

export class ChangeUserStatusDto {
  @ApiProperty({ enum: [UserStatus.ACTIVE, UserStatus.BANNED] })
  @IsIn([UserStatus.ACTIVE, UserStatus.BANNED])
  status: UserStatus;

  @ApiProperty({ minLength: 1, maxLength: 1000 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  reason: string;
}

export class AdjustUserCreditDto {
  @ApiProperty({
    description: 'A non-zero integer; positive adds credit and negative subtracts it',
  })
  @Type(() => Number)
  @IsInt()
  @NotEquals(0, { message: 'changeTrips must not be 0' })
  changeTrips: number;

  @ApiProperty({ minLength: 1, maxLength: 1000 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  reason: string;
}

export class ListQuotaLogsQueryDto {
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

  @ApiPropertyOptional({ enum: QuotaAction })
  @IsOptional()
  @IsEnum(QuotaAction)
  action?: QuotaAction;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsDateString()
  to?: string;
}
