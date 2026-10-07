import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RecentActivityDto {
  @ApiProperty({ example: 'review_12' })
  id: string;

  @ApiProperty({ enum: ['REVIEW', 'TRIP_CREATED'] })
  type: 'REVIEW' | 'TRIP_CREATED';

  @ApiProperty({ example: 'The Cloud Café' })
  title: string;

  @ApiProperty({ example: 'Đã đánh giá 5 sao' })
  subtitle: string;

  @ApiProperty({ nullable: true })
  imageUrl: string | null;

  @ApiProperty({ description: 'googlePlaceId đối với review, hoặc tripId đối với trip' })
  referenceId: string;

  @ApiPropertyOptional({ type: Object })
  metadata?: Record<string, unknown>;

  @ApiProperty({ description: 'Thời gian tạo ISO datetime' })
  createdAt: string;
}

export class RecentActivitiesResponseDto {
  @ApiProperty({ type: [RecentActivityDto] })
  data: RecentActivityDto[];
}
