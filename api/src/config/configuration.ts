/**
 * Gom biến môi trường thành object có cấu trúc, inject qua `ConfigService`.
 *
 * Dùng: `configService.get<AppConfig['port']>('port')`
 * Đừng đọc `process.env` rải rác trong code — chỉ đọc ở đây.
 */
export interface AppConfig {
  nodeEnv: string;
  port: number;
  isProduction: boolean;
  corsOrigin: string[] | string;
  database: {
    url: string;
  };
  googlePlacesApiKey: string;
  cloudinary: {
    cloudName: string;
    apiKey: string;
    apiSecret: string;
    uploadPreset: string;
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
    },
    googlePlacesApiKey: process.env.GOOGLE_PLACES_API_KEY ?? '',
    cloudinary: {
      cloudName: process.env.CLOUDINARY_CLOUD_NAME ?? '',
      apiKey: process.env.CLOUDINARY_API_KEY ?? '',
      apiSecret: process.env.CLOUDINARY_API_SECRET ?? '',
      uploadPreset: process.env.CLOUDINARY_UPLOAD_PRESET ?? 'wego_photos',
    },
  };
};

