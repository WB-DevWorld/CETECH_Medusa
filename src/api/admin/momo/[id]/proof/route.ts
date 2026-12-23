import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { momoService } from "../../../../../lib/momo-store"

// GET /admin/momo/:id/proof: the shopper's screenshot, for staff only (CM-032).
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const [record] = (await momoService(req.scope).listMomoPayments({ id: req.params.id })) as any[]
  if (!record?.proof) {
    res.status(404).json({ type: "not_found", message: "No screenshot for this payment." })
    return
  }
  res.setHeader("content-type", record.proof_type || "application/octet-stream")
  res.setHeader("cache-control", "private, no-store")
  res.setHeader("x-content-type-options", "nosniff")
  res.send(Buffer.from(record.proof, "base64"))
}
