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

  // Mọi route đều nằm dưới /api/v1, trừ /health (loại trừ bên dưới) để
  // load balancer gọi được bằng đường ngắn.
  app.setGlobalPrefix(API_PREFIX, { exclude: ['health', 'health/ready'] });
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });

  app.enableCors({
    origin: config.get<string[] | string>('corsOrigin') ?? '*',
    credentials: true,
  });

  // whitelist: field không khai trong DTO sẽ bị loại bỏ khỏi payload.
  // transform: tự ép kiểu theo type của DTO (string "1" → number 1).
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

  if (!config.get<boolean>('isProduction')) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('WeGo API')
      .setDescription('Tài liệu REST API của WeGo platform')
      .setVersion('1.0')
      .addBearerAuth()
      .build();

    SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, swaggerConfig), {
      swaggerOptions: { persistAuthorization: true },
    });
  }

  const port = config.get<number>('port') ?? 3000;
  await app.listen(port);

  logger.log(`API chạy tại http://localhost:${port}/${API_PREFIX}/v1`);
  logger.log(`Health check tại http://localhost:${port}/health`);
  if (!config.get<boolean>('isProduction')) {
    logger.log(`Swagger tại http://localhost:${port}/docs`);
  }
}

void bootstrap();
