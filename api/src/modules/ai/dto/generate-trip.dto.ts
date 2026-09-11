import { IsOptional, IsArray, IsString, ArrayMaxSize, IsNumber, IsInt, Min, Max, IsDateString, IsIn } from 'class-validator';

const TRAVEL_COMPANIONS = ['SOLO', 'COUPLE', 'FRIENDS', 'FAMILY_WITH_KIDS', 'FAMILY_WITH_ELDERLY'];
const TRANSPORTATIONS = ['PLANE', 'CAR', 'TRAIN', 'MOTORBIKE', 'BUS', 'WALK'];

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
  @IsString()
  travelCompanion?: string;

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  transportations?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  selectedPlaceIds?: string[];
}
