import { ApprovalStatus, isFinal } from './approval-request.entity';

describe('approval status state machine', () => {
  it('treats pending as non-final', () => {
    expect(isFinal(ApprovalStatus.PENDING)).toBe(false);
  });

  it('treats approved/rejected/canceled as final', () => {
    expect(isFinal(ApprovalStatus.APPROVED)).toBe(true);
    expect(isFinal(ApprovalStatus.REJECTED)).toBe(true);
    expect(isFinal(ApprovalStatus.CANCELED)).toBe(true);
  });
});
