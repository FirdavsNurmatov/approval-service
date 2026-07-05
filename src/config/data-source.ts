import { DataSource } from 'typeorm';
import { loadDbConfig } from './env';
import { ApprovalRequest } from '../approval-requests/entities/approval-request.entity';
import { IdempotencyKey } from '../common/idempotency/idempotency-key.entity';
import { AuditLog } from '../audit/entities/audit-log.entity';
import { OutboxEvent } from '../outbox/entities/outbox-event.entity';
import { Init1720000000000 } from '../migrations/1720000000000-Init';

const db = loadDbConfig();

/**
 * Single DataSource definition reused by both the TypeORM CLI (migrations) and
 * the Nest runtime (see app.module.ts). `synchronize` is always off — schema is
 * owned by migrations only.
 */
export const dataSourceOptions = {
  type: 'postgres' as const,
  host: db.host,
  port: db.port,
  username: db.username,
  password: db.password,
  database: db.database,
  entities: [ApprovalRequest, IdempotencyKey, AuditLog, OutboxEvent],
  migrations: [Init1720000000000],
  synchronize: false,
};

export const AppDataSource = new DataSource(dataSourceOptions);
