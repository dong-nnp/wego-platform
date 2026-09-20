import { IsInt, IsOptional, IsArray, IsString, ArrayMaxSize } from 'class-validator';

export class BuildTripDraftDto {
  @IsInt()
  messageId: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(10)
  selectedPlaceIds?: string[];
}
