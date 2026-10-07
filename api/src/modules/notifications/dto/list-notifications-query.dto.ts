import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import type { TransformFnParams } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, Min } from 'class-validator';

const parseOptionalBoolean = ({ key, obj }: TransformFnParams): unknown => {
  const value = (obj as Record<string, unknown>)[key];
  if (value === undefined) return undefined;
  if (value === 'true' || value === true) return true;
  if (value === 'false' || value === false) return false;
  return value;
};

export class ListNotificationsQueryDto {
  @ApiPropertyOptional({ type: Boolean, example: false })
  @IsOptional()
  @Transform(parseOptionalBoolean)
  @IsBoolean({ message: 'isRead must be a boolean' })
  isRead?: boolean;

  @ApiPropertyOptional({ minimum: 1, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit = 20;

  @ApiPropertyOptional({ minimum: 0, default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset = 0;
}
