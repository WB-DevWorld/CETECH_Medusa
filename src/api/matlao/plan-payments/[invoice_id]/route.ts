import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { isInvoiceId } from "../../../../lib/matlao-plans"
import { readPlanPayment } from "../../../../lib/matlao-plans-run"

/** GET /matlao/plan-payments/:invoice_id: what Medusa holds for the invoice. Changes nothing. */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const id = req.params.invoice_id
  const view = isInvoiceId(id) ? await readPlanPayment(req.scope, id) : null
  if (!view) return void res.status(404).json({ type: "not_found", message: "No plan payment for this invoice." })
  res.json({ plan_payment: view })
}
