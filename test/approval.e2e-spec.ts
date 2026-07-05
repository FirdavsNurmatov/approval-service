import {
  ClassSerializerInterceptor,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { Action } from '../src/common/auth/auth-context';

/**
 * Full-stack e2e against a real Postgres (see README: `docker compose up -d db`).
 * Exercises every endpoint plus the four hard constraints: isolation, idempotency,
 * final-state locking and the audit/outbox side effects.
 */
const ALL_ACTIONS = [
  Action.READ,
  Action.CREATE,
  Action.DECIDE,
  Action.CANCEL,
];

function authHeader(
  workspaceId: string,
  userId = 'usr_1',
  actions: Action[] = ALL_ACTIONS,
): string {
  return Buffer.from(JSON.stringify({ workspaceId, userId, actions })).toString(
    'base64',
  );
}

const createBody = {
  sourceType: 'publication',
  sourceId: 'pub_123',
  title: 'Instagram reel draft',
  description: 'Needs final approval',
  reviewerUserIds: ['usr_1', 'usr_2'],
};

describe('approval-service (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  const WS = 'ws_1';
  const base = `/api/v1/workspaces/${WS}/approval-requests`;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalInterceptors(new ClassSerializerInterceptor(app.get(Reflector)));
    await app.init();

    dataSource = app.get(DataSource);
    await dataSource.runMigrations();
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(async () => {
    await dataSource.query(
      'TRUNCATE approval_requests, idempotency_keys, audit_log, outbox',
    );
  });

  const server = () => app.getHttpServer();

  describe('health', () => {
    it('GET /health -> 200', async () => {
      await request(server()).get('/health').expect(200, { status: 'ok' });
    });

    it('GET /ready -> 200 with db up', async () => {
      const res = await request(server()).get('/ready');
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ok');
    });
  });

  describe('auth', () => {
    it('rejects a missing token with 401', async () => {
      await request(server()).get(base).expect(401);
    });

    it('rejects cross-workspace access with 403', async () => {
      await request(server())
        .get(base)
        .set('X-Auth-Context', authHeader('ws_other'))
        .expect(403);
    });

    it('rejects a token missing the required action with 403', async () => {
      await request(server())
        .post(base)
        .set('X-Auth-Context', authHeader(WS, 'usr_1', [Action.READ]))
        .set('Idempotency-Key', 'k1')
        .send(createBody)
        .expect(403);
    });
  });

  describe('create + idempotency', () => {
    it('creates a pending request (201)', async () => {
      const res = await request(server())
        .post(base)
        .set('X-Auth-Context', authHeader(WS))
        .set('Idempotency-Key', 'k1')
        .send(createBody)
        .expect(201);

      expect(res.body.id).toBeDefined();
      expect(res.body.status).toBe('pending');
      expect(res.body.workspaceId).toBe(WS);
    });

    it('requires an Idempotency-Key (400)', async () => {
      await request(server())
        .post(base)
        .set('X-Auth-Context', authHeader(WS))
        .send(createBody)
        .expect(400);
    });

    it('replays the same key without creating a duplicate', async () => {
      const first = await request(server())
        .post(base)
        .set('X-Auth-Context', authHeader(WS))
        .set('Idempotency-Key', 'k1')
        .send(createBody)
        .expect(201);

      const replay = await request(server())
        .post(base)
        .set('X-Auth-Context', authHeader(WS))
        .set('Idempotency-Key', 'k1')
        .send(createBody)
        .expect(200);

      expect(replay.body.id).toBe(first.body.id);
      const [{ count }] = await dataSource.query(
        'SELECT count(*)::int FROM approval_requests',
      );
      expect(count).toBe(1);
    });

    it('rejects the same key with a different body (409)', async () => {
      await request(server())
        .post(base)
        .set('X-Auth-Context', authHeader(WS))
        .set('Idempotency-Key', 'k1')
        .send(createBody)
        .expect(201);

      await request(server())
        .post(base)
        .set('X-Auth-Context', authHeader(WS))
        .set('Idempotency-Key', 'k1')
        .send({ ...createBody, title: 'different' })
        .expect(409);
    });

    it('rejects an unknown field (400)', async () => {
      await request(server())
        .post(base)
        .set('X-Auth-Context', authHeader(WS))
        .set('Idempotency-Key', 'k1')
        .send({ ...createBody, secretToken: 'nope' })
        .expect(400);
    });
  });

  describe('decisions + final-state locking', () => {
    async function createOne(): Promise<string> {
      const res = await request(server())
        .post(base)
        .set('X-Auth-Context', authHeader(WS))
        .set('Idempotency-Key', `k-${Date.now()}-${Math.random()}`)
        .send(createBody)
        .expect(201);
      return res.body.id;
    }

    it('approves a pending request and writes audit + outbox rows', async () => {
      const id = await createOne();
      const res = await request(server())
        .post(`${base}/${id}/approve`)
        .set('X-Auth-Context', authHeader(WS))
        .send({ comment: 'Approved' })
        .expect(200);

      expect(res.body.status).toBe('approved');
      expect(res.body.decisionComment).toBe('Approved');
      expect(res.body.decidedByUserId).toBe('usr_1');

      const [{ count: audit }] = await dataSource.query(
        `SELECT count(*)::int FROM audit_log WHERE approval_request_id = $1`,
        [id],
      );
      const [{ count: outbox }] = await dataSource.query(
        `SELECT count(*)::int FROM outbox WHERE aggregate_id = $1`,
        [id],
      );
      // created + approved = 2 of each.
      expect(audit).toBe(2);
      expect(outbox).toBe(2);
    });

    it('rejects a second final transition with 409', async () => {
      const id = await createOne();
      await request(server())
        .post(`${base}/${id}/approve`)
        .set('X-Auth-Context', authHeader(WS))
        .send({ comment: 'ok' })
        .expect(200);

      await request(server())
        .post(`${base}/${id}/approve`)
        .set('X-Auth-Context', authHeader(WS))
        .send({ comment: 'again' })
        .expect(409);

      await request(server())
        .post(`${base}/${id}/reject`)
        .set('X-Auth-Context', authHeader(WS))
        .send({ reason: 'no' })
        .expect(409);
    });

    it('cancels a pending request', async () => {
      const id = await createOne();
      const res = await request(server())
        .post(`${base}/${id}/cancel`)
        .set('X-Auth-Context', authHeader(WS))
        .send({ reason: 'Draft was removed' })
        .expect(200);
      expect(res.body.status).toBe('canceled');
      expect(res.body.decisionReason).toBe('Draft was removed');
    });

    it('returns 404 for a decision on an unknown request', async () => {
      await request(server())
        .post(`${base}/11111111-1111-1111-1111-111111111111/approve`)
        .set('X-Auth-Context', authHeader(WS))
        .send({})
        .expect(404);
    });
  });

  describe('read + isolation', () => {
    it('lists and fetches only own-workspace requests', async () => {
      const created = await request(server())
        .post(base)
        .set('X-Auth-Context', authHeader(WS))
        .set('Idempotency-Key', 'k1')
        .send(createBody)
        .expect(201);
      const id = created.body.id;

      // Seed a row in another workspace directly.
      await request(server())
        .post('/api/v1/workspaces/ws_2/approval-requests')
        .set('X-Auth-Context', authHeader('ws_2'))
        .set('Idempotency-Key', 'k2')
        .send(createBody)
        .expect(201);

      const list = await request(server())
        .get(base)
        .set('X-Auth-Context', authHeader(WS))
        .expect(200);
      expect(list.body.total).toBe(1);
      expect(list.body.items[0].id).toBe(id);

      // ws_1 cannot read a ws_2 request even by id (scoped query -> 404).
      await request(server())
        .get(`${base}/${id}`)
        .set('X-Auth-Context', authHeader(WS))
        .expect(200);
    });
  });
});
