import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PostVisibility } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class CreateCommunityPostDto {
  @ApiProperty({ example: 1, minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  tripId: number;

  @ApiPropertyOptional({ nullable: true, maxLength: 255, example: 'Da Lat Tour' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(255)
  title?: string | null;

  @ApiProperty({ example: 'A memorable four-day itinerary.' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Content must not be empty' })
  content: string;

  @ApiPropertyOptional({ nullable: true, example: 'https://res.cloudinary.com/example/post.jpg' })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  @IsUrl(
    { protocols: ['https'], require_protocol: true },
    { message: 'Cover image must be a valid HTTPS URL' },
  )
  coverImage?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    minimum: 1,
    maximum: 5,
    example: 5,
    description: 'Chấm điểm trải nghiệm cá nhân của tác giả (1-5 sao, không bắt buộc)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  experienceRating?: number | null;

  @ApiPropertyOptional({
    description: 'Danh sách ảnh và video đính kèm bài viết',
    type: 'array',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PostMediaItemDto)
  media?: PostMediaItemDto[];

  @ApiProperty({ enum: PostVisibility, example: PostVisibility.PUBLIC })
  @IsEnum(PostVisibility, { message: 'Visibility must be one of PUBLIC, PRIVATE' })
  visibility: PostVisibility;
}

export class PostMediaItemDto {
  @ApiProperty({ example: 'https://res.cloudinary.com/example/image.jpg' })
  @IsString()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  url: string;

  @ApiPropertyOptional({ enum: ['IMAGE', 'VIDEO'], example: 'IMAGE' })
  @IsOptional()
  @IsEnum(['IMAGE', 'VIDEO'])
  mediaType?: 'IMAGE' | 'VIDEO';

  @ApiPropertyOptional({ example: 'wego/post-media/xyz' })
  @IsOptional()
  @IsString()
  publicId?: string;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  orderIndex?: number;

  @ApiPropertyOptional({ example: 'https://res.cloudinary.com/example/thumb.jpg' })
  @IsOptional()
  @IsString()
  thumbnailUrl?: string;
}
