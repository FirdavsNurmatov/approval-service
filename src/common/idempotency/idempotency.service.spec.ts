import { ConflictException } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { IdempotencyService } from './idempotency.service';
import { IdempotencyKey } from './idempotency-key.entity';

describe('IdempotencyService', () => {
  const service = new IdempotencyService();

  it('produces a stable fingerprint for equal bodies', () => {
    const a = service.fingerprint({ x: 1, y: 2 });
    const b = service.fingerprint({ x: 1, y: 2 });
    expect(a).toBe(b);
    expect(a).not.toBe(service.fingerprint({ x: 1, y: 3 }));
  });

  it('returns null when the key has not been seen', async () => {
    const manager = { findOne: jest.fn().mockResolvedValue(null) } as unknown as EntityManager;
    await expect(service.lookup(manager, 'ws_1', 'k1', 'fp')).resolves.toBeNull();
  });

  it('returns the cached response on a matching fingerprint', async () => {
    const record: Partial<IdempotencyKey> = {
      requestFingerprint: 'fp',
      approvalRequestId: 'req_1',
      responseStatus: 201,
      responseBody: { id: 'req_1' },
    };
    const manager = { findOne: jest.fn().mockResolvedValue(record) } as unknown as EntityManager;
    await expect(service.lookup(manager, 'ws_1', 'k1', 'fp')).resolves.toEqual({
      status: 201,
      body: { id: 'req_1' },
      approvalRequestId: 'req_1',
    });
  });

  it('throws 409 when the same key is reused with a different body', async () => {
    const record: Partial<IdempotencyKey> = { requestFingerprint: 'other' };
    const manager = { findOne: jest.fn().mockResolvedValue(record) } as unknown as EntityManager;
    await expect(service.lookup(manager, 'ws_1', 'k1', 'fp')).rejects.toBeInstanceOf(
      ConflictException,
    );
  });
});
