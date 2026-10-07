import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Platform } from '@prisma/client';
import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class GoogleLoginDto {
  @ApiProperty({ description: 'ID token obtained from Google Sign-In on the client (mobile app)' })
  @IsString()
  @IsNotEmpty({ message: 'idToken must not be empty' })
  idToken: string;

  @ApiPropertyOptional({ enum: Platform, example: Platform.ANDROID })
  @IsOptional()
  @IsEnum(Platform, { message: 'Platform must be one of WEB, IOS, ANDROID' })
  platform?: Platform;
}
