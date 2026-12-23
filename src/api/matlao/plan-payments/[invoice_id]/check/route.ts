import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { isInvoiceId } from "../../../../../lib/matlao-plans"
import { checkPlanPayment } from "../../../../../lib/matlao-plans-run"

/** POST /matlao/plan-payments/:invoice_id/check: ask Paystack now, and make the order if it is paid. */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const id = req.params.invoice_id
  const view = isInvoiceId(id) ? await checkPlanPayment(req.scope, id) : null
  if (!view) return void res.status(404).json({ type: "not_found", message: "No plan payment for this invoice." })
  res.json({ plan_payment: view })
}
