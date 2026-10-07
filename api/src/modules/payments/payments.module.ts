import { Module } from '@nestjs/common';

import { PayosGateway } from './payos.gateway';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';

@Module({
  controllers: [PaymentsController],
  providers: [PaymentsService, PayosGateway],
  exports: [PaymentsService],
})
export class PaymentsModule {}
