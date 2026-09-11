import { IsOptional, IsArray, IsString, ArrayMaxSize, IsNumber, IsInt, Min, Max } from 'class-validator';

export class GenerateTripDto {
  @IsOptional()
  @IsString()
  destination?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(30)
  numberOfDays?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  numberOfPeople?: number;

  @IsOptional()
  @IsNumber()
  budget?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  interests?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  selectedPlaceIds?: string[];
}
