import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { NotificationType, ReferenceType } from '@prisma/client';

export class NotificationSenderResponseDto {
  @ApiProperty({ example: 2 })
  id: number;

  @ApiProperty({ example: 'Nguyen Van A' })
  fullName: string;

  @ApiPropertyOptional({ nullable: true })
  avatarUrl: string | null;
}

export class NotificationResponseDto {
  @ApiProperty({ example: 1 })
  id: number;

  @ApiProperty({ example: 1 })
  userId: number;

  @ApiPropertyOptional({ nullable: true, example: 2 })
  senderId: number | null;

  @ApiProperty({ enum: NotificationType })
  type: NotificationType;

  @ApiPropertyOptional({ enum: ReferenceType, nullable: true })
  referenceType: ReferenceType | null;

  @ApiPropertyOptional({ nullable: true, example: 5 })
  referenceId: number | null;

  @ApiProperty()
  title: string;

  @ApiProperty()
  content: string;

  @ApiProperty()
  isRead: boolean;

  @ApiPropertyOptional({ nullable: true })
  readAt: Date | null;

  @ApiProperty()
  createdAt: Date;

  @ApiPropertyOptional({ type: NotificationSenderResponseDto, nullable: true })
  sender: NotificationSenderResponseDto | null;
}

export class NotificationListResponseDto {
  @ApiProperty({ type: [NotificationResponseDto] })
  data: NotificationResponseDto[];

  @ApiProperty({ example: 3 })
  unreadCount: number;

  @ApiProperty({ example: 20 })
  total: number;
}

export class MarkNotificationReadResponseDto {
  @ApiProperty({ example: 1 })
  id: number;

  @ApiProperty({ example: true })
  isRead: boolean;

  @ApiProperty({ example: '2026-09-20T08:00:00.000Z' })
  readAt: Date;
}

export class MarkAllNotificationsReadResponseDto {
  @ApiProperty({ example: 5 })
  updatedCount: number;
}

export class UnreadCountResponseDto {
  @ApiProperty({ example: 3 })
  unreadCount: number;
}

