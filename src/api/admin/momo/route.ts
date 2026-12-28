import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { sharedId } from "../../../lib/momo"
import { momoService, ordersFacts, paymentsWithIds } from "../../../lib/momo-store"

// GET /admin/momo?status=submitted: manual MoMo payments for staff (CM-033), newest first, with
// each order's number, email and total. The screenshot is fetched separately (./[id]/proof).
// `same_id` names the other orders that gave the same transaction ID, for a payment still to check (CM-050).
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const status = typeof req.query.status === "string" && req.query.status ? req.query.status : undefined
  const records = await momoService(req.scope).listMomoPayments(status ? { status } as never : {}, { order: { created_at: "DESC" }, take: 200, select: ["id", "order_id", "status", "expires_at", "extended", "transaction_id", "proof_type", "submitted_at", "decided_at", "decided_by", "reason", "created_at"] } as never)
  const same = await paymentsWithIds(req.scope, (records as any[]).filter((r) => r.status === "submitted").map((r) => r.transaction_id))
  const orders = await ordersFacts(req.scope, [...new Set([...(records as any[]), ...same].map((r) => r.order_id))])
  const rows = (records as any[]).map((r) => {
    const order = orders.get(r.order_id)
    return { ...r, has_proof: !!r.proof_type, same_id: r.status === "submitted" ? sharedId(r, same, orders).map(({ order: number, status, cancelled }) => ({ order: number, status, cancelled })) : [], order: order ? { id: order.id, display_id: order.display_id, email: order.email, total: order.total, status: order.status } : null }
  })
  res.json({ momo_payments: rows })
}
