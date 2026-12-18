import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { taxSplitOf } from "../../../../../lib/tax-split-query"

// GET /store/carts/:id/tax-split: VAT, NHIL and GETFund of the cart, rounded to the pesewa,
// with net + taxes = total exactly. For the basket and checkout screens (storefront contract, call 8).
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  res.json({ tax_split: await taxSplitOf(req.scope, "cart", req.params.id, req.query.lines === "true") })
}
