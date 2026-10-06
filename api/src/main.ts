import { Logger, ValidationPipe, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/http-exception.filter';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';

const API_PREFIX = 'api';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);
  const logger = new Logger('Bootstrap');

  // Every route lives under /api/v1, except /health (excluded below) so the
  // load balancer can call it via a short path.
  app.setGlobalPrefix(API_PREFIX, { exclude: ['health', 'health/ready'] });
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });

  app.enableCors({
    origin: (
      requestOrigin: string | undefined,
      callback: (err: Error | null, allow?: boolean | string) => void,
    ) => {
      if (!requestOrigin) return callback(null, true);

      const configuredOrigin = config.get<string[] | string>('corsOrigin');
      const isAllowed =
        configuredOrigin === '*' ||
        (Array.isArray(configuredOrigin) && configuredOrigin.includes(requestOrigin)) ||
        configuredOrigin === requestOrigin ||
        /^http:\/\/localhost:(?:3000|3001|5173|8081)$/.test(requestOrigin);

      if (isAllowed) {
        callback(null, requestOrigin);
      } else {
        callback(null, false);
      }
    },
    credentials: true,
  });

  // whitelist: fields not declared in the DTO are stripped from the payload.
  // transform: auto-coerces types to match the DTO (string "1" → number 1).
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  app.useGlobalInterceptors(new LoggingInterceptor());
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableShutdownHooks();

  const swaggerConfig = new DocumentBuilder()
    .setTitle('WeGo API')
    .setDescription('Tài liệu REST API của WeGo platform')
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, swaggerConfig), {
    swaggerOptions: { persistAuthorization: true },
  });

  const port = config.get<number>('port') ?? 3000;
  await app.listen(port);

  logger.log(`API running at http://localhost:${port}/${API_PREFIX}/v1`);
  logger.log(`Health check at http://localhost:${port}/health`);
  logger.log(`Swagger at http://localhost:${port}/docs`);
}

void bootstrap();
