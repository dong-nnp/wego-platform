import { ApiProperty } from '@nestjs/swagger';

export class GoogleLinkStartResponseDto {
  @ApiProperty({ description: 'Redirect the browser to this URL to start Google consent' })
  url: string;
}
