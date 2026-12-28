import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { paystackShops } from "./launch-checks"
import { SESSION_FACTS_SQL, factsByRef, findGaps, listSuccessful, type Gap } from "./paystack-reconcile"

// The part of MX-001 that needs Medusa: reads Paystack and the database. Read-only.
type Container = { resolve: (key: string) => any }

export const LOOKBACK_HOURS = 48
export const GRACE_MINUTES = 20

/** Off when there is no Paystack key, or PAYSTACK_RECONCILE=off. */
export function reconcileEnabled(env = process.env): boolean {
  return !!env.PAYSTACK_SECRET_KEY && env.PAYSTACK_RECONCILE !== "off"
}

export async function findPaidWithoutOrder(container: Container, now = Date.now()): Promise<{ checked: number; gaps: Gap[] }> {
  const txs = await listSuccessful(process.env.PAYSTACK_SECRET_KEY as string, new Date(now - LOOKBACK_HOURS * 3_600_000))
  const refs = txs.map((t) => t.reference).filter((r): r is string => typeof r === "string")
  let rows: any[] = []
  if (refs.length) {
    const pg = container.resolve(ContainerRegistrationKeys.PG_CONNECTION)
    const result = await pg.raw(SESSION_FACTS_SQL, [refs])
    rows = result.rows ?? result
  }
  return { checked: txs.length, gaps: findGaps(txs, factsByRef(rows), now, GRACE_MINUTES * 60_000, paystackShops()) }
}
