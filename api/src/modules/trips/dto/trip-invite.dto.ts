import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateTripInviteDto {
  @ApiPropertyOptional({
    description: 'Số ngày link có hiệu lực (mặc định: 7 ngày, tối đa 30 ngày)',
    example: 7,
    default: 7,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(30)
  expiresInDays?: number = 7;
}

export class TripInviteResponseDto {
  @ApiProperty({ description: 'ID của lời mời', example: 1 })
  id: number;

  @ApiProperty({ description: 'ID chuyến đi', example: 10 })
  tripId: number;

  @ApiProperty({
    description: 'Mã token bí mật của lời mời',
    example: 'd83c21a4-921d-4034-a212-f4705a6bb9a2',
  })
  token: string;

  @ApiProperty({
    description: 'URL hoàn chỉnh để chia sẻ cho người khác gia nhập trip',
    example: 'http://localhost:5173/join/d83c21a4-921d-4034-a212-f4705a6bb9a2',
  })
  inviteUrl: string;

  @ApiProperty({
    description: 'Ảnh mã QR định dạng Data URL (base64 PNG) để hiển thị hoặc quét',
    example: 'data:image/png;base64,iVBORw0KGgo...',
  })
  qrCodeDataUrl: string;

  @ApiProperty({
    description: 'Thời điểm hết hạn của link mời',
    example: '2026-09-26T18:00:00.000Z',
  })
  expiredAt: Date | null;

  @ApiProperty({ description: 'Trạng thái lời mời', example: 'PENDING' })
  status: string;

  @ApiProperty({ description: 'Thời điểm tạo link mời', example: '2026-09-19T18:00:00.000Z' })
  createdAt: Date;
}

export class TripPreviewOwnerDto {
  @ApiProperty({ example: 1 })
  id: number;

  @ApiProperty({ example: 'Nguyễn Văn A' })
  fullName: string;

  @ApiPropertyOptional({ example: 'https://res.cloudinary.com/.../avatar.jpg' })
  avatarUrl: string | null;
}

export class TripPreviewDto {
  @ApiProperty({ description: 'ID chuyến đi', example: 10 })
  tripId: number;

  @ApiProperty({ description: 'Tên chuyến đi', example: 'Khám phá Đà Lạt 3 ngày 2 đêm' })
  title: string;

  @ApiPropertyOptional({ description: 'Mô tả tóm tắt chuyến đi' })
  description: string | null;

  @ApiPropertyOptional({ description: 'Ngày bắt đầu', example: '2026-10-01T00:00:00.000Z' })
  startDate: Date | null;

  @ApiPropertyOptional({ description: 'Ngày kết thúc', example: '2026-10-03T00:00:00.000Z' })
  endDate: Date | null;

  @ApiPropertyOptional({ description: 'Số ngày của chuyến đi', example: 3 })
  numberOfDays: number | null;

  @ApiPropertyOptional({ description: 'Số người dự kiến', example: 4 })
  numberOfPeople: number | null;

  @ApiProperty({ description: 'Thông tin người tạo chuyến đi', type: TripPreviewOwnerDto })
  owner: TripPreviewOwnerDto;

  @ApiProperty({ description: 'Tổng số thành viên hiện tại (bao gồm cả chủ trip)', example: 3 })
  memberCount: number;

  @ApiProperty({ description: 'Trạng thái chuyến đi', example: 'PLANNING' })
  status: string;

  @ApiPropertyOptional({ description: 'Thời điểm hết hạn của link mời' })
  expiredAt: Date | null;
}

export class TripMemberUserDto {
  @ApiProperty({ example: 2 })
  id: number;

  @ApiProperty({ example: 'Trần Thị B' })
  fullName: string;

  @ApiPropertyOptional({ example: 'user@example.com' })
  email?: string;

  @ApiPropertyOptional({ example: 'https://res.cloudinary.com/.../avatar.jpg' })
  avatarUrl: string | null;
}

export class TripMemberResponseDto {
  @ApiProperty({ description: 'ID bản ghi thành viên', example: 5 })
  id: number;

  @ApiProperty({ description: 'ID chuyến đi', example: 10 })
  tripId: number;

  @ApiProperty({ description: 'ID người dùng', example: 2 })
  userId: number;

  @ApiProperty({ description: 'Vai trò: OWNER hoặc MEMBER', example: 'MEMBER' })
  role: 'OWNER' | 'MEMBER';

  @ApiProperty({ description: 'Trạng thái tham gia', example: 'ACTIVE' })
  status: string;

  @ApiProperty({ description: 'Thời gian tham gia', example: '2026-09-19T18:30:00.000Z' })
  joinedAt: Date;

  @ApiProperty({ description: 'Thông tin người dùng', type: TripMemberUserDto })
  user: TripMemberUserDto;
}
