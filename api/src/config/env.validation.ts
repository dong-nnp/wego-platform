import { plainToInstance } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  MinLength,
  Matches,
  validateSync,
} from 'class-validator';

export enum Environment {
  Development = 'development',
  Test = 'test',
  Production = 'production',
}

/**
 * Declares every environment variable the api needs.
 * Add a new variable here first, so the app fails immediately at boot instead
 * of failing midway through a request.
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

  /** Direct connection (bypassing the pooler) — Prisma needs this for migrate/introspect. Tự fallback về DATABASE_URL nếu không có */
  @IsString()
  @IsOptional()
  DIRECT_URL?: string;

  /** Google Places API key — dùng để search/detail địa điểm */
  @IsString()
  @IsOptional()
  GOOGLE_PLACES_API_KEY: string = '';

  /** Cloudinary — lưu ảnh upload từ user */
  @IsString()
  @IsNotEmpty()
  CLOUDINARY_CLOUD_NAME: string;

  @IsString()
  @IsNotEmpty()
  CLOUDINARY_API_KEY: string;

  @IsString()
  @IsNotEmpty()
  CLOUDINARY_API_SECRET: string;

  @IsString()
  @IsOptional()
  CLOUDINARY_UPLOAD_PRESET: string = 'wego_photos';

  @IsString()
  @IsOptional()
  @MaxLength(100)
  @Matches(/^[a-zA-Z0-9/_-]+$/)
  CLOUDINARY_UPLOAD_FOLDER: string = 'wego';

  /** Danh sách origin được phép gọi API, ngăn cách bằng dấu phẩy. */
  @IsString()
  @IsOptional()
  CORS_ORIGIN: string = '*';

  /** Groq API — LLM cho trip planning & AI conversation */
  @IsString()
  @IsOptional()
  GROQ_API_KEY: string = '';

  /** Serper API — Web Search cho discovery/trending */
  @IsString()
  @IsOptional()
  SERPER_API_KEY: string = '';

  /** Groq model name — default: openai/gpt-oss-120b */
  @IsString()
  @IsOptional()
  GROQ_MODEL: string = 'openai/gpt-oss-120b';

  /** Google Gemini API keys — Failover dự phòng cho Groq */
  @IsString()
  @IsOptional()
  GEMINI_API_KEY_1?: string;

  @IsString()
  @IsOptional()
  GEMINI_API_KEY_2?: string;

  @IsString()
  @IsOptional()
  GEMINI_API_KEY?: string;

  @IsString()
  @IsOptional()
  GEMINI_API_KEYS?: string;

  @IsString()
  @IsOptional()
  GEMINI_MODEL: string = 'gemini-3.5-flash-lite';

  /** Secret used to sign access tokens. Must be a long random string, never a literal in code. */
  @IsString()
  @IsNotEmpty()
  JWT_ACCESS_SECRET: string;

  @IsInt()
  @Min(1)
  @IsOptional()
  JWT_ACCESS_TOKEN_TTL_SECONDS: number = 900;

  @IsInt()
  @Min(1)
  @IsOptional()
  REFRESH_TOKEN_TTL_DAYS: number = 30;

  @IsString()
  @MinLength(32)
  PASSWORD_RESET_SECRET: string;

  @IsInt()
  @Min(60)
  @IsOptional()
  PASSWORD_RESET_OTP_TTL_SECONDS: number = 600;

  @IsInt()
  @Min(60)
  @IsOptional()
  PASSWORD_RESET_TOKEN_TTL_SECONDS: number = 600;

  @IsInt()
  @Min(1)
  @IsOptional()
  PASSWORD_RESET_MAX_ATTEMPTS: number = 5;

  @IsInt()
  @Min(1)
  @IsOptional()
  PASSWORD_RESET_RESEND_COOLDOWN_SECONDS: number = 60;

  @IsString()
  @IsNotEmpty()
  SMTP_HOST: string;

  @IsInt()
  @Min(1)
  @Max(65535)
  SMTP_PORT: number;

  @IsIn(['true', 'false'])
  SMTP_SECURE: string;

  @IsString()
  @IsNotEmpty()
  SMTP_USER: string;

  @IsString()
  @IsNotEmpty()
  SMTP_PASSWORD: string;

  @IsString()
  @IsNotEmpty()
  SMTP_FROM: string;

  /** Web OAuth client — also used as the confidential client for the Authorization Code flow. */
  @IsString()
  @IsNotEmpty()
  GOOGLE_WEB_CLIENT_ID: string;

  /** Secret for the web OAuth client. Never exposed to any frontend. */
  @IsString()
  @IsNotEmpty()
  GOOGLE_CLIENT_SECRET: string;

  /** Android OAuth client — accepted as an audience when verifying idToken from the mobile app. */
  @IsString()
  @IsNotEmpty()
  GOOGLE_ANDROID_CLIENT_ID: string;

  /** iOS OAuth client — not created yet, add once the mobile team registers it. */
  @IsString()
  @IsOptional()
  GOOGLE_IOS_CLIENT_ID?: string;

  /** Must exactly match an "Authorized redirect URI" on the Google OAuth client — used for login/register. */
  @IsString()
  @IsNotEmpty()
  GOOGLE_OAUTH_CALLBACK_URL: string;

  /** Must exactly match an "Authorized redirect URI" on the Google OAuth client — used to link Google to an already-authenticated account. */
  @IsString()
  @IsNotEmpty()
  GOOGLE_OAUTH_LINK_CALLBACK_URL: string;

  /** Frontend Web base URL dùng để tạo invite links (ví dụ: http://localhost:5173 hoặc https://wego.app) */
  @IsString()
  @IsOptional()
  APP_WEB_URL: string = 'http://localhost:5173';

  /** Minimum account age that allows a user to submit a place closure report without prior interaction. */
  @IsInt()
  @Min(1)
  @IsOptional()
  CLOSURE_REPORT_MIN_ACCOUNT_AGE_DAYS: number = 30;

  @IsString()
  @IsNotEmpty()
  PAYOS_CLIENT_ID: string;

  @IsString()
  @IsNotEmpty()
  PAYOS_API_KEY: string;

  @IsString()
  @IsNotEmpty()
  PAYOS_CHECKSUM_KEY: string;

  @IsUrl({ require_tld: false })
  PAYOS_RETURN_URL: string;

  @IsUrl({ require_tld: false })
  PAYOS_CANCEL_URL: string;

  @IsUrl({ require_tld: false })
  @IsOptional()
  PAYOS_BASE_URL: string = 'https://api-merchant.payos.vn';

  @IsInt()
  @Min(5)
  @Max(60)
  @IsOptional()
  PAYOS_PAYMENT_TTL_MINUTES: number = 15;

  @IsInt()
  @Min(1000)
  @Max(60000)
  @IsOptional()
  PAYOS_TIMEOUT_MS: number = 10000;
}

export function validateEnv(config: Record<string, unknown>): EnvironmentVariables {
  if (!config.DIRECT_URL && config.DATABASE_URL) {
    config.DIRECT_URL = config.DATABASE_URL;
  }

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
      `Invalid environment variables. Check the api/.env file (see the variable list in api/README.md):\n${details}`,
    );
  }

  return validated;
}
