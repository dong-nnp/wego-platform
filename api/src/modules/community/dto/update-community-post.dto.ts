import { ApiPropertyOptional } from '@nestjs/swagger';
import { PostVisibility } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsEnum, IsNotEmpty, IsString, IsUrl, MaxLength, ValidateIf } from 'class-validator';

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

  @ApiPropertyOptional({ enum: PostVisibility, example: PostVisibility.PUBLIC })
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsEnum(PostVisibility, { message: 'Visibility must be one of PUBLIC, PRIVATE' })
  visibility?: PostVisibility;
}
