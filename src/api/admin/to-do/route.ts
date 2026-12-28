import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { orderSteps } from "../../../lib/order-steps-query"
import { shopResults } from "../../../lib/shop-results-query"

// GET /admin/to-do: what waits for a person in Medusa Admin (CM-059): orders with a next step here, oldest
// first, orders ERPNext has now, and drafts to look through and publish. `more_*` says that a list was cut.
const ORDERS = 200, DRAFTS = 50

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const [orders, drafts] = await Promise.all([
    orderSteps(req.scope, { status: "pending" }, ORDERS),
    shopResults(req.scope, { status: "draft" }, DRAFTS),
  ])
  const oldestFirst = [...orders].reverse()
  const inShops = drafts.map(({ shops, ...p }) => ({ ...p, shops: shops.filter((s) => s.state === "hidden_draft") })).filter((p) => p.shops.length)
  res.json({
    orders: oldestFirst.filter((o) => o.next.who === "you"),
    with_erpnext: oldestFirst.filter((o) => o.next.who === "erpnext"),
    ready_to_publish: inShops.filter((p) => p.shops.some((s) => s.next?.where === "medusa")),
    not_ready: inShops.filter((p) => p.shops.every((s) => s.next?.where !== "medusa")),
    more_orders: orders.length === ORDERS, more_drafts: drafts.length === DRAFTS,
  })
}
