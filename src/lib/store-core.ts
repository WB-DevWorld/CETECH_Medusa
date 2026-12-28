import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { coreKeys } from "./launch-checks"
import { type Core, signedCore } from "./paystack-core"

type Raw = { raw(sql: string, values: unknown[]): Promise<{ rows: unknown[] }> }

/**
 * Remembers the newest `core` seen on a channel (CM-071), and says whether this one is at least as new. In one step, so
 * that two servers never disagree. Without it, an old `core` with its right signature could be written back, and the
 * money would go to an account the store has left.
 */
export async function isNewest(scope: MedusaContainer, channel: string, core: Core): Promise<boolean> {
  const db = scope.resolve(ContainerRegistrationKeys.PG_CONNECTION) as unknown as Raw
  const { rows } = await db.raw(
    `insert into store_core as seen (id, version) values (?, ?)
     on conflict (id) do update set version = excluded.version, updated_at = now() where seen.version::bigint <= excluded.version::bigint
     returning id`, [channel, String(core.version)])
  return rows.length === 1
}

/** `core` that may move money: signed by the platform for this channel, and not older than one seen before. */
export async function coreInForce(scope: MedusaContainer, channel: { id: string; metadata?: unknown }): Promise<Core | null> {
  const core = signedCore(channel, coreKeys())
  return core && (await isNewest(scope, channel.id, core)) ? core : null
}
