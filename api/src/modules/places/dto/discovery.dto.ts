import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class GetDiscoveryPlacesQueryDto {
  @ApiPropertyOptional({ description: 'Số kết quả tối đa', default: 20, minimum: 1, maximum: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(30)
  limit?: number = 20;

  @ApiPropertyOptional({
    description: 'Lọc theo category: nature, beach, city, culture',
    example: 'nature',
  })
  @IsOptional()
  @IsString()
  category?: string;
}

export class DiscoverySourceDto {
  @ApiProperty({ description: 'URL bài viết nguồn' })
  url: string;

  @ApiProperty({ description: 'Tiêu đề bài viết' })
  title: string;

  @ApiProperty({ description: 'Ngày đăng (ISO hoặc null)', nullable: true })
  publishedDate: string | null;

  @ApiProperty({ description: 'Xác nhận nguồn mới trong 30 ngày' })
  isRecent: boolean;
}

export class DiscoveryPlaceItemDto {
  @ApiProperty()
  id: number;

  @ApiProperty()
  googlePlaceId: string;

  @ApiProperty({ enum: ['REGION', 'SPECIFIC'] })
  placeType: 'REGION' | 'SPECIFIC';

  @ApiProperty({ example: 'Đang được quan tâm' })
  badge: string;

  @ApiProperty({ description: 'Lý do địa điểm đang được quan tâm' })
  reason: string;

  @ApiProperty({ example: 'nature' })
  category: string;

  @ApiProperty({ type: [DiscoverySourceDto] })
  sources: DiscoverySourceDto[];

  @ApiProperty()
  displayOrder: number;

  @ApiProperty()
  updatedAt: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  formattedAddress: string;

  @ApiProperty({ nullable: true })
  primaryPhoto: { url: string } | null;

  @ApiProperty({ nullable: true })
  latitude: number | null;

  @ApiProperty({ nullable: true })
  longitude: number | null;

  @ApiProperty({ description: 'Đánh giá chỉ tính từ WEGO', nullable: true })
  wegoRating: number | null;

  @ApiProperty({ description: 'Số lượng đánh giá chỉ trên WEGO' })
  wegoReviewCount: number;
}

export class DiscoveryResponseDto {
  @ApiProperty({ type: [DiscoveryPlaceItemDto] })
  data: DiscoveryPlaceItemDto[];

  @ApiProperty({ nullable: true })
  updatedAt: string | null;

  @ApiProperty({ description: 'true nếu dữ liệu cũ hơn 7 ngày' })
  isStale: boolean;

  @ApiProperty({ nullable: true })
  expiresAt: string | null;
}
