import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { Platform } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsEmail, IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'user@example.com' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail({}, { message: 'Email must be a valid email address' })
  @MaxLength(255)
  email: string;

  @ApiProperty({ example: 'P@ssw0rd123' })
  @IsString()
  @IsNotEmpty({ message: 'Password must not be empty' })
  @MaxLength(255)
  password: string;

  @ApiPropertyOptional({ enum: Platform, example: Platform.WEB })
  @IsOptional()
  @IsEnum(Platform, { message: 'Platform must be one of WEB, IOS, ANDROID' })
  platform?: Platform;
}
