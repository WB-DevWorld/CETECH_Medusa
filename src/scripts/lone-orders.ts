import type { ExecArgs } from "@medusajs/framework/types"
import { describeLone, GRACE_MINUTES, LOOKBACK_HOURS } from "../lib/lone-orders"
import { findLoneOrders } from "../lib/lone-orders-run"

// Lists orders whose making was cut short (CM-055). Reads only, sends no alert.
//   medusa exec ./src/scripts/lone-orders.js
export default async function run({ container }: ExecArgs) {
  const found = await findLoneOrders(container)
  console.log(`${found.length} orders of the last ${LOOKBACK_HOURS} hours were cut short (an order counts only after ${GRACE_MINUTES} minutes).`)
  for (const order of found) console.log(`- ${describeLone(order)}`)
}
