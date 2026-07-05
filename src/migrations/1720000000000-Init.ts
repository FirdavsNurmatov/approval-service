import { MigrationInterface, QueryRunner } from 'typeorm';

export class Init1720000000000 implements MigrationInterface {
  name = 'Init1720000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "approval_requests_source_type_enum" AS ENUM('publication', 'scenario', 'edit', 'external')`,
    );
    await queryRunner.query(
      `CREATE TYPE "approval_status_enum" AS ENUM('pending', 'approved', 'rejected', 'canceled')`,
    );
    await queryRunner.query(
      `CREATE TYPE "audit_action_enum" AS ENUM('created', 'approved', 'rejected', 'canceled')`,
    );

    await queryRunner.query(`
      CREATE TABLE "approval_requests" (
        "id" uuid NOT NULL,
        "workspace_id" text NOT NULL,
        "source_type" "approval_requests_source_type_enum" NOT NULL,
        "source_id" text NOT NULL,
        "title" text NOT NULL,
        "description" text,
        "reviewer_user_ids" jsonb NOT NULL DEFAULT '[]',
        "status" "approval_status_enum" NOT NULL DEFAULT 'pending',
        "decision_comment" text,
        "decision_reason" text,
        "decided_by_user_id" text,
        "decided_at" timestamptz,
        "created_by_user_id" text NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_approval_requests" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_approval_requests_ws_created" ON "approval_requests" ("workspace_id", "created_at")`,
    );

    await queryRunner.query(`
      CREATE TABLE "idempotency_keys" (
        "workspace_id" text NOT NULL,
        "idempotency_key" text NOT NULL,
        "request_fingerprint" text NOT NULL,
        "approval_request_id" uuid,
        "response_status" int NOT NULL,
        "response_body" jsonb NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_idempotency_keys" PRIMARY KEY ("workspace_id", "idempotency_key")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "audit_log" (
        "id" uuid NOT NULL,
        "workspace_id" text NOT NULL,
        "approval_request_id" uuid NOT NULL,
        "actor_user_id" text NOT NULL,
        "action" "audit_action_enum" NOT NULL,
        "from_status" "approval_status_enum",
        "to_status" "approval_status_enum" NOT NULL,
        "metadata" jsonb NOT NULL DEFAULT '{}',
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_audit_log" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_audit_log_ws_request" ON "audit_log" ("workspace_id", "approval_request_id")`,
    );

    await queryRunner.query(`
      CREATE TABLE "outbox" (
        "id" uuid NOT NULL,
        "workspace_id" text NOT NULL,
        "aggregate_id" uuid NOT NULL,
        "event_type" text NOT NULL,
        "payload" jsonb NOT NULL,
        "occurred_at" timestamptz NOT NULL,
        "published_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_outbox" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_outbox_unpublished" ON "outbox" ("published_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "outbox"`);
    await queryRunner.query(`DROP TABLE "audit_log"`);
    await queryRunner.query(`DROP TABLE "idempotency_keys"`);
    await queryRunner.query(`DROP TABLE "approval_requests"`);
    await queryRunner.query(`DROP TYPE "audit_action_enum"`);
    await queryRunner.query(`DROP TYPE "approval_status_enum"`);
    await queryRunner.query(`DROP TYPE "approval_requests_source_type_enum"`);
  }
}
