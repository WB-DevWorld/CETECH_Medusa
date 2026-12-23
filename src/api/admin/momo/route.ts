import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { momoService, orderFacts } from "../../../lib/momo-store"

// GET /admin/momo?status=submitted: manual MoMo payments for staff (CM-032), newest first, with
// each order's number, email and total. The screenshot is fetched separately (./[id]/proof).
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const status = typeof req.query.status === "string" && req.query.status ? req.query.status : undefined
  const records = await momoService(req.scope).listMomoPayments(status ? { status } as never : {}, { order: { created_at: "DESC" }, take: 200, select: ["id", "order_id", "status", "expires_at", "extended", "transaction_id", "proof_type", "submitted_at", "decided_at", "decided_by", "reason", "created_at"] } as never)
  const rows: any[] = []
  for (const r of records as any[]) {
    const order = await orderFacts(req.scope, r.order_id)
    rows.push({ ...r, has_proof: !!r.proof_type, order: order ? { id: order.id, display_id: order.display_id, email: order.email, total: order.total, status: order.status } : null })
  }
  res.json({ momo_payments: rows })
}
