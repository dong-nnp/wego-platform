import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class SendMessageDto {
  @IsString({ message: 'Nội dung tin nhắn phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Nội dung tin nhắn không được để trống' })
  @MaxLength(1000, { message: 'Nội dung tin nhắn không được vượt quá 1,000 ký tự' })
  content: string;

  @IsOptional()
  @IsString()
  clientMessageId?: string;
}
