import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PostVisibility } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  Min,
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

  @ApiProperty({ enum: PostVisibility, example: PostVisibility.PUBLIC })
  @IsEnum(PostVisibility, { message: 'Visibility must be one of PUBLIC, PRIVATE' })
  visibility: PostVisibility;
}
