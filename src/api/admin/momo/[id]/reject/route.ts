import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { cancelHeld, momoService, oneAtATime } from "../../../../../lib/momo-store"

// POST /admin/momo/:id/reject {reason}: the money did not arrive, the amount is wrong, or the
// proof is not real (CM-033). Of two decisions at the same moment only the first counts (CM-056). The order is cancelled, its stock goes back on sale, and the shop
// shows the shopper that the payment could not be confirmed. The reason is for staff and the shopper.
export async function POST(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const reason = String(((req.body ?? {}) as { reason?: unknown }).reason ?? "").trim().slice(0, 300)
  if (!reason) return void res.status(400).json({ type: "invalid_data", message: "Give a reason (it is shown to the shopper)." })
  const service = momoService(req.scope)
  const [found] = (await service.listMomoPayments({ id: req.params.id })) as any[]
  if (!found) return void res.status(404).json({ type: "not_found", message: "No such MoMo payment." })
  await oneAtATime(req.scope, found.order_id, async () => {
    const [record] = (await service.listMomoPayments({ id: found.id })) as any[]
    if (record.status !== "submitted" && record.status !== "awaiting_payment") return void res.status(409).json({ type: "not_allowed", message: `This payment is already ${record.status}.` })
    await cancelHeld(req.scope, record, "rejected", req.auth_context?.actor_id ?? "staff", reason)
    res.json({ momo_payment: { id: record.id, status: "rejected" } })
  })
}
