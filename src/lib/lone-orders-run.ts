import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { GRACE_MINUTES, LONE_ORDERS_SQL, LOOKBACK_HOURS, type LoneOrder } from "./lone-orders"

/** The orders of the last two days whose making was cut short (./lone-orders.ts). Reads only. */
export async function findLoneOrders(container: MedusaContainer): Promise<LoneOrder[]> {
  const db = container.resolve(ContainerRegistrationKeys.PG_CONNECTION)
  return (await db.raw(LONE_ORDERS_SQL, { grace: GRACE_MINUTES, lookback: LOOKBACK_HOURS })).rows
}
