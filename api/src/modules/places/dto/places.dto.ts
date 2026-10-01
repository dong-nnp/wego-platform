import { IsOptional, IsString, IsInt, IsNumber, IsIn, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class SearchPlacesDto {
  @ApiPropertyOptional({ description: 'Từ khóa tìm kiếm', example: 'cafe Hà Nội' })
  @IsOptional()
  @IsString()
  q?: string;

  @ApiPropertyOptional({ description: 'Số kết quả tối đa', default: 10, minimum: 1, maximum: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  limit?: number = 10;

  @ApiPropertyOptional({
    description: 'Lọc theo danh mục/Google types (phân cách bằng dấu phẩy)',
    example: 'cafe,restaurant',
  })
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional({
    description: 'Điểm đánh giá tối thiểu (Google rating)',
    example: 4.0,
    minimum: 0,
    maximum: 5,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(5)
  minRating?: number;

  @ApiPropertyOptional({ description: 'Bán kính tìm kiếm tính bằng mét', example: 5000 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(100)
  radius?: number;

  @ApiPropertyOptional({
    description: 'Vĩ độ của người dùng (dùng cho tính khoảng cách hoặc near_me)',
    example: 21.028511,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  lat?: number;

  @ApiPropertyOptional({
    description: 'Kinh độ của người dùng (dùng cho tính khoảng cách hoặc near_me)',
    example: 105.854444,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  lng?: number;

  @ApiPropertyOptional({
    description: 'Lọc theo tags tâm trạng/nhóm người (phân cách bằng dấu phẩy)',
    example: 'chill,couple',
  })
  @IsOptional()
  @IsString()
  tags?: string;

  @ApiPropertyOptional({
    description: 'Kiểu sắp xếp: relevant | near_me | high_rating',
    enum: ['relevant', 'near_me', 'high_rating'],
    default: 'relevant',
  })
  @IsOptional()
  @IsString()
  @IsIn(['relevant', 'near_me', 'high_rating'])
  sort?: 'relevant' | 'near_me' | 'high_rating' = 'relevant';
}
