import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { orderSteps } from "../../../../../lib/order-steps-query"

// GET /admin/orders/:id/next-step: where the order stands and what staff do next, for its page in Admin (CM-059).
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const [found] = await orderSteps(req.scope, { id: req.params.id }, 1)
  if (!found) return void res.status(404).json({ type: "not_found", message: "No such order." })
  res.json({ next_step: found.next })
}
