import { IsNotEmpty, IsOptional, IsString, IsInt, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class SearchPlacesDto {
  @ApiProperty({ description: 'Từ khóa tìm kiếm', example: 'cafe Hà Nội' })
  @IsString()
  @IsNotEmpty()
  q: string;

  @ApiPropertyOptional({ description: 'Số kết quả tối đa', default: 10, minimum: 1, maximum: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  limit?: number = 10;
}

export class AddPlacePhotoDto {
  @ApiProperty({ description: 'ID người dùng', example: 1 })
  @Type(() => Number)
  @IsInt()
  userId: number;

  @ApiProperty({ description: 'URL ảnh từ Cloudinary', example: 'https://res.cloudinary.com/...' })
  @IsString()
  @IsNotEmpty()
  photoUrl: string;
}
