import { IsOptional, IsString, IsInt, IsNumber, Min, IsIn } from 'class-validator';

export class AddTripPlaceDto {
  @IsOptional()
  @IsIn(['PLACE', 'ACTIVITY'])
  itemType?: 'PLACE' | 'ACTIVITY';

  @IsOptional()
  @IsIn(['LINKED', 'STAY_AT_PREVIOUS', 'UNSPECIFIED'])
  locationMode?: 'LINKED' | 'STAY_AT_PREVIOUS' | 'UNSPECIFIED';

  @IsOptional()
  @IsString()
  activityTitle?: string;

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

  /** Vị trí chèn mong muốn trong ngày (0..n). Nếu bỏ trống sẽ chèn vào cuối ngày */
  @IsOptional()
  @IsInt()
  @Min(0)
  targetOrderIndex?: number;
}

export class DismissMealWarningDto {
  @IsString()
  meal: string; // 'BREAKFAST' | 'LUNCH' | 'DINNER'
}

export class UpdateTripPlaceDto {
  @IsOptional()
  @IsIn(['PLACE', 'ACTIVITY'])
  itemType?: 'PLACE' | 'ACTIVITY';

  @IsOptional()
  @IsIn(['LINKED', 'STAY_AT_PREVIOUS', 'UNSPECIFIED'])
  locationMode?: 'LINKED' | 'STAY_AT_PREVIOUS' | 'UNSPECIFIED';

  @IsOptional()
  @IsString()
  activityTitle?: string;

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
