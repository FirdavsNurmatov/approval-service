import { Exclude, Expose, Type } from 'class-transformer';
import {
  ApprovalRequest,
  ApprovalStatus,
  SourceType,
} from '../entities/approval-request.entity';

/**
 * Public representation of an approval request. Only @Expose-d fields are ever
 * serialised (the global interceptor uses excludeExtraneousValues), so internal
 * or future sensitive columns can never leak into an API response.
 */
@Exclude()
export class ApprovalRequestResponseDto {
  @Expose() id!: string;
  @Expose() workspaceId!: string;
  @Expose() sourceType!: SourceType;
  @Expose() sourceId!: string;
  @Expose() title!: string;
  @Expose() description!: string | null;
  @Expose() reviewerUserIds!: string[];
  @Expose() status!: ApprovalStatus;
  @Expose() decisionComment!: string | null;
  @Expose() decisionReason!: string | null;
  @Expose() decidedByUserId!: string | null;
  @Expose() decidedAt!: Date | null;
  @Expose() createdByUserId!: string;
  @Expose() createdAt!: Date;
  @Expose() updatedAt!: Date;

  static from(entity: ApprovalRequest): ApprovalRequestResponseDto {
    const dto = new ApprovalRequestResponseDto();
    dto.id = entity.id;
    dto.workspaceId = entity.workspaceId;
    dto.sourceType = entity.sourceType;
    dto.sourceId = entity.sourceId;
    dto.title = entity.title;
    dto.description = entity.description;
    dto.reviewerUserIds = entity.reviewerUserIds;
    dto.status = entity.status;
    dto.decisionComment = entity.decisionComment;
    dto.decisionReason = entity.decisionReason;
    dto.decidedByUserId = entity.decidedByUserId;
    dto.decidedAt = entity.decidedAt;
    dto.createdByUserId = entity.createdByUserId;
    dto.createdAt = entity.createdAt;
    dto.updatedAt = entity.updatedAt;
    return dto;
  }
}

export class ApprovalRequestListResponseDto {
  @Expose()
  @Type(() => ApprovalRequestResponseDto)
  items!: ApprovalRequestResponseDto[];

  @Expose() total!: number;
  @Expose() limit!: number;
  @Expose() offset!: number;
}
