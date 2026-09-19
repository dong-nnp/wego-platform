import { Module } from '@nestjs/common';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';

import { cloudinaryProvider } from './cloudinary.provider';
import { SafeImageFileInterceptor } from './safe-file.interceptor';
import { UploadController } from './upload.controller';
import { UploadService } from './upload.service';

@Module({
  imports: [
    ThrottlerModule.forRoot({
      throttlers: [{ name: 'upload', ttl: 60_000, limit: 10 }],
      getTracker: (request) => `${String(request.ip)}:${String(request.user?.id ?? 'anonymous')}`,
    }),
  ],
  controllers: [UploadController],
  providers: [UploadService, SafeImageFileInterceptor, ThrottlerGuard, cloudinaryProvider],
})
export class UploadModule {}
