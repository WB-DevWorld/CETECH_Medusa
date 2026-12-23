import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { PlanRequestError, parsePlanPayment, type PlanPaymentRequest } from "../../../lib/matlao-plans"
import { startPlanPayment } from "../../../lib/matlao-plans-run"

/** POST /matlao/plan-payments: start (or get back) the payment of one Matlao invoice. */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  let asked: PlanPaymentRequest
  try {
    asked = parsePlanPayment(req.body)
  } catch (e) {
    if (!(e instanceof PlanRequestError)) throw e
    res.status(400).json({ type: "invalid_data", message: e.message })
    return
  }
  res.json({ plan_payment: await startPlanPayment(req.scope, asked) })
}
