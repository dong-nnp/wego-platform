import { ApiProperty } from '@nestjs/swagger';

export class TopDestinationResponseDto {
  @ApiProperty({ example: 'Đà Lạt', nullable: true })
  destination: string | null;

  @ApiProperty({ example: 3 })
  completedTripsCount: number;

  @ApiProperty({ nullable: true })
  coverPhoto: string | null;

  @ApiProperty({ example: 'Điểm đến xuất hiện nhiều nhất trong các chuyến đã hoàn thành' })
  label: string;
}
