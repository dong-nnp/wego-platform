import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class GetExperiencesQueryDto {
  @ApiPropertyOptional({
    description: 'Lọc theo thành phố (ví dụ: Hồ Chí Minh, Hà Nội, Đà Nẵng, Đà Lạt)',
    example: 'Hồ Chí Minh',
  })
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional({
    description:
      'Lọc theo danh mục: food, drink, dessert, workshop, craft, art, sport, photobooth, all',
    example: 'food',
  })
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional({
    description: 'Tab chính: food (Ăn gì) | play (Chơi đâu) | all (Tất cả)',
    example: 'food',
  })
  @IsOptional()
  @IsString()
  tab?: 'food' | 'play' | 'all';

  @ApiPropertyOptional({
    description: 'Số lượng kết quả tối đa',
    default: 30,
    minimum: 1,
    maximum: 100,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 30;
}

export class ExperienceSourceDto {
  @ApiProperty({ description: 'URL bài viết hoặc trang giới thiệu' })
  url: string;

  @ApiProperty({ description: 'Tiêu đề' })
  title: string;

  @ApiProperty({ description: 'Ngày đăng (ISO hoặc null)', nullable: true })
  publishedDate: string | null;

  @ApiProperty({ description: 'Xác nhận nguồn mới gần đây' })
  isRecent: boolean;
}

export class ExperienceActivityItemDto {
  @ApiProperty()
  id: number;

  @ApiProperty({ description: 'Tên hoạt động (vd: Làm móc khóa hạt nhựa ủi Perler)' })
  activityTitle: string;

  @ApiProperty({ description: 'Danh mục: workshop, photobooth, cooking, outdoor, craft' })
  category: string;

  @ApiProperty({ description: 'Tên cơ sở/quán tổ chức' })
  venueName: string;

  @ApiProperty({ description: 'Thành phố' })
  city: string;

  @ApiPropertyOptional({ description: 'Quận/Huyện' })
  district?: string | null;

  @ApiPropertyOptional({ description: 'Khoảng giá tham khảo (nếu có)' })
  priceRange?: string | null;

  @ApiPropertyOptional({ description: 'Thời lượng trải nghiệm ước tính' })
  duration?: string | null;

  @ApiPropertyOptional({ description: 'Badge (vd: Trải nghiệm mới, Cuối tuần)' })
  badge?: string | null;

  @ApiProperty({ description: 'Mô tả ngắn trải nghiệm' })
  reason: string;

  @ApiProperty({ type: [ExperienceSourceDto] })
  sources: ExperienceSourceDto[];

  @ApiProperty()
  googlePlaceId: string;

  @ApiPropertyOptional()
  placeCacheId?: number | null;

  @ApiProperty({ description: 'Tên cơ sở trên Google Places' })
  name: string;

  @ApiProperty({ description: 'Địa chỉ cơ sở' })
  formattedAddress: string;

  @ApiPropertyOptional()
  primaryPhoto?: { url: string } | null;

  @ApiPropertyOptional()
  latitude?: number | null;

  @ApiPropertyOptional()
  longitude?: number | null;

  @ApiPropertyOptional()
  wegoRating?: number | null;

  @ApiPropertyOptional()
  wegoReviewCount?: number;

  @ApiProperty()
  displayOrder: number;

  @ApiProperty()
  updatedAt: string;
}

export class ExperiencesResponseDto {
  @ApiProperty({ type: [ExperienceActivityItemDto] })
  data: ExperienceActivityItemDto[];

  @ApiProperty({ description: 'Thời điểm tạo dữ liệu', nullable: true })
  updatedAt: string | null;

  @ApiProperty({ description: 'Dữ liệu đã quá hạn chưa' })
  isStale: boolean;

  @ApiProperty({ description: 'Thời điểm hết hạn', nullable: true })
  expiresAt: string | null;
}
