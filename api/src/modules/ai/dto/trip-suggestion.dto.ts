import { IsInt, IsOptional, IsString, MaxLength, MinLength, IsIn } from 'class-validator';

export class CreateTripSuggestionDto {
  @IsOptional()
  @IsInt()
  tripPlaceId?: number; // góp ý vào place đã có trong itinerary

  @IsOptional()
  @IsInt()
  placeCacheId?: number; // gợi ý thêm place mới

  @IsString()
  @MinLength(1)
  @MaxLength(500)
  content: string; // nội dung góp ý
}

export class UpdateSuggestionStatusDto {
  @IsString()
  @IsIn(['APPLIED', 'DISMISSED'])
  status: 'APPLIED' | 'DISMISSED';
}

export class UpdateTripSuggestionDto {
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  content: string; // nội dung góp ý mới
}

