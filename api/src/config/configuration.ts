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
  passwordReset: {
    secret: string;
    otpTtlSeconds: number;
    tokenTtlSeconds: number;
    maxAttempts: number;
    resendCooldownSeconds: number;
  };
  smtp: {
    host: string;
    port: number;
    secure: boolean;
    user: string;
    password: string;
    from: string;
  };
  cloudinary: {
    cloudName: string;
    apiKey: string;
    apiSecret: string;
    uploadFolder: string;
  };
  google: {
    webClientId: string;
    clientSecret: string;
    androidClientId: string;
    iosClientId?: string;
    callbackUrl: string;
    linkCallbackUrl: string;
  };
  googlePlacesApiKey: string;
  serperApiKey: string;
  appWebUrl: string;
  closureReport: {
    minAccountAgeDays: number;
  };
  /** Groq API — LLM cho trip planning & conversation */
  groq: {
    apiKey: string;
    model: string;
    baseUrl: string;
  };
  /** Google Gemini API — Failover dự phòng cho Groq */
  gemini: {
    apiKeys: string[];
    model: string;
  };
  payos: {
    clientId: string;
    apiKey: string;
    checksumKey: string;
    returnUrl: string;
    cancelUrl: string;
    baseUrl: string;
    paymentTtlMinutes: number;
    timeoutMs: number;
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
      directUrl: process.env.DIRECT_URL || process.env.DATABASE_URL || '',
    },
    jwt: {
      accessSecret: process.env.JWT_ACCESS_SECRET ?? '',
      accessTokenTtlSeconds: parseInt(process.env.JWT_ACCESS_TOKEN_TTL_SECONDS ?? '900', 10),
    },
    refreshToken: {
      ttlDays: parseInt(process.env.REFRESH_TOKEN_TTL_DAYS ?? '30', 10),
    },
    passwordReset: {
      secret: process.env.PASSWORD_RESET_SECRET ?? '',
      otpTtlSeconds: parseInt(process.env.PASSWORD_RESET_OTP_TTL_SECONDS ?? '600', 10),
      tokenTtlSeconds: parseInt(process.env.PASSWORD_RESET_TOKEN_TTL_SECONDS ?? '600', 10),
      maxAttempts: parseInt(process.env.PASSWORD_RESET_MAX_ATTEMPTS ?? '5', 10),
      resendCooldownSeconds: parseInt(
        process.env.PASSWORD_RESET_RESEND_COOLDOWN_SECONDS ?? '60',
        10,
      ),
    },
    smtp: {
      host: process.env.SMTP_HOST ?? '',
      port: parseInt(process.env.SMTP_PORT ?? '587', 10),
      secure: process.env.SMTP_SECURE === 'true',
      user: process.env.SMTP_USER ?? '',
      password: process.env.SMTP_PASSWORD ?? '',
      from: process.env.SMTP_FROM ?? '',
    },
    cloudinary: {
      cloudName: process.env.CLOUDINARY_CLOUD_NAME ?? '',
      apiKey: process.env.CLOUDINARY_API_KEY ?? '',
      apiSecret: process.env.CLOUDINARY_API_SECRET ?? '',
      uploadFolder: process.env.CLOUDINARY_UPLOAD_FOLDER ?? 'wego',
    },
    google: {
      webClientId: process.env.GOOGLE_WEB_CLIENT_ID ?? '',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? '',
      androidClientId: process.env.GOOGLE_ANDROID_CLIENT_ID ?? '',
      iosClientId: process.env.GOOGLE_IOS_CLIENT_ID,
      callbackUrl: process.env.GOOGLE_OAUTH_CALLBACK_URL ?? '',
      linkCallbackUrl: process.env.GOOGLE_OAUTH_LINK_CALLBACK_URL ?? '',
    },
    googlePlacesApiKey: process.env.GOOGLE_PLACES_API_KEY ?? '',
    serperApiKey: process.env.SERPER_API_KEY ?? '',
    appWebUrl: process.env.APP_WEB_URL ?? 'http://localhost:5173',
    closureReport: {
      minAccountAgeDays: parseInt(process.env.CLOSURE_REPORT_MIN_ACCOUNT_AGE_DAYS ?? '30', 10),
    },
    groq: {
      apiKey: process.env.GROQ_API_KEY ?? '',
      model: process.env.GROQ_MODEL ?? 'openai/gpt-oss-120b',
      baseUrl: 'https://api.groq.com/openai/v1',
    },
    gemini: {
      apiKeys: [
        process.env.GEMINI_API_KEY_1,
        process.env.GEMINI_API_KEY_2,
        ...(process.env.GEMINI_API_KEYS ? process.env.GEMINI_API_KEYS.split(',') : []),
        process.env.GEMINI_API_KEY,
      ]
        .filter((k): k is string => typeof k === 'string' && k.trim().length > 0)
        .map((k) => k.trim()),
      model: process.env.GEMINI_MODEL ?? 'gemini-3.5-flash-lite',
    },
    payos: {
      clientId: process.env.PAYOS_CLIENT_ID ?? '',
      apiKey: process.env.PAYOS_API_KEY ?? '',
      checksumKey: process.env.PAYOS_CHECKSUM_KEY ?? '',
      returnUrl: process.env.PAYOS_RETURN_URL ?? '',
      cancelUrl: process.env.PAYOS_CANCEL_URL ?? '',
      baseUrl: process.env.PAYOS_BASE_URL ?? 'https://api-merchant.payos.vn',
      paymentTtlMinutes: parseInt(process.env.PAYOS_PAYMENT_TTL_MINUTES ?? '15', 10),
      timeoutMs: parseInt(process.env.PAYOS_TIMEOUT_MS ?? '10000', 10),
    },
  };
};
