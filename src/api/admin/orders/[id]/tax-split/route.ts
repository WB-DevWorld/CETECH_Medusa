import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { taxSplitOf } from "../../../../../lib/tax-split-query"

// GET /admin/orders/:id/tax-split: the order's VAT, NHIL and GETFund for the admin order page.
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  res.json({ tax_split: await taxSplitOf(req.scope, "order", req.params.id, req.query.lines === "true") })
}
