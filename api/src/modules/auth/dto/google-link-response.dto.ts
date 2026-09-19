import { ApiProperty } from '@nestjs/swagger';

export class GoogleLinkResponseDto {
  @ApiProperty({ example: true })
  linked: boolean;

  @ApiProperty({ example: 'user@example.com' })
  email: string;
}
