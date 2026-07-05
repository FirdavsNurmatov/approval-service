import { instanceToPlain } from 'class-transformer';
import { ApprovalRequestResponseDto } from './approval-request-response.dto';
import {
  ApprovalRequest,
  ApprovalStatus,
  SourceType,
} from '../entities/approval-request.entity';

describe('ApprovalRequestResponseDto serialization', () => {
  it('emits only whitelisted fields and drops anything extra', () => {
    const entity = {
      id: 'req_1',
      workspaceId: 'ws_1',
      sourceType: SourceType.PUBLICATION,
      sourceId: 'pub_1',
      title: 'draft',
      description: null,
      reviewerUserIds: ['usr_1'],
      status: ApprovalStatus.PENDING,
      decisionComment: null,
      decisionReason: null,
      decidedByUserId: null,
      decidedAt: null,
      createdByUserId: 'usr_0',
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-01T00:00:00Z'),
    } as ApprovalRequest;

    const dto = ApprovalRequestResponseDto.from(entity);
    // Simulate a leaked internal field that must never be serialised.
    (dto as unknown as Record<string, unknown>).providerToken = 'secret';

    const plain = instanceToPlain(dto);
    expect(plain).not.toHaveProperty('providerToken');
    expect(plain.id).toBe('req_1');
    expect(plain.status).toBe('pending');
  });
});
