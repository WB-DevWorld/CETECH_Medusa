import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { taxSplitOf } from "../../../../../lib/tax-split-query"

// GET /store/orders/:id/tax-split: the same split for a placed order (order page, receipt).
// Like GET /store/orders/:id, it needs the order id, which only the buyer's checkout knows.
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  res.json({ tax_split: await taxSplitOf(req.scope, "order", req.params.id, req.query.lines === "true") })
}
