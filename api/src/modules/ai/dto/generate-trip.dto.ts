import { IsOptional, IsArray, IsString, ArrayMaxSize } from 'class-validator';

export class GenerateTripDto {
  // ... other fields that were previously defined, adding selectedPlaceIds
  
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  selectedPlaceIds?: string[];
}
