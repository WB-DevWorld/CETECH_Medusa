import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261223093600 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "matlao_plan_payment" drop constraint if exists "matlao_plan_payment_cart_id_unique";`);
    this.addSql(`alter table if exists "matlao_plan_payment" drop constraint if exists "matlao_plan_payment_invoice_id_unique";`);
    this.addSql(`create table if not exists "matlao_plan_payment" ("id" text not null, "invoice_id" text not null, "plan" text not null, "interval" text not null, "kind" text not null, "amount_minor" integer not null, "currency" text not null, "cart_id" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "matlao_plan_payment_pkey" primary key ("id"));`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_matlao_plan_payment_invoice_id_unique" ON "matlao_plan_payment" ("invoice_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_matlao_plan_payment_cart_id_unique" ON "matlao_plan_payment" ("cart_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_matlao_plan_payment_deleted_at" ON "matlao_plan_payment" ("deleted_at") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "matlao_plan_payment" cascade;`);
  }

}
