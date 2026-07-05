import { ConflictException, Injectable } from '@nestjs/common';
import { createHash } from 'crypto';
import { EntityManager } from 'typeorm';
import { IdempotencyKey } from './idempotency-key.entity';

export interface CachedResponse {
  status: number;
  body: Record<string, unknown>;
  approvalRequestId: string | null;
}

/**
 * Deduplicates create requests. Callers pass a client-supplied key and a
 * fingerprint of the request body. The first call stores the outcome; retries
 * with the same key return it. A same-key/different-body call is a client error
 * (409) — the key was reused for a different request.
 */
@Injectable()
export class IdempotencyService {
  fingerprint(body: unknown): string {
    return createHash('sha256')
      .update(JSON.stringify(body ?? {}))
      .digest('hex');
  }

  /** Returns the cached response if this key was already used, else null. */
  async lookup(
    manager: EntityManager,
    workspaceId: string,
    key: string,
    fingerprint: string,
  ): Promise<CachedResponse | null> {
    const existing = await manager.findOne(IdempotencyKey, {
      where: { workspaceId, idempotencyKey: key },
    });
    if (!existing) {
      return null;
    }
    if (existing.requestFingerprint !== fingerprint) {
      throw new ConflictException(
        'Idempotency-Key was already used with a different request body',
      );
    }
    return {
      status: existing.responseStatus,
      body: existing.responseBody,
      approvalRequestId: existing.approvalRequestId,
    };
  }

  async store(
    manager: EntityManager,
    workspaceId: string,
    key: string,
    fingerprint: string,
    response: CachedResponse,
  ): Promise<void> {
    await manager.insert(IdempotencyKey, {
      workspaceId,
      idempotencyKey: key,
      requestFingerprint: fingerprint,
      approvalRequestId: response.approvalRequestId,
      responseStatus: response.status,
      // Cast: TypeORM's insert() otherwise treats a jsonb object as a nested entity.
      responseBody: response.body as object,
    });
  }
}
