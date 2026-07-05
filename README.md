# approval-service

A backend service for the **content approval workflow**. It accepts approval
requests for content before publication and records the final decision
(approve / reject / cancel). External entities — publications, scenarios, users,
workspaces — are referenced only by opaque IDs; this service does not implement
any neighbouring service.

## Stack

- **NestJS 11 + TypeScript** (pnpm)
- **PostgreSQL** via TypeORM, with **TypeORM migrations**
- **Transactional outbox** for future event integration
- **Jest + supertest** for unit and e2e tests

## Quick start (Docker)

```bash
docker compose up --build
```

This starts Postgres, builds the API, **runs migrations automatically**
(`DB_RUN_MIGRATIONS=true`), and serves on <http://localhost:3000>.

```bash
curl localhost:3000/health   # {"status":"ok"}
curl localhost:3000/ready    # readiness incl. DB ping
```

## Local run (without Docker for the API)

```bash
pnpm install
docker compose up -d db          # just Postgres (host port 5433)
cp .env.example .env             # DB_PORT=5433 matches the compose mapping
pnpm migration:run               # apply migrations
pnpm start:dev                   # http://localhost:3000
```

## Tests

```bash
pnpm test                        # unit tests (no DB required)

docker compose up -d db          # e2e needs Postgres
pnpm test:e2e                    # full HTTP e2e via supertest
```

The e2e suite connects using the `DB_*` env vars (defaults match
`docker-compose.yml`) and runs migrations itself before the suite.

## Authentication (local stub)

There is no real identity provider. Every request under `/api/v1/...` must carry
an **`X-Auth-Context`** header: a base64-encoded JSON object with the workspace,
the user, and the list of granted actions.

```json
{
  "workspaceId": "ws_1",
  "userId": "usr_1",
  "actions": ["approval:read", "approval:create", "approval:decide", "approval:cancel"]
}
```

Encode it:

```bash
TOKEN=$(printf '%s' '{"workspaceId":"ws_1","userId":"usr_1","actions":["approval:read","approval:create","approval:decide","approval:cancel"]}' | base64 -w0)
```

Rules enforced:

- **Missing / malformed token → 401.**
- The token's `workspaceId` **must equal** the `{workspace_id}` in the URL, or
  the request is **403** (workspace isolation).
- Each route requires a specific action; a token lacking it → **403**.

| Action            | Grants                    |
| ----------------- | ------------------------- |
| `approval:read`   | list / get requests       |
| `approval:create` | create a request          |
| `approval:decide` | approve / reject          |
| `approval:cancel` | cancel                    |

## API

All business endpoints are workspace-scoped under
`/api/v1/workspaces/{workspace_id}/approval-requests`.

| Method & path                          | Action            | Notes                                  |
| -------------------------------------- | ----------------- | -------------------------------------- |
| `GET /health`                          | —                 | liveness                               |
| `GET /ready`                           | —                 | readiness (DB ping)                    |
| `POST .../approval-requests`           | `approval:create` | **requires `Idempotency-Key` header**  |
| `GET .../approval-requests`            | `approval:read`   | `?status=&limit=&offset=`              |
| `GET .../approval-requests/{id}`       | `approval:read`   |                                        |
| `POST .../{id}/approve`                | `approval:decide` | body `{ "comment": "..." }` (optional) |
| `POST .../{id}/reject`                 | `approval:decide` | body `{ "reason": "..." }`             |
| `POST .../{id}/cancel`                 | `approval:cancel` | body `{ "reason": "..." }`             |

### Example walkthrough

```bash
TOKEN=$(printf '%s' '{"workspaceId":"ws_1","userId":"usr_1","actions":["approval:read","approval:create","approval:decide","approval:cancel"]}' | base64 -w0)
BASE=localhost:3000/api/v1/workspaces/ws_1/approval-requests

# create (idempotent)
curl -s -X POST $BASE \
  -H "X-Auth-Context: $TOKEN" \
  -H "Idempotency-Key: create-001" \
  -H 'Content-Type: application/json' \
  -d '{"sourceType":"publication","sourceId":"pub_123","title":"Instagram reel draft","description":"Needs final approval","reviewerUserIds":["usr_1","usr_2"]}'

# list
curl -s $BASE -H "X-Auth-Context: $TOKEN"

# approve (use the id from create)
curl -s -X POST $BASE/<id>/approve \
  -H "X-Auth-Context: $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"comment":"Approved"}'
```

Re-running the create with the same `Idempotency-Key` returns the original
request (HTTP 200) and creates no duplicate. Any decision on an already-decided
request returns **409**.

## Migrations

```bash
pnpm migration:run        # apply
pnpm migration:revert     # roll back the last migration
pnpm migration:generate src/migrations/<Name>   # after entity changes
```

See **[DESIGN.md](./DESIGN.md)** for the data model, service boundaries,
idempotency handling, events/integration, and known trade-offs.
