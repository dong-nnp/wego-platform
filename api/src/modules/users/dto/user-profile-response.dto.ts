import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Gender, UserStatus } from '@prisma/client';

export class UserProfileStatsDto {
  @ApiProperty({ example: 12 })
  tripsCount: number;

  @ApiProperty({ example: 45 })
  reviewsCount: number;

  @ApiProperty({ example: 128 })
  favoritesCount: number;
}

export class UserProfileResponseDto {
  @ApiProperty({ example: 1 })
  id: number;

  @ApiProperty({ example: 'Nguyen Van A' })
  fullName: string;

  @ApiProperty({ example: 'user@example.com' })
  email: string;

  @ApiPropertyOptional({ nullable: true, example: null })
  avatarUrl: string | null;

  @ApiPropertyOptional({ nullable: true, example: '+84912345678' })
  phoneNumber: string | null;

  @ApiPropertyOptional({ nullable: true, example: '2000-01-01' })
  dateOfBirth: string | null;

  @ApiPropertyOptional({ enum: Gender, nullable: true, example: Gender.MALE })
  gender: Gender | null;

  @ApiProperty({ example: 3 })
  remainingTrips: number;

  @ApiProperty({ example: true })
  isVerified: boolean;

  @ApiProperty({ enum: UserStatus, example: UserStatus.ACTIVE })
  status: UserStatus;

  @ApiProperty({ example: '2026-09-15T00:00:00.000Z' })
  createdAt: Date;

  @ApiProperty({ type: [String], example: ['Chữa lành', 'Ẩm thực'] })
  interests: string[];

  @ApiProperty({ type: [String], example: ['Tự túc', 'Trải nghiệm'] })
  travelStyles: string[];

  @ApiProperty({ type: UserProfileStatsDto })
  stats: UserProfileStatsDto;
}

