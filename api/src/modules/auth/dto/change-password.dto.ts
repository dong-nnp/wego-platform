import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsStrongPassword, MaxLength } from 'class-validator';

export class ChangePasswordDto {
  @ApiProperty({ example: 'P@ssw0rd123', description: 'The current account password' })
  @IsString()
  @IsNotEmpty({ message: 'Current password must not be empty' })
  @MaxLength(255)
  currentPassword: string;

  @ApiProperty({
    example: 'N3wP@ssword',
    description: 'At least 8 characters, including uppercase, lowercase, number and symbol',
  })
  @IsStrongPassword(
    { minLength: 8, minLowercase: 1, minUppercase: 1, minNumbers: 1, minSymbols: 1 },
    {
      message:
        'Password must be at least 8 characters and include uppercase, lowercase, number and symbol',
    },
  )
  @MaxLength(255)
  newPassword: string;
}
