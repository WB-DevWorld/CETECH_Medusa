import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { askedFor } from "../../../../lib/shop-results"
import { shopResults } from "../../../../lib/shop-results-query"

// GET /admin/bridge/shop-results?external_id=PIM-1,PIM-2 (or product_id=prod_...): for each shop, whether
// a shopper can buy the product now, why not, and who does what next (CM-059). For the Commerce Bridge's
// screens and the product page in Medusa Admin. It changes nothing.
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const asked = askedFor(req.query as Record<string, unknown>)
  if (typeof asked === "string") return void res.status(400).json({ type: "invalid_data", message: asked })
  const products = await shopResults(req.scope, { [asked.key]: asked.values }, asked.values.length)
  const found = new Set(products.map((p) => (asked.key === "id" ? p.product_id : p.external_id)))
  res.json({ checked_at: new Date().toISOString(), products, missing: asked.values.filter((v) => !found.has(v)) })
}
