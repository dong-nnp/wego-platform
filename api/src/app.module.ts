import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import configuration from './config/configuration';
import { validateEnv } from './config/env.validation';
import { AdminModule } from './modules/admin/admin.module';
import { AuthModule } from './modules/auth/auth.module';
import { CommunityModule } from './modules/community/community.module';
import { HealthModule } from './modules/health/health.module';
import { PlacesModule } from './modules/places/places.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { UploadModule } from './modules/upload/upload.module';
import { UsersModule } from './modules/users/users.module';
import { PrismaModule } from './prisma/prisma.module';

import { CloudinaryModule } from './modules/cloudinary/cloudinary.module';
import { AiModule } from './modules/ai/ai.module';
import { ReviewsModule } from './modules/reviews/reviews.module';
import { TripsModule } from './modules/trips/trips.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      load: [configuration],
      validate: validateEnv,
      envFilePath: [
        '.env.local',
        '.env',
        'api/.env',
        '/etc/secrets/.env',
        '/etc/secrets/env',
      ],
    }),
    PrismaModule,

    AdminModule,
    AuthModule,
    CommunityModule,
    HealthModule,
    CloudinaryModule,
    PlacesModule,
    ReviewsModule,
    TripsModule,
    AiModule,
    NotificationsModule,
    PaymentsModule,
    UsersModule,
    UploadModule,
  ],
})
export class AppModule {}
