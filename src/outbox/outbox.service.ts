import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { OutboxEvent } from './entities/outbox-event.entity';
import { redact } from '../common/logging/redact';

export interface OutboxInput {
  workspaceId: string;
  aggregateId: string;
  eventType: string;
  payload: Record<string, unknown>;
  occurredAt: Date;
}

/**
 * Appends a domain event to the outbox inside the caller's transaction. A future
 * publisher polls `published_at IS NULL` and forwards events to a broker.
 */
@Injectable()
export class OutboxService {
  async emit(manager: EntityManager, input: OutboxInput): Promise<void> {
    await manager.insert(OutboxEvent, {
      id: uuidv4(),
      workspaceId: input.workspaceId,
      aggregateId: input.aggregateId,
      eventType: input.eventType,
      // Only opaque IDs + status belong in an event; redact as a safety net.
      // Cast: TypeORM's insert() otherwise treats a jsonb object as a nested entity.
      payload: redact(input.payload) as object,
      occurredAt: input.occurredAt,
      publishedAt: null,
    });
  }
}
