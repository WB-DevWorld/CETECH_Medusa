import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { notice, sendAlert } from "../../../../../lib/alerts"
import { accountFrom, cleanTransactionId, open, readProof, view } from "../../../../../lib/momo"
import { ensureRecord, momoOrder, momoService, oneAtATime, oneOrderForId, sharedIdOf, shutDays } from "../../../../../lib/momo-store"

// POST /store/momo/:order_id/proof {email, transaction_id, screenshot}: "I have made payment"
// (CM-033). Both are required. The payment then waits for staff, who confirm or reject it in the
// admin; the shop tells the shopper to check again within 1 hour. A transaction ID that another
// order was confirmed with is refused. One that another order only gave is taken, and staff are told
// (CM-050). Proofs with the same ID take turns, so the second one's message names the first (CM-056).
// Staff are alerted (ALERT_WEBHOOK_URL), without customer details.
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const body = (req.body ?? {}) as { email?: string; transaction_id?: unknown; screenshot?: unknown }
  const order = await momoOrder(req, res, body.email)
  if (!order) return
  const closed = await shutDays(req.scope)
  const service = momoService(req.scope)
  const account = accountFrom(process.env)
  await oneAtATime(req.scope, order.id, async () => {
    const record = await ensureRecord(req.scope, order)
    if (!open(record)) {
      const message = record.status === "awaiting_payment" || record.status === "expired"
        ? "The time to pay has run out and the order was cancelled. If you already sent money, contact us with the transaction ID."
        : record.status === "rejected"
          ? "This order was cancelled. If you already sent money for it, contact us with the transaction ID."
          : "This payment has already been sent for confirmation."
      res.status(409).json({ type: "not_allowed", message, momo: view(record, account, order, closed) })
      return
    }
    const transactionId = cleanTransactionId(body.transaction_id)
    if (!transactionId) {
      res.status(400).json({ type: "invalid_data", message: "Enter the transaction ID from your MoMo message (letters and numbers, at least 6)." })
      return
    }
    const proof = readProof(body.screenshot)
    if (!proof.ok) {
      res.status(400).json({ type: "invalid_data", message: proof.message })
      return
    }
    const saved = await oneOrderForId(req.scope, transactionId, async () => {
      const { shared, usedBy } = await sharedIdOf(req.scope, record, transactionId)
      if (usedBy) return null
      const updated = await service.updateMomoPayments({ id: record.id, status: "submitted", transaction_id: transactionId, proof: proof.base64, proof_type: proof.type, submitted_at: new Date() } as never)
      return { updated, also: shared.map((o) => o.order) }
    })
    if (!saved) {
      res.status(409).json({ type: "duplicate_error", message: "This transaction ID was already used for another order. Check the ID in your MoMo message. If it is right, contact us with it." })
      return
    }
    const { updated, also } = saved
    const warning = also.length ? ` Its transaction ID was also given for order ${also.join(", ")}: compare them before you confirm.` : ""
    void sendAlert(process.env.ALERT_WEBHOOK_URL, notice(`MoMo payment to check: order ${order.display_id ?? order.id}, GHS ${order.total}.${warning}`, `/momo?payment=${record.id}`)).catch(() => {})
    res.json({ momo: view(updated as never, account, order, closed) })
  })
}
