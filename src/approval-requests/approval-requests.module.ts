import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ApprovalRequestsController } from './approval-requests.controller';
import { ApprovalRequestsService } from './approval-requests.service';
import { ApprovalRequest } from './entities/approval-request.entity';
import { IdempotencyKey } from '../common/idempotency/idempotency-key.entity';
import { IdempotencyService } from '../common/idempotency/idempotency.service';
import { AuditLog } from '../audit/entities/audit-log.entity';
import { AuditService } from '../audit/audit.service';
import { OutboxEvent } from '../outbox/entities/outbox-event.entity';
import { OutboxService } from '../outbox/outbox.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ApprovalRequest,
      IdempotencyKey,
      AuditLog,
      OutboxEvent,
    ]),
  ],
  controllers: [ApprovalRequestsController],
  providers: [
    ApprovalRequestsService,
    IdempotencyService,
    AuditService,
    OutboxService,
  ],
})
export class ApprovalRequestsModule {}
