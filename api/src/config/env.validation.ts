import { plainToInstance } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, Max, Min, validateSync } from 'class-validator';

export enum Environment {
  Development = 'development',
  Test = 'test',
  Production = 'production',
}

/**
 * Khai báo mọi biến môi trường mà api cần.
 * Thêm biến mới thì khai ở đây trước, để app fail ngay lúc boot thay vì fail
 * giữa chừng khi có request.
 */
export class EnvironmentVariables {
  @IsEnum(Environment)
  @IsOptional()
  NODE_ENV: Environment = Environment.Development;

  @IsInt()
  @Min(1)
  @Max(65535)
  @IsOptional()
  PORT: number = 3000;

  @IsString()
  DATABASE_URL: string;

  /** Google Places API key — dùng để search/detail địa điểm */
  @IsString()
  @IsOptional()
  GOOGLE_PLACES_API_KEY: string = '';

  /** Cloudinary — lưu ảnh upload từ user */
  @IsString()
  @IsOptional()
  CLOUDINARY_CLOUD_NAME: string = '';

  @IsString()
  @IsOptional()
  CLOUDINARY_API_KEY: string = '';

  @IsString()
  @IsOptional()
  CLOUDINARY_API_SECRET: string = '';

  @IsString()
  @IsOptional()
  CLOUDINARY_UPLOAD_PRESET: string = 'wego_photos';

  /** Danh sách origin được phép gọi API, ngăn cách bằng dấu phẩy. */
  @IsString()
  @IsOptional()
  CORS_ORIGIN: string = '*';

  /** Groq API — LLM cho trip planning & AI conversation */
  @IsString()
  @IsOptional()
  GROQ_API_KEY: string = '';

  /** Groq model name — default: llama-3.3-70b-versatile */
  @IsString()
  @IsOptional()
  GROQ_MODEL: string = 'llama-3.3-70b-versatile';
}

export function validateEnv(config: Record<string, unknown>): EnvironmentVariables {
  const validated = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
    exposeDefaultValues: true,
  });

  const errors = validateSync(validated, { skipMissingProperties: false });

  if (errors.length > 0) {
    const details = errors
      .map((error) => `  - ${error.property}: ${Object.values(error.constraints ?? {}).join(', ')}`)
      .join('\n');

    throw new Error(
      `Biến môi trường không hợp lệ. Kiểm tra lại file api/.env (xem danh sách biến trong api/README.md):\n${details}`,
    );
  }

  return validated;
}
