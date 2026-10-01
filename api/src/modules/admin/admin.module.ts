import { Module } from '@nestjs/common';

import { PaymentsModule } from '../payments/payments.module';

import { AdminAuditService } from './admin-audit.service';
import { AdminController } from './admin.controller';
import { AdminDashboardController } from './admin-dashboard.controller';
import { AdminDashboardService } from './admin-dashboard.service';
import { AdminModerationController } from './admin-moderation.controller';
import { AdminPaymentsController } from './admin-payments.controller';
import { AdminPaymentsService } from './admin-payments.service';
import { AdminPlacesController } from './admin-places.controller';
import { AdminPlacesService } from './admin-places.service';
import { AdminUsersService } from './admin-users.service';
import { ContentModerationService } from './content-moderation.service';
import { ContentReportsController } from './content-reports.controller';

@Module({
  imports: [PaymentsModule],
  controllers: [
    AdminController,
    AdminDashboardController,
    AdminModerationController,
    AdminPaymentsController,
    AdminPlacesController,
    ContentReportsController,
  ],
  providers: [
    AdminAuditService,
    AdminDashboardService,
    AdminUsersService,
    AdminPlacesService,
    AdminPaymentsService,
    ContentModerationService,
  ],
  exports: [AdminAuditService, AdminPlacesService, ContentModerationService],
})
export class AdminModule {}
