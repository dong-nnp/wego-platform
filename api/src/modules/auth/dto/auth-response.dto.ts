import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { UserStatus } from '@prisma/client';

export class AuthUserResponseDto {
  @ApiProperty({ example: 1 })
  id: number;

  @ApiProperty({ example: 'Nguyen Van A' })
  fullName: string;

  @ApiProperty({ example: 'user@example.com' })
  email: string;

  @ApiPropertyOptional({ nullable: true, example: null })
  avatarUrl: string | null;

  @ApiProperty({ example: true })
  isVerified: boolean;

  @ApiProperty({ enum: UserStatus, example: UserStatus.ACTIVE })
  status: UserStatus;

  @ApiProperty({ example: 0 })
  remainingTrips: number;
}

export class AuthResponseDto {
  @ApiProperty({ description: 'Short-lived JWT used to authenticate API requests' })
  accessToken: string;

  @ApiProperty({ description: 'Opaque long-lived token used to obtain a new access token' })
  refreshToken: string;

  @ApiProperty({ type: AuthUserResponseDto })
  user: AuthUserResponseDto;
}
