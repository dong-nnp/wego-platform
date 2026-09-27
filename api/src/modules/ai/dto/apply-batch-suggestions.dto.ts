import { IsArray, IsInt, IsOptional, IsString, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class BatchSuggestionItemDto {
  @IsString()
  title: string;

  @IsOptional()
  @IsInt()
  placeCacheId?: number;

  @IsOptional()
  @IsString()
  googlePlaceId?: string;

  @IsOptional()
  @IsString()
  replaceTarget?: string;

  @IsOptional()
  @IsInt()
  dayNumber?: number;

  @IsOptional()
  @IsString()
  meal?: string;

  @IsOptional()
  @IsString()
  time?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  price?: string;

  @IsOptional()
  @IsInt()
  duration?: number;
}

export class ApplyBatchSuggestionsDto {
  @IsOptional()
  @IsInt()
  conversationId?: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BatchSuggestionItemDto)
  suggestions: BatchSuggestionItemDto[];
}
