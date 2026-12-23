import { Migration } from "@medusajs/framework/mikro-orm/migrations"

// The momo_payment table (CM-033).
export class Migration20261223100000 extends Migration {
  override async up(): Promise<void> {
    this.addSql(`create table if not exists "momo_payment" ("id" text not null, "order_id" text not null, "status" text check ("status" in ('awaiting_payment', 'submitted', 'confirmed', 'rejected', 'expired')) not null default 'awaiting_payment', "expires_at" timestamptz not null, "extended" boolean not null default false, "transaction_id" text null, "proof" text null, "proof_type" text null, "submitted_at" timestamptz null, "decided_at" timestamptz null, "decided_by" text null, "reason" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "momo_payment_pkey" primary key ("id"));`)
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_momo_payment_order_id_unique" ON "momo_payment" (order_id) WHERE deleted_at IS NULL;`)
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_momo_payment_deleted_at" ON "momo_payment" (deleted_at) WHERE deleted_at IS NULL;`)
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_momo_payment_status" ON "momo_payment" (status) WHERE deleted_at IS NULL;`)
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_momo_payment_transaction_id" ON "momo_payment" (transaction_id) WHERE deleted_at IS NULL;`)
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "momo_payment" cascade;`)
  }
}
