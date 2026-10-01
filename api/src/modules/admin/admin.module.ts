import { Module } from '@nestjs/common';

import { AdminAuditService } from './admin-audit.service';
import { AdminController } from './admin.controller';
import { AdminModerationController } from './admin-moderation.controller';
import { AdminPlacesController } from './admin-places.controller';
import { AdminPlacesService } from './admin-places.service';
import { AdminUsersService } from './admin-users.service';
import { ContentModerationService } from './content-moderation.service';
import { ContentReportsController } from './content-reports.controller';

@Module({
  controllers: [
    AdminController,
    AdminModerationController,
    AdminPlacesController,
    ContentReportsController,
  ],
  providers: [AdminAuditService, AdminUsersService, AdminPlacesService, ContentModerationService],
  exports: [AdminAuditService, AdminPlacesService, ContentModerationService],
})
export class AdminModule {}
