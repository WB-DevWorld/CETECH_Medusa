import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { accountFrom, canExtend, extendedEnd, view } from "../../../../../lib/momo"
import { ensureRecord, momoOrder, momoService, oneAtATime, shutDays } from "../../../../../lib/momo-store"

// POST /store/momo/:order_id/extend {email}: the one extra 15 minutes, offered when 5 minutes or
// fewer are left (CM-033). A second request, or one too early, is refused.
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const body = (req.body ?? {}) as { email?: string }
  const order = await momoOrder(req, res, body.email)
  if (!order) return
  const closed = await shutDays(req.scope)
  await oneAtATime(req.scope, order.id, async () => {
    const record = await ensureRecord(req.scope, order)
    if (!canExtend(record)) {
      const why = record.extended ? "The time can be extended only once." : record.status !== "awaiting_payment" ? "This payment is no longer waiting." : "The time can be extended when 5 minutes or fewer are left."
      res.status(409).json({ type: "not_allowed", message: why, momo: view(record, accountFrom(process.env), order.total, closed) })
      return
    }
    const updated = await momoService(req.scope).updateMomoPayments({ id: record.id, extended: true, expires_at: extendedEnd(record) } as never)
    res.json({ momo: view(updated as never, accountFrom(process.env), order.total, closed) })
  })
}
