import { plainToInstance } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, Max, Min, validateSync } from 'class-validator';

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

  /** Direct connection (bypassing the pooler) — Prisma needs this for migrate/introspect. */
  @IsString()
  DIRECT_URL: string;

  /** Comma-separated list of origins allowed to call the API. */
  @IsString()
  @IsOptional()
  CORS_ORIGIN: string = '*';

  /** Secret used to sign access tokens. Must be a long random string, never a literal in code. */
  @IsString()
  JWT_ACCESS_SECRET: string;

  @IsInt()
  @Min(1)
  @IsOptional()
  JWT_ACCESS_TOKEN_TTL_SECONDS: number = 900;

  @IsInt()
  @Min(1)
  @IsOptional()
  REFRESH_TOKEN_TTL_DAYS: number = 30;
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
      `Invalid environment variables. Check the api/.env file (see the variable list in api/README.md):\n${details}`,
    );
  }

  return validated;
}
