import { Module } from '@nestjs/common';

import { AdminAuditService } from './admin-audit.service';
import { AdminController } from './admin.controller';
import { AdminModerationController } from './admin-moderation.controller';
import { AdminUsersService } from './admin-users.service';
import { ContentModerationService } from './content-moderation.service';
import { ContentReportsController } from './content-reports.controller';
import { PlacePhotosController } from './place-photos.controller';

@Module({
  controllers: [
    AdminController,
    AdminModerationController,
    ContentReportsController,
    PlacePhotosController,
  ],
  providers: [AdminAuditService, AdminUsersService, ContentModerationService],
  exports: [AdminAuditService],
})
export class AdminModule {}
