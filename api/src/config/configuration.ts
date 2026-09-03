/**
 * Groups environment variables into a structured object, injected via `ConfigService`.
 *
 * Usage: `configService.get<AppConfig['port']>('port')`
 * Don't read `process.env` scattered throughout the code — only read it here.
 */
export interface AppConfig {
  nodeEnv: string;
  port: number;
  isProduction: boolean;
  corsOrigin: string[] | string;
  database: {
    url: string;
    directUrl: string;
  };
  jwt: {
    accessSecret: string;
    accessTokenTtlSeconds: number;
  };
  refreshToken: {
    ttlDays: number;
  };
}

export default (): AppConfig => {
  const nodeEnv = process.env.NODE_ENV ?? 'development';
  const corsOrigin = process.env.CORS_ORIGIN ?? '*';

  return {
    nodeEnv,
    port: parseInt(process.env.PORT ?? '3000', 10),
    isProduction: nodeEnv === 'production',
    corsOrigin: corsOrigin === '*' ? '*' : corsOrigin.split(',').map((origin) => origin.trim()),
    database: {
      url: process.env.DATABASE_URL ?? '',
      directUrl: process.env.DIRECT_URL ?? '',
    },
    jwt: {
      accessSecret: process.env.JWT_ACCESS_SECRET ?? '',
      accessTokenTtlSeconds: parseInt(process.env.JWT_ACCESS_TOKEN_TTL_SECONDS ?? '900', 10),
    },
    refreshToken: {
      ttlDays: parseInt(process.env.REFRESH_TOKEN_TTL_DAYS ?? '30', 10),
    },
  };
};
