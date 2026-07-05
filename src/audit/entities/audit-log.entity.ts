import { Column, CreateDateColumn, Entity, Index, PrimaryColumn } from 'typeorm';
import { ApprovalStatus } from '../../approval-requests/entities/approval-request.entity';

export enum AuditAction {
  CREATED = 'created',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  CANCELED = 'canceled',
}

/** Immutable "who changed what" trail. One row per successful state change. */
@Entity({ name: 'audit_log' })
@Index('idx_audit_log_ws_request', ['workspaceId', 'approvalRequestId'])
export class AuditLog {
  @PrimaryColumn('uuid')
  id!: string;

  @Column({ name: 'workspace_id', type: 'text' })
  workspaceId!: string;

  @Column({ name: 'approval_request_id', type: 'uuid' })
  approvalRequestId!: string;

  @Column({ name: 'actor_user_id', type: 'text' })
  actorUserId!: string;

  @Column({ type: 'enum', enum: AuditAction })
  action!: AuditAction;

  @Column({ name: 'from_status', type: 'enum', enum: ApprovalStatus, nullable: true })
  fromStatus!: ApprovalStatus | null;

  @Column({ name: 'to_status', type: 'enum', enum: ApprovalStatus })
  toStatus!: ApprovalStatus;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  metadata!: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
