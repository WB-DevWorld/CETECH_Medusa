import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { accountFrom, BY_SHOPPER, canCancel, CANCELLED_BY_SHOPPER, MOMO_PROVIDER_ID, view, whyNotCancel } from "../../../../../lib/momo"
import { cancelHeld, ensureRecord, momoOrder, momoService, oneAtATime, orderFacts, shutDays } from "../../../../../lib/momo-store"

// POST /store/momo/:order_id/cancel {email}: the shopper gives up an order they have not paid yet
// (CM-073), instead of waiting for its time to run out. The order is cancelled, its stock goes back on
// sale, and they can order again. Not once proof was sent or the money is in: then the answer says why
// and what to do. It takes its turn with proof, staff's decision and the end of the hold (CM-056), so
// only one of them counts. Cancelling twice gives the same answer.
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const asked = await momoOrder(req, res, ((req.body ?? {}) as { email?: string }).email)
  if (!asked) return
  const closed = await shutDays(req.scope)
  await oneAtATime(req.scope, asked.id, async () => {
    const order = (await orderFacts(req.scope, asked.id)) ?? asked
    const record = await ensureRecord(req.scope, order)
    const answer = (momo: typeof record) => view(momo, accountFrom(process.env), order, closed)
    if (record.status === "rejected" && record.decided_by === BY_SHOPPER) return void res.json({ momo: answer(record) })
    // Staff can also take the money with Medusa's own button; the record then still says "waiting".
    const paid = order.payments.some((p) => p.provider_id === MOMO_PROVIDER_ID && p.captured_at)
    if (paid || !canCancel(record)) {
      return void res.status(409).json({ type: "not_allowed", message: whyNotCancel(record, paid), momo: answer(record) })
    }
    await cancelHeld(req.scope, record, "rejected", BY_SHOPPER, CANCELLED_BY_SHOPPER)
    const [done] = await momoService(req.scope).listMomoPayments({ id: record.id })
    res.json({ momo: answer(done as unknown as typeof record) })
  })
}
