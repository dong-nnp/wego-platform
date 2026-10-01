import { Module } from '@nestjs/common';

import { AdminAuditService } from './admin-audit.service';
import { AdminController } from './admin.controller';
import { AdminModerationController } from './admin-moderation.controller';
import { AdminUsersService } from './admin-users.service';
import { ContentModerationService } from './content-moderation.service';
import { ContentReportsController } from './content-reports.controller';

@Module({
  controllers: [AdminController, AdminModerationController, ContentReportsController],
  providers: [AdminAuditService, AdminUsersService, ContentModerationService],
  exports: [AdminAuditService, ContentModerationService],
})
export class AdminModule {}
