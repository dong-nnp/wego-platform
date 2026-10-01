import { ApiPropertyOptional } from '@nestjs/swagger';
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
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { PostMediaItemDto } from './create-community-post.dto';

export class UpdateCommunityPostDto {
  @ApiPropertyOptional({ maxLength: 255, example: 'Da Lat Tour' })
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(255)
  title?: string;

  @ApiPropertyOptional({ example: 'An updated four-day itinerary.' })
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Content must not be empty' })
  content?: string;

  @ApiPropertyOptional({ example: 'https://res.cloudinary.com/example/post.jpg' })
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsString()
  @MaxLength(2048)
  @IsUrl(
    { protocols: ['https'], require_protocol: true },
    { message: 'Cover image must be a valid HTTPS URL' },
  )
  coverImage?: string;

  @ApiPropertyOptional({
    nullable: true,
    minimum: 1,
    maximum: 5,
    example: 5,
    description: 'Chấm điểm trải nghiệm cá nhân của tác giả (1-5 sao)',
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

  @ApiPropertyOptional({ enum: PostVisibility, example: PostVisibility.PUBLIC })
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsEnum(PostVisibility, { message: 'Visibility must be one of PUBLIC, PRIVATE' })
  visibility?: PostVisibility;
}
