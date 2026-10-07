import {
  IsString,
  IsNotEmpty,
  IsNumber,
  Min,
  IsOptional,
  IsIn,
  IsDateString,
  IsInt,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export const EXPENSE_CATEGORIES = [
  'FOOD',
  'TRANSPORT',
  'LODGING',
  'ACTIVITY',
  'SHOPPING',
  'OTHER',
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export class CreateExpenseDto {
  @ApiProperty({ description: 'Tên khoản chi', example: 'Ăn tối hải sản' })
  @IsString()
  @IsNotEmpty()
  title: string;

  @ApiProperty({ description: 'Số tiền chi (VND)', example: 450000 })
  @IsNumber()
  @Min(0)
  amount: number;

  @ApiProperty({
    description: 'Danh mục chi',
    enum: EXPENSE_CATEGORIES,
    example: 'FOOD',
  })
  @IsString()
  @IsIn(EXPENSE_CATEGORIES)
  category: ExpenseCategory;

  @ApiPropertyOptional({ description: 'Ngày chi (ISO String)', example: '2026-10-20' })
  @IsOptional()
  @IsDateString()
  date?: string;

  @ApiPropertyOptional({ description: 'Thuộc ngày mấy của chuyến đi (1, 2, 3...)', example: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  dayNumber?: number;

  @ApiPropertyOptional({ description: 'Ghi chú thêm', example: 'Quán hải sản Bé Mặn' })
  @IsOptional()
  @IsString()
  note?: string;

  @ApiPropertyOptional({ description: 'Tên người thanh toán (nếu có)', example: 'Tú Anh' })
  @IsOptional()
  @IsString()
  payerName?: string;
}

export class UpdateExpenseDto {
  @ApiPropertyOptional({ description: 'Tên khoản chi' })
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional({ description: 'Số tiền chi (VND)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  amount?: number;

  @ApiPropertyOptional({ description: 'Danh mục chi', enum: EXPENSE_CATEGORIES })
  @IsOptional()
  @IsString()
  @IsIn(EXPENSE_CATEGORIES)
  category?: ExpenseCategory;

  @ApiPropertyOptional({ description: 'Ngày chi (ISO String)' })
  @IsOptional()
  @IsDateString()
  date?: string;

  @ApiPropertyOptional({ description: 'Thuộc ngày mấy của chuyến đi' })
  @IsOptional()
  @IsInt()
  @Min(1)
  dayNumber?: number;

  @ApiPropertyOptional({ description: 'Ghi chú thêm' })
  @IsOptional()
  @IsString()
  note?: string;

  @ApiPropertyOptional({ description: 'Tên người thanh toán' })
  @IsOptional()
  @IsString()
  payerName?: string;
}
