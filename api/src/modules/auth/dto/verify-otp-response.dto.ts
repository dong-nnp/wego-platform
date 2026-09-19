import { ApiProperty } from '@nestjs/swagger';

export class VerifyOtpResponseDto {
  @ApiProperty({ description: 'Short-lived, single-use JWT for resetting the password' })
  resetToken: string;
}
