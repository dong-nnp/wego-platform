import { ApiPropertyOptional } from '@nestjs/swagger';
import { Gender } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class UpdateUserProfileDto {
  @ApiPropertyOptional({ example: 'Nguyen Van A' })
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Full name must not be empty' })
  @MaxLength(100)
  fullName?: string;

  @ApiPropertyOptional({ nullable: true, example: 'https://res.cloudinary.com/example/image.jpg' })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  @IsUrl(
    { protocols: ['https'], require_protocol: true },
    { message: 'Avatar URL must be a valid HTTPS URL' },
  )
  avatarUrl?: string | null;

  @ApiPropertyOptional({ nullable: true, example: '+84912345678' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @Matches(/^\+[1-9]\d{7,14}$/, { message: 'Phone number must use E.164 format' })
  phoneNumber?: string | null;

  @ApiPropertyOptional({ nullable: true, example: '2000-01-01' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Date of birth must use YYYY-MM-DD format' })
  @IsDateString(
    { strict: true, strictSeparator: true },
    { message: 'Date of birth must be a valid date' },
  )
  dateOfBirth?: string | null;

  @ApiPropertyOptional({ enum: Gender, nullable: true, example: Gender.MALE })
  @IsOptional()
  @IsEnum(Gender, { message: 'Gender must be one of MALE, FEMALE, OTHER' })
  gender?: Gender | null;

  @ApiPropertyOptional({ type: [String], example: ['Chữa lành', 'Ẩm thực'] })
  @IsOptional()
  @IsString({ each: true })
  interests?: string[];

  @ApiPropertyOptional({ type: [String], example: ['Tự túc', 'Trải nghiệm'] })
  @IsOptional()
  @IsString({ each: true })
  travelStyles?: string[];
}

