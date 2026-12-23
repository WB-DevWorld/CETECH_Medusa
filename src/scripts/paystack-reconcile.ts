import type { ExecArgs } from "@medusajs/framework/types"
import { describeGap } from "../lib/paystack-reconcile"
import { findPaidWithoutOrder, GRACE_MINUTES, LOOKBACK_HOURS, reconcileEnabled } from "../lib/paystack-reconcile-run"

// Runs the MX-001 check once and prints the result (read-only; sends no alert).
//   medusa exec ./src/scripts/paystack-reconcile.js
export default async function run({ container }: ExecArgs) {
  if (!reconcileEnabled()) {
    console.log("paystack-reconcile: off (no PAYSTACK_SECRET_KEY, or PAYSTACK_RECONCILE=off)")
    return
  }
  const { checked, gaps } = await findPaidWithoutOrder(container)
  console.log(`${checked} successful Paystack payments in the last ${LOOKBACK_HOURS} hours (a payment counts as missing its order only after ${GRACE_MINUTES} minutes).`)
  if (!gaps.length) console.log("None of this shop's payments is missing its order.")
  else {
    console.log(`${gaps.length} paid WITHOUT an order:`)
    for (const g of gaps) console.log(`- ${describeGap(g)}`)
  }
}
