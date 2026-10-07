import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  Max,
  IsDateString,
} from 'class-validator';
import { Type } from 'class-transformer';
import { TripStatus, TripVisibility } from '@prisma/client';

export enum TripRoleFilter {
  ALL = 'ALL',
  OWNER = 'OWNER',
  MEMBER = 'MEMBER',
}

export class GetMyTripsQueryDto {
  @ApiPropertyOptional({
    description: 'Lọc theo vai trò của người dùng trong chuyến đi',
    enum: TripRoleFilter,
    default: TripRoleFilter.ALL,
  })
  @IsOptional()
  @IsEnum(TripRoleFilter)
  role?: TripRoleFilter = TripRoleFilter.ALL;

  @ApiPropertyOptional({
    description: 'Lọc theo trạng thái chuyến đi',
    enum: TripStatus,
  })
  @IsOptional()
  @IsEnum(TripStatus)
  status?: TripStatus;

  @ApiPropertyOptional({
    description: 'Trang hiện tại (bắt đầu từ 1)',
    example: 1,
    default: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({
    description: 'Số lượng chuyến đi trên mỗi trang',
    example: 10,
    default: 10,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number = 10;
}

export class UpdateTripDto {
  @ApiPropertyOptional({
    description: 'Tiêu đề chuyến đi',
    example: 'Chuyến du lịch Đà Lạt 4N3Đ',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  title?: string;

  @ApiPropertyOptional({
    description: 'Mô tả chi tiết chuyến đi',
    example: 'Kế hoạch nghỉ dưỡng cùng gia đình',
  })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({
    description: 'Ngày bắt đầu (chuỗi ISO 8601)',
    example: '2026-10-01T00:00:00.000Z',
  })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional({
    description: 'Ngày kết thúc (chuỗi ISO 8601)',
    example: '2026-10-04T00:00:00.000Z',
  })
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional({
    description: 'Số lượng người tham gia',
    example: 4,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  numberOfPeople?: number;

  @ApiPropertyOptional({
    description: 'Ngân sách ước tính (VND)',
    example: 15000000,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  estimatedBudget?: number;

  @ApiPropertyOptional({
    description: 'Chế độ hiển thị của chuyến đi',
    enum: TripVisibility,
    example: TripVisibility.PRIVATE,
  })
  @IsOptional()
  @IsEnum(TripVisibility)
  visibility?: TripVisibility;

  @ApiPropertyOptional({
    description: 'Trạng thái chuyến đi',
    enum: TripStatus,
    example: TripStatus.PLANNING,
  })
  @IsOptional()
  @IsEnum(TripStatus)
  status?: TripStatus;

  @ApiPropertyOptional({
    description: 'Giờ khởi hành chiều về (HH:mm)',
    example: '16:00',
  })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  returnDepartureTime?: string;
}

export class TripSummaryOwnerDto {
  @ApiProperty({ example: 1 })
  id: number;

  @ApiProperty({ example: 'Nguyễn Văn A' })
  fullName: string;

  @ApiPropertyOptional({ example: 'https://res.cloudinary.com/.../avatar.jpg' })
  avatarUrl: string | null;
}

export class TripSummaryItemDto {
  @ApiProperty({ example: 10 })
  id: number;

  @ApiProperty({ example: 'Chuyến du lịch Đà Lạt 4N3Đ' })
  title: string;

  @ApiPropertyOptional({ example: 'Kế hoạch nghỉ dưỡng cùng gia đình' })
  description: string | null;

  @ApiPropertyOptional({ example: '2026-10-01T00:00:00.000Z' })
  startDate: Date | null;

  @ApiPropertyOptional({ example: '2026-10-04T00:00:00.000Z' })
  endDate: Date | null;

  @ApiProperty({ enum: TripStatus, example: TripStatus.PLANNING })
  status: TripStatus;

  @ApiProperty({ enum: TripVisibility, example: TripVisibility.PRIVATE })
  visibility: TripVisibility;

  @ApiPropertyOptional({ example: 15000000 })
  estimatedBudget: number | null;

  @ApiPropertyOptional({ example: 4 })
  numberOfPeople: number | null;

  @ApiProperty({ example: 3 })
  freeAIEditLimit: number;

  @ApiProperty({ example: 1 })
  usedAIEditCount: number;

  @ApiProperty({ example: true, description: 'User hiện tại có phải chủ sở hữu trip không' })
  isOwner: boolean;

  @ApiProperty({ type: TripSummaryOwnerDto })
  owner: TripSummaryOwnerDto;

  @ApiProperty({ example: 4, description: 'Tổng số ngày của chuyến đi' })
  totalDays: number;

  @ApiProperty({ example: 12, description: 'Tổng số địa điểm trong lịch trình' })
  totalPlaces: number;

  @ApiProperty({ example: 2, description: 'Số lượng thành viên đang tham gia' })
  memberCount: number;

  @ApiPropertyOptional({
    example: 'https://images.unsplash.com/...',
    description: 'Ảnh đại diện chuyến đi',
  })
  coverPhoto: string | null;

  @ApiProperty({ example: '2026-09-19T18:00:00.000Z' })
  createdAt: Date;

  @ApiProperty({ example: '2026-09-19T18:30:00.000Z' })
  updatedAt: Date;
}

export class PaginationMetaDto {
  @ApiProperty({ example: 25 })
  total: number;

  @ApiProperty({ example: 1 })
  page: number;

  @ApiProperty({ example: 10 })
  limit: number;

  @ApiProperty({ example: 3 })
  totalPages: number;
}

export class TripSummaryResponseDto {
  @ApiProperty({ type: [TripSummaryItemDto] })
  data: TripSummaryItemDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta: PaginationMetaDto;
}
