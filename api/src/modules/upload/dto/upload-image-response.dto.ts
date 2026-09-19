import { ApiProperty } from '@nestjs/swagger';

export class UploadImageResponseDto {
  @ApiProperty({ example: 'https://res.cloudinary.com/example/image/upload/avatar.jpg' })
  url: string;
}
