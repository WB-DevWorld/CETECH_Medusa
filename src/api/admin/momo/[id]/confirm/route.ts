import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { Modules } from "@medusajs/framework/utils"
import { capturePaymentWorkflow } from "@medusajs/medusa/core-flows"
import { MOMO_PROVIDER_ID } from "../../../../../lib/momo"
import { momoService, oneAtATime, orderFacts } from "../../../../../lib/momo-store"

// POST /admin/momo/:id/confirm: staff saw the money arrive in the MoMo account (CM-033). The
// order's payment is captured, so the order counts as paid. The MoMo transaction ID becomes the
// payment's `data.reference`, which the Commerce Bridge records as the payment reference in ERPNext.
// Of two decisions at the same moment only the first counts (CM-056).
export async function POST(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const service = momoService(req.scope)
  const [found] = (await service.listMomoPayments({ id: req.params.id })) as any[]
  if (!found) return void res.status(404).json({ type: "not_found", message: "No such MoMo payment." })
  await oneAtATime(req.scope, found.order_id, async () => {
    const [record] = (await service.listMomoPayments({ id: found.id })) as any[]
    if (record.status !== "submitted") return void res.status(409).json({ type: "not_allowed", message: `Only a payment sent for confirmation can be confirmed; this one is ${record.status.replace("_", " ")}.` })
    const order = await orderFacts(req.scope, record.order_id)
    const payment = order?.payments.find((p) => p.provider_id === MOMO_PROVIDER_ID && !p.canceled_at)
    if (!order || !payment) return void res.status(409).json({ type: "not_allowed", message: "The order or its payment is gone; check the order." })
    const by = req.auth_context?.actor_id ?? "staff"
    if (!payment.captured_at) {
      const payments = req.scope.resolve(Modules.PAYMENT)
      const [current] = await payments.listPayments({ id: payment.id }, { select: ["id", "data"] })
      await payments.updatePayment({ id: payment.id, data: { ...((current as any)?.data ?? {}), method: "momo_manual", reference: record.transaction_id } } as never)
    }
    if (!payment.captured_at) await capturePaymentWorkflow(req.scope).run({ input: { payment_id: payment.id, captured_by: by } as never })
    const updated = await service.updateMomoPayments({ id: record.id, status: "confirmed", decided_at: new Date(), decided_by: by } as never)
    res.json({ momo_payment: { id: (updated as any).id, status: "confirmed" } })
  })
}
