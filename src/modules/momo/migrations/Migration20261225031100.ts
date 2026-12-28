import { Migration } from "@medusajs/framework/mikro-orm/migrations"

// CM-050: one transaction ID confirms one order. A new column, because an ID may already be on several
// orders and the unique rule must not stop a deployment: the first payment confirmed with an ID gets
// it, and any other keeps its `transaction_id`, its status and everything else.
export class Migration20261225031100 extends Migration {
  override async up(): Promise<void> {
    this.addSql(`alter table if exists "momo_payment" add column if not exists "confirmed_transaction_id" text null;`)
    this.addSql(`update "momo_payment" m set "confirmed_transaction_id" = m."transaction_id" from (select distinct on ("transaction_id") "id" from "momo_payment" where "deleted_at" is null and "status" = 'confirmed' and "transaction_id" <> '' order by "transaction_id", "decided_at", "id") f where f."id" = m."id" and not exists (select 1 from "momo_payment" u where u."deleted_at" is null and u."confirmed_transaction_id" = m."transaction_id");`)
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_momo_payment_confirmed_transaction_id_unique" ON "momo_payment" ("confirmed_transaction_id") WHERE deleted_at IS NULL;`)
  }

  override async down(): Promise<void> {
    this.addSql(`drop index if exists "IDX_momo_payment_confirmed_transaction_id_unique";`)
    this.addSql(`alter table if exists "momo_payment" drop column if exists "confirmed_transaction_id";`)
  }
}
