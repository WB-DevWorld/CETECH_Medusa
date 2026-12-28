import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261225031242 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`create table if not exists "staff_change" ("id" text not null, "actor_id" text not null, "actor_type" text not null, "method" text not null, "route" text not null, "object_id" text null, "status" integer not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "staff_change_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_staff_change_deleted_at" ON "staff_change" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_staff_change_created_at" ON "staff_change" ("created_at") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "staff_change" cascade;`);
  }

}
