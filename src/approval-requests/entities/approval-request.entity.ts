import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum SourceType {
  PUBLICATION = 'publication',
  SCENARIO = 'scenario',
  EDIT = 'edit',
  EXTERNAL = 'external',
}

export enum ApprovalStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  CANCELED = 'canceled',
}

/** The three statuses a request can never leave once reached. */
export const FINAL_STATUSES: ApprovalStatus[] = [
  ApprovalStatus.APPROVED,
  ApprovalStatus.REJECTED,
  ApprovalStatus.CANCELED,
];

export function isFinal(status: ApprovalStatus): boolean {
  return FINAL_STATUSES.includes(status);
}

@Entity({ name: 'approval_requests' })
@Index('idx_approval_requests_ws_created', ['workspaceId', 'createdAt'])
export class ApprovalRequest {
  @PrimaryColumn('uuid')
  id!: string;

  @Column({ name: 'workspace_id', type: 'text' })
  workspaceId!: string;

  @Column({ name: 'source_type', type: 'enum', enum: SourceType })
  sourceType!: SourceType;

  @Column({ name: 'source_id', type: 'text' })
  sourceId!: string;

  @Column({ type: 'text' })
  title!: string;

  @Column({ type: 'text', nullable: true })
  description!: string | null;

  @Column({ name: 'reviewer_user_ids', type: 'jsonb', default: () => "'[]'" })
  reviewerUserIds!: string[];

  @Column({ type: 'enum', enum: ApprovalStatus, default: ApprovalStatus.PENDING })
  status!: ApprovalStatus;

  @Column({ name: 'decision_comment', type: 'text', nullable: true })
  decisionComment!: string | null;

  @Column({ name: 'decision_reason', type: 'text', nullable: true })
  decisionReason!: string | null;

  @Column({ name: 'decided_by_user_id', type: 'text', nullable: true })
  decidedByUserId!: string | null;

  @Column({ name: 'decided_at', type: 'timestamptz', nullable: true })
  decidedAt!: Date | null;

  @Column({ name: 'created_by_user_id', type: 'text' })
  createdByUserId!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
