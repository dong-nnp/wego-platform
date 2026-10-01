import { IsNotEmpty, IsNumber, IsString } from 'class-validator';

export class ApplyDayPlanDto {
  @IsString()
  @IsNotEmpty()
  requestId: string;

  @IsNumber()
  @IsNotEmpty()
  messageId: number;

  @IsString()
  @IsNotEmpty()
  optionId: string;
}
