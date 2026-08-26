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
  };
};
