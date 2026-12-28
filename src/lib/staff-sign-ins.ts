import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { isBridgeUser } from "./bridge-access"

type Knex = { raw(sql: string, values?: unknown[]): Promise<{ rows: Record<string, unknown>[] }> }
export const staffDb = (container: MedusaContainer) => container.resolve(ContainerRegistrationKeys.PG_CONNECTION) as unknown as Knex

export type StaffSignIn = { user_id: string; email: string; sign_in: string | null; second_step: boolean }

/** Everybody who can use Medusa Admin, and whether their sign-in has a second step. The Bridge's user is no person. */
export async function staffSignIns(container: MedusaContainer): Promise<StaffSignIn[]> {
  const { rows } = await staffDb(container).raw(`
    select a.id, a.app_metadata->>'user_id' as user_id,
           exists(select 1 from auth_mfa_factor f where f.auth_identity_id = a.id and f.status = 'enabled' and f.deleted_at is null) as second_step
      from auth_identity a
     where a.deleted_at is null and a.app_metadata->>'user_id' is not null`)
  const byUser = new Map(rows.map((r) => [r.user_id as string, r]))
  const users = await container.resolve(Modules.USER).listUsers({}, { take: null as never })
  return users.filter((u) => !isBridgeUser(u)).map((u) => {
    const row = byUser.get(u.id)
    return { user_id: u.id, email: u.email, sign_in: (row?.id as string) ?? null, second_step: row?.second_step === true }
  })
}

/** Titles of the live secret keys whose maker is no longer staff. Such a key goes on working until it is revoked. */
export async function keysOfFormerStaff(container: MedusaContainer): Promise<string[]> {
  const keys = await container.resolve(Modules.API_KEY).listApiKeys({ type: "secret" }, { take: null as never })
  const users = new Set((await container.resolve(Modules.USER).listUsers({}, { select: ["id"], take: null as never })).map((u) => u.id))
  return keys.filter((k) => (!k.revoked_at || new Date(k.revoked_at).getTime() > Date.now()) && !users.has(k.created_by)).map((k) => k.title)
}
