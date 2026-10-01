import { IsNotEmpty, IsNumber, IsString } from 'class-validator';

export class ApplyItineraryProposalDto {
  @IsString()
  @IsNotEmpty()
  requestId: string;

  @IsNumber()
  @IsNotEmpty()
  messageId: number;
}
