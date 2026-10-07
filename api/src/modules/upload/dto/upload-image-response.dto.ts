import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class UploadImageResponseDto {
  @ApiProperty({ example: 'https://res.cloudinary.com/example/image/upload/avatar.jpg' })
  url: string;

  @ApiPropertyOptional({ example: 'wego/post-media/xyz' })
  publicId?: string;

  @ApiPropertyOptional({ enum: ['IMAGE', 'VIDEO'], example: 'IMAGE' })
  mediaType?: 'IMAGE' | 'VIDEO';

  @ApiPropertyOptional({ example: 'https://res.cloudinary.com/example/image/upload/thumb.jpg' })
  thumbnailUrl?: string;
}
