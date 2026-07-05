# DESIGN — approval-service

## Service boundary

The service owns exactly one thing: the **approval lifecycle** of a piece of
content. Everything else (the content itself, users, workspaces, publishing) lives
in other services and is referenced only by opaque string IDs
(`sourceId`, `reviewerUserIds`, `workspaceId`, `userId`). Consequences:

- No foreign keys to external entities and no validation of their existence —
  IDs are trusted inputs from the caller/gateway.
- The service stores **no content, media, secrets, tokens, emails, URLs or
  provider payloads**. Its API and events carry only IDs, a title/description, a
  status, and decision text.
- Integration with other services is **event-based** (outbox), not synchronous.

## Data model

| Table               | Purpose                                                        |
| ------------------- | ------------------------------------------------------------- |
| `approval_requests` | the aggregate: source ref, reviewers, status, decision fields |
| `idempotency_keys`  | `(workspace_id, key)` → cached create response + fingerprint   |
| `audit_log`         | one immutable row per successful state change                  |
| `outbox`            | one domain event per state change, awaiting publication        |

`approval_requests` key columns: `workspace_id` (tenant), `source_type`
(`publication|scenario|edit|external`), `source_id`, `title`, `description`,
`reviewer_user_ids` (jsonb), `status`, decision fields (`decision_comment`,
`decision_reason`, `decided_by_user_id`, `decided_at`), and audit timestamps.
Listing is served by the `(workspace_id, created_at)` index.

## State machine

```
pending ──approve──▶ approved   (final)
        ──reject───▶ rejected   (final)
        ──cancel───▶ canceled   (final)
```

`pending` is the only mutable state. Every decision handler locks the row
(`SELECT ... FOR UPDATE`), and if the current status is already final it returns
**409 Conflict**. This single rule enforces the requirement that *"after a final
decision a request must not move to another final state."* The lock also makes
concurrent decisions on the same request safe: one wins, the other sees the final
state and gets 409.

## Tenant isolation

Two layers:

1. **Edge:** `AuthGuard` requires the token's `workspaceId` to equal the URL
   `{workspace_id}` (else 403).
2. **Data:** every query is filtered by `workspace_id`. A cross-tenant id lookup
   returns 404, never another workspace's row.

## Idempotency / retry handling

Create requires an `Idempotency-Key` header. Within the create transaction we:

1. look up `(workspace_id, key)`;
2. if present and the request **fingerprint** (sha256 of the normalized body)
   matches → return the stored response (HTTP 200), no new row;
3. if present but the fingerprint differs → **409** (key reused for a different
   request);
4. if absent → create the request and store the key + response in the **same
   transaction**.

Because the insert and the idempotency record commit atomically, a client retry
after a network failure can never produce a duplicate. Decisions are made
naturally idempotent by the final-state lock rather than by a key.

## Audit trail

Every successful change writes one `audit_log` row **inside the same
transaction** as the state change, capturing `actor_user_id`, `action`,
`from_status → to_status`, and a small redacted metadata blob. The trail can
never diverge from the data because they share a transaction.

## Events / integration (transactional outbox)

Each state change also appends one row to `outbox`
(`approval_request.created|approved|rejected|canceled`) in the same transaction.
Event payloads contain only opaque IDs + status. A future **publisher worker**
(not included) polls `WHERE published_at IS NULL`, forwards to a broker
(Kafka/RabbitMQ), and stamps `published_at`. This gives at-least-once delivery
without a broker being required to run the service today, and keeps events
consistent with the DB (no dual-write problem).

## Secret / PII hygiene

Defence in depth so nothing sensitive reaches responses, logs or events:

- **Responses:** DTOs are `@Exclude()`d at class level with per-field `@Expose()`,
  serialized by a global `ClassSerializerInterceptor` — only whitelisted fields
  are ever emitted.
- **Input:** global `ValidationPipe` with `whitelist + forbidNonWhitelisted`
  rejects unknown fields (400), so junk/secret fields can't be stored.
- **Logs:** a `RedactingLogger` masks any key matching
  `token|secret|authorization|email|url|payload|...` before writing.
- **Events & audit metadata:** built from an explicit ID/status whitelist and
  passed through the same redactor.

## Known trade-offs

- **No outbox publisher / no broker.** Events are persisted but not dispatched;
  the polling worker is intentionally left as an integration point (per scope).
- **Auth is a stub.** A base64 JSON header stands in for a real IdP/JWT. The
  action model and isolation checks are real; only the token verification is not.
- **Single-node assumptions.** Row locking handles concurrency correctly on one
  Postgres; no distributed coordination is attempted.
- **No soft delete / history table** beyond the audit log; the aggregate is
  mutated in place and history is reconstructable from `audit_log` + `outbox`.
- **Idempotency keys are not garbage-collected.** A production system would
  TTL-expire old keys.
