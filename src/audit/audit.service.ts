import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { AuditAction, AuditLog } from './entities/audit-log.entity';
import { ApprovalStatus } from '../approval-requests/entities/approval-request.entity';
import { redact } from '../common/logging/redact';

export interface AuditInput {
  workspaceId: string;
  approvalRequestId: string;
  actorUserId: string;
  action: AuditAction;
  fromStatus: ApprovalStatus | null;
  toStatus: ApprovalStatus;
  metadata?: Record<string, unknown>;
}

/** Writes the "who changed what" trail. Always called inside the caller's transaction. */
@Injectable()
export class AuditService {
  async record(manager: EntityManager, input: AuditInput): Promise<void> {
    await manager.insert(AuditLog, {
      id: uuidv4(),
      workspaceId: input.workspaceId,
      approvalRequestId: input.approvalRequestId,
      actorUserId: input.actorUserId,
      action: input.action,
      fromStatus: input.fromStatus,
      toStatus: input.toStatus,
      // Redacted defensively even though only opaque IDs/status are passed in.
      // Cast: TypeORM's insert() otherwise treats a jsonb object as a nested entity.
      metadata: redact(input.metadata ?? {}) as object,
    });
  }
}
