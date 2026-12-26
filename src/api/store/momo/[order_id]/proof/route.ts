import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { sendAlert } from "../../../../../lib/alerts"
import { accountFrom, cleanTransactionId, open, readProof, view } from "../../../../../lib/momo"
import { ensureRecord, momoOrder, momoService, oneAtATime, oneOrderForId, shutDays } from "../../../../../lib/momo-store"

// POST /store/momo/:order_id/proof {email, transaction_id, screenshot}: "I have made payment"
// (CM-033). Both are required. The payment then waits for staff, who confirm or reject it in the
// admin; the shop tells the shopper to check again within 1 hour. A transaction ID already given
// for another order is refused. Staff are alerted (ALERT_WEBHOOK_URL), without customer details.
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const body = (req.body ?? {}) as { email?: string; transaction_id?: unknown; screenshot?: unknown }
  const order = await momoOrder(req, res, body.email)
  if (!order) return
  const closed = await shutDays(req.scope)
  const account = accountFrom(process.env)
  const service = momoService(req.scope)
  await oneAtATime(req.scope, order.id, async () => {
    const record = await ensureRecord(req.scope, order)
    if (!open(record)) {
      const message = record.status === "awaiting_payment" || record.status === "expired"
        ? "The time to pay has run out and the order was cancelled. If you already sent money, contact us with the transaction ID."
        : "This payment has already been sent for confirmation."
      return void res.status(409).json({ type: "not_allowed", message, momo: view(record, account, order.total, closed) })
    }
    const transactionId = cleanTransactionId(body.transaction_id)
    if (!transactionId) return void res.status(400).json({ type: "invalid_data", message: "Enter the transaction ID from your MoMo message (letters and numbers, at least 6)." })
    const proof = readProof(body.screenshot)
    if (!proof.ok) return void res.status(400).json({ type: "invalid_data", message: proof.message })
    const updated = await oneOrderForId(req.scope, transactionId, async () => {
      const used = (await service.listMomoPayments({ transaction_id: transactionId })).filter((r: any) => r.order_id !== order.id && r.status !== "rejected")
      if (used.length) return null
      return service.updateMomoPayments({ id: record.id, status: "submitted", transaction_id: transactionId, proof: proof.base64, proof_type: proof.type, submitted_at: new Date() } as never)
    })
    if (!updated) return void res.status(409).json({ type: "duplicate_error", message: "This transaction ID was already used for another order. Check the ID in your MoMo message." })
    const where = process.env.MEDUSA_ENV || "medusa"
    void sendAlert(process.env.ALERT_WEBHOOK_URL, `[CETECH Medusa ${where}] MoMo payment to check: order ${order.display_id ?? order.id}, GHS ${order.total}. Open MoMo payments in the admin.`).catch(() => {})
    res.json({ momo: view(updated as never, account, order.total, closed) })
  })
}
