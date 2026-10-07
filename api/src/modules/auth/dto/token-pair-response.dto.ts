import { ApiProperty } from '@nestjs/swagger';

export class TokenPairResponseDto {
  @ApiProperty({ description: 'Short-lived JWT used to authenticate API requests' })
  accessToken: string;

  @ApiProperty({ description: 'New opaque refresh token; the submitted token is now revoked' })
  refreshToken: string;
}
