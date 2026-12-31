import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { accountFrom, CANCELLED_AFTER_PAYMENT, view } from "../../../../lib/momo"
import { ensureRecord, momoOrder, shutDays } from "../../../../lib/momo-store"

// GET /store/momo/:order_id?email=...: the order's MoMo payment for the waiting screen (CM-033):
// the amount, the account to pay, the time left, whether the one extension is offered, and the
// status after the shopper sent proof. The order's email must match, so an order id alone shows nothing.
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const order = await momoOrder(req, res, req.query.email)
  if (!order) return
  const closed = await shutDays(req.scope)
  const record = await ensureRecord(req.scope, order)
  const momo = view(record, accountFrom(process.env), order, closed)
  if (order.status === "canceled" && record.status === "confirmed") {
    momo.message = CANCELLED_AFTER_PAYMENT
    momo.cancelled_by = "shop"
  }
  res.json({ momo })
}
