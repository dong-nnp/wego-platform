import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsStrongPassword } from 'class-validator';

export class ResetPasswordDto {
  @ApiProperty({ description: 'Short-lived token returned by verify-otp' })
  @IsString()
  @IsNotEmpty({ message: 'Reset token must not be empty' })
  resetToken: string;

  @ApiProperty({ example: 'N3wP@ssword' })
  @IsStrongPassword(
    { minLength: 8, minLowercase: 1, minUppercase: 1, minNumbers: 1, minSymbols: 1 },
    {
      message:
        'Password must be at least 8 characters and include uppercase, lowercase, number and symbol',
    },
  )
  newPassword: string;
}
