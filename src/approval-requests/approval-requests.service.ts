import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import {
  ApprovalRequest,
  ApprovalStatus,
  isFinal,
} from './entities/approval-request.entity';
import { CreateApprovalRequestDto } from './dto/create-approval-request.dto';
import { ApproveDto, CancelDto, RejectDto } from './dto/decision.dto';
import { ListQueryDto } from './dto/list-query.dto';
import { ApprovalRequestResponseDto } from './dto/approval-request-response.dto';
import { AuthContext } from '../common/auth/auth-context';
import { IdempotencyService } from '../common/idempotency/idempotency.service';
import { AuditService } from '../audit/audit.service';
import { AuditAction } from '../audit/entities/audit-log.entity';
import { OutboxService } from '../outbox/outbox.service';

export interface CreateResult {
  dto: ApprovalRequestResponseDto;
  replayed: boolean;
}

@Injectable()
export class ApprovalRequestsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly idempotency: IdempotencyService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  /**
   * Creates a request. Requires an Idempotency-Key: a retry with the same key
   * returns the original response instead of inserting a duplicate. The insert,
   * audit row, outbox event and idempotency record all commit atomically.
   */
  async create(
    auth: AuthContext,
    dto: CreateApprovalRequestDto,
    idempotencyKey: string,
  ): Promise<CreateResult> {
    const fingerprint = this.idempotency.fingerprint(dto);

    return this.dataSource.transaction(async (manager) => {
      const cached = await this.idempotency.lookup(
        manager,
        auth.workspaceId,
        idempotencyKey,
        fingerprint,
      );
      if (cached) {
        return {
          dto: cached.body as unknown as ApprovalRequestResponseDto,
          replayed: true,
        };
      }

      const now = new Date();
      const entity: ApprovalRequest = manager.create(ApprovalRequest, {
        id: uuidv4(),
        workspaceId: auth.workspaceId,
        sourceType: dto.sourceType,
        sourceId: dto.sourceId,
        title: dto.title,
        description: dto.description ?? null,
        reviewerUserIds: dto.reviewerUserIds,
        status: ApprovalStatus.PENDING,
        decisionComment: null,
        decisionReason: null,
        decidedByUserId: null,
        decidedAt: null,
        createdByUserId: auth.userId,
        createdAt: now,
        updatedAt: now,
      });
      await manager.insert(ApprovalRequest, entity);

      await this.audit.record(manager, {
        workspaceId: auth.workspaceId,
        approvalRequestId: entity.id,
        actorUserId: auth.userId,
        action: AuditAction.CREATED,
        fromStatus: null,
        toStatus: ApprovalStatus.PENDING,
        metadata: { sourceType: dto.sourceType, sourceId: dto.sourceId },
      });

      await this.emitEvent(manager, 'approval_request.created', entity, now);

      const body = ApprovalRequestResponseDto.from(entity);
      await this.idempotency.store(manager, auth.workspaceId, idempotencyKey, fingerprint, {
        status: 201,
        body: body as unknown as Record<string, unknown>,
        approvalRequestId: entity.id,
      });

      return { dto: body, replayed: false };
    });
  }

  async list(
    auth: AuthContext,
    query: ListQueryDto,
  ): Promise<{ items: ApprovalRequestResponseDto[]; total: number; limit: number; offset: number }> {
    const where = query.status
      ? { workspaceId: auth.workspaceId, status: query.status }
      : { workspaceId: auth.workspaceId };

    const [rows, total] = await this.dataSource
      .getRepository(ApprovalRequest)
      .findAndCount({
        where,
        order: { createdAt: 'DESC' },
        take: query.limit,
        skip: query.offset,
      });

    return {
      items: rows.map(ApprovalRequestResponseDto.from),
      total,
      limit: query.limit,
      offset: query.offset,
    };
  }

  async getOne(auth: AuthContext, id: string): Promise<ApprovalRequestResponseDto> {
    const entity = await this.dataSource
      .getRepository(ApprovalRequest)
      .findOne({ where: { id, workspaceId: auth.workspaceId } });
    if (!entity) {
      throw new NotFoundException('Approval request not found');
    }
    return ApprovalRequestResponseDto.from(entity);
  }

  approve(auth: AuthContext, id: string, dto: ApproveDto): Promise<ApprovalRequestResponseDto> {
    return this.decide(auth, id, {
      status: ApprovalStatus.APPROVED,
      action: AuditAction.APPROVED,
      eventType: 'approval_request.approved',
      comment: dto.comment ?? null,
      reason: null,
    });
  }

  reject(auth: AuthContext, id: string, dto: RejectDto): Promise<ApprovalRequestResponseDto> {
    return this.decide(auth, id, {
      status: ApprovalStatus.REJECTED,
      action: AuditAction.REJECTED,
      eventType: 'approval_request.rejected',
      comment: null,
      reason: dto.reason,
    });
  }

  cancel(auth: AuthContext, id: string, dto: CancelDto): Promise<ApprovalRequestResponseDto> {
    return this.decide(auth, id, {
      status: ApprovalStatus.CANCELED,
      action: AuditAction.CANCELED,
      eventType: 'approval_request.canceled',
      comment: null,
      reason: dto.reason,
    });
  }

  /**
   * Shared transition logic. Locks the row, rejects any transition out of a final
   * state (409), applies the new state, and writes audit + outbox atomically.
   */
  private async decide(
    auth: AuthContext,
    id: string,
    transition: {
      status: ApprovalStatus;
      action: AuditAction;
      eventType: string;
      comment: string | null;
      reason: string | null;
    },
  ): Promise<ApprovalRequestResponseDto> {
    return this.dataSource.transaction(async (manager) => {
      const entity = await manager.findOne(ApprovalRequest, {
        where: { id, workspaceId: auth.workspaceId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!entity) {
        throw new NotFoundException('Approval request not found');
      }
      if (isFinal(entity.status)) {
        throw new ConflictException(
          `Request is already in a final state (${entity.status}) and cannot change`,
        );
      }

      const fromStatus = entity.status;
      const now = new Date();
      entity.status = transition.status;
      entity.decisionComment = transition.comment;
      entity.decisionReason = transition.reason;
      entity.decidedByUserId = auth.userId;
      entity.decidedAt = now;
      entity.updatedAt = now;
      await manager.save(ApprovalRequest, entity);

      await this.audit.record(manager, {
        workspaceId: auth.workspaceId,
        approvalRequestId: entity.id,
        actorUserId: auth.userId,
        action: transition.action,
        fromStatus,
        toStatus: transition.status,
      });

      await this.emitEvent(manager, transition.eventType, entity, now);

      return ApprovalRequestResponseDto.from(entity);
    });
  }

  /** Builds an outbox payload from opaque IDs + status only — never any content. */
  private emitEvent(
    manager: EntityManager,
    eventType: string,
    entity: ApprovalRequest,
    occurredAt: Date,
  ): Promise<void> {
    return this.outbox.emit(manager, {
      workspaceId: entity.workspaceId,
      aggregateId: entity.id,
      eventType,
      payload: {
        approvalRequestId: entity.id,
        workspaceId: entity.workspaceId,
        sourceType: entity.sourceType,
        sourceId: entity.sourceId,
        status: entity.status,
        decidedByUserId: entity.decidedByUserId,
      },
      occurredAt,
    });
  }
}
