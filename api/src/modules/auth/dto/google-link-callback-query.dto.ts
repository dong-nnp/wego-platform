import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class GoogleLinkCallbackQueryDto {
  @ApiProperty({ description: 'Authorization code Google appended to the redirect' })
  @IsString()
  @IsNotEmpty()
  code: string;

  @ApiProperty({ description: 'Signed state token identifying which user requested the link' })
  @IsString()
  @IsNotEmpty()
  state: string;
}
