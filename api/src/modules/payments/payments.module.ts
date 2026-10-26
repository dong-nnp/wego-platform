import { Module } from '@nestjs/common';

import { NotificationsModule } from '../notifications/notifications.module';
import { PayosGateway } from './payos.gateway';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';

@Module({
  imports: [NotificationsModule],
  controllers: [PaymentsController],
  providers: [PaymentsService, PayosGateway],
  exports: [PaymentsService],
})
export class PaymentsModule {}
