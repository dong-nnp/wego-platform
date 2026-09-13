import { IsOptional, IsString, IsInt, IsNumber, Min } from 'class-validator';

export class AddTripPlaceDto {
  @IsOptional()
  @IsInt()
  placeCacheId?: number;

  @IsOptional()
  @IsString()
  aiPlaceName?: string;

  @IsOptional()
  @IsString()
  aiDescription?: string;

  /** Giờ đến, ví dụ: "08:30" (HH:mm) */
  @IsOptional()
  @IsString()
  arrivalTime?: string;

  /** Thời lượng ở lại (phút) */
  @IsOptional()
  @IsInt()
  @Min(0)
  duration?: number;

  /** Chi phí ước tính (VND) */
  @IsOptional()
  @IsNumber()
  @Min(0)
  estimatedCost?: number;

  @IsOptional()
  @IsString()
  transportation?: string;

  @IsOptional()
  @IsString()
  note?: string;
}

export class UpdateTripPlaceDto {
  @IsOptional()
  @IsString()
  aiPlaceName?: string;

  @IsOptional()
  @IsString()
  aiDescription?: string;

  /** Giờ đến, ví dụ: "08:30" (HH:mm) */
  @IsOptional()
  @IsString()
  arrivalTime?: string;

  /** Thời lượng ở lại (phút) */
  @IsOptional()
  @IsInt()
  @Min(0)
  duration?: number;

  /** Chi phí ước tính (VND) */
  @IsOptional()
  @IsNumber()
  @Min(0)
  estimatedCost?: number;

  @IsOptional()
  @IsString()
  transportation?: string;

  @IsOptional()
  @IsString()
  note?: string;

  @IsOptional()
  @IsInt()
  placeCacheId?: number;
}

export class ReorderTripPlaceDto {
  @IsInt()
  placeId: number;

  @IsInt()
  targetDayId: number;

  @IsInt()
  @Min(0)
  targetOrderIndex: number;
}
