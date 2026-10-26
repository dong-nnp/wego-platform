import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PaymentMethod, PaymentStatus, TripPackageCode } from '@prisma/client';

export class TripPackageResponseDto {
  @ApiProperty()
  id: number;

  @ApiProperty({ enum: TripPackageCode })
  code: TripPackageCode;

  @ApiProperty()
  name: string;

  @ApiProperty()
  tripCount: number;

  @ApiProperty({ description: 'Price in VND' })
  price: number;

  @ApiPropertyOptional({ nullable: true })
  description: string | null;
}

export class PaymentResponseDto {
  @ApiPropertyOptional({ description: 'Configured checkout return URL; never proof of payment' })
  returnUrl?: string;

  @ApiPropertyOptional()
  cancelUrl?: string;

  @ApiProperty()
  id: number;

  @ApiProperty()
  tripPackageId: number;

  @ApiProperty({ description: 'payOS orderCode' })
  transactionCode: string;

  @ApiPropertyOptional({ nullable: true })
  providerPaymentId: string | null;

  @ApiProperty({ description: 'Amount in VND' })
  amount: number;

  @ApiProperty({ enum: PaymentMethod, nullable: true })
  paymentMethod: PaymentMethod | null;

  @ApiProperty({ enum: PaymentStatus })
  status: PaymentStatus;

  @ApiPropertyOptional({ nullable: true })
  checkoutUrl: string | null;

  @ApiPropertyOptional({ nullable: true })
  expiresAt: Date | null;

  @ApiPropertyOptional({ nullable: true })
  paidAt: Date | null;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty({ type: TripPackageResponseDto })
  tripPackage: TripPackageResponseDto;
}

export class CreatePaymentResponseDto extends PaymentResponseDto {
  @ApiProperty()
  override checkoutUrl: string = '';

  @ApiProperty()
  qrCode: string;

  @ApiProperty()
  accountNumber: string;

  @ApiProperty()
  accountName: string;

  @ApiProperty()
  bin: string;
}

export class PaymentWebhookResponseDto {
  @ApiProperty({ example: true })
  success: boolean;

  @ApiProperty({ description: 'False for a duplicate or payOS webhook probe' })
  processed: boolean;
}
