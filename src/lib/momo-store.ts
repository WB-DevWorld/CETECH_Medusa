import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils"
import { cancelOrderWorkflow } from "@medusajs/medusa/core-flows"
import { MOMO_MODULE } from "../modules/momo"
import type MomoModuleService from "../modules/momo/service"
import { holdEnds, MOMO_PROVIDER_ID, type MomoRecord } from "./momo"

// Reading and changing manual MoMo payments (CM-033); the rules are in ./momo.ts.

export type OrderFacts = {
  id: string
  display_id: number | null
  email: string | null
  total: number
  created_at: string
  status: string
  payments: { id: string; provider_id: string; captured_at: string | null; canceled_at: string | null }[]
}

export const momoService = (scope: MedusaContainer) => scope.resolve(MOMO_MODULE) as MomoModuleService

export async function orderFacts(scope: MedusaContainer, orderId: string): Promise<OrderFacts | null> {
  const query = scope.resolve(ContainerRegistrationKeys.QUERY)
  const { data } = await query.graph({
    entity: "order",
    fields: ["id", "display_id", "email", "total", "created_at", "status", "payment_collections.payments.id", "payment_collections.payments.provider_id", "payment_collections.payments.captured_at", "payment_collections.payments.canceled_at"],
    filters: { id: orderId },
  })
  const order = data[0] as any
  if (!order) return null
  const payments = ((order.payment_collections ?? []) as any[]).flatMap((c) => c?.payments ?? []).filter(Boolean)
  return {
    id: order.id,
    display_id: order.display_id ?? null,
    email: order.email ?? null,
    total: Number(order.total?.numeric ?? order.total ?? 0),
    created_at: new Date(order.created_at).toISOString(),
    status: order.status,
    payments: payments.map((p: any) => ({ id: p.id, provider_id: p.provider_id, captured_at: p.captured_at ?? null, canceled_at: p.canceled_at ?? null })),
  }
}

export const paidByMomo = (order: OrderFacts) => order.payments.some((p) => p.provider_id === MOMO_PROVIDER_ID)

/** The order's MoMo record, made on first sight (the hold runs from when the order was placed). */
export async function ensureRecord(scope: MedusaContainer, order: OrderFacts): Promise<MomoRecord> {
  const service = momoService(scope)
  const [found] = await service.listMomoPayments({ order_id: order.id })
  if (found) return found as unknown as MomoRecord
  try {
    return (await service.createMomoPayments({ order_id: order.id, status: "awaiting_payment", expires_at: holdEnds(order.created_at) } as never)) as unknown as MomoRecord
  } catch {
    // Made at the same moment by the subscriber or another request.
    const [again] = await service.listMomoPayments({ order_id: order.id })
    if (again) return again as unknown as MomoRecord
    throw new Error("Could not start the MoMo payment for this order")
  }
}

/**
 * Cancels the order (its stock goes back on sale) and records why. Never an order whose money is in:
 * staff can also press Medusa's own "Capture payment" on the order, and cancelling a paid order
 * records a refund nobody sent. That payment is marked confirmed instead, and the caller is told.
 */
export async function cancelHeld(scope: MedusaContainer, record: MomoRecord, status: "rejected" | "expired", by: string, reason: string | null) {
  const order = await orderFacts(scope, record.order_id)
  if (order && order.status !== "canceled" && order.payments.some((p) => p.provider_id === MOMO_PROVIDER_ID && p.captured_at)) {
    await momoService(scope).updateMomoPayments({ id: record.id, status: "confirmed", decided_at: new Date(), decided_by: by } as never)
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "This payment is already captured on the order, so it is now marked confirmed. To undo the sale, refund it on the order.")
  }
  if (order && order.status !== "canceled") await cancelOrderWorkflow(scope).run({ input: { order_id: order.id, canceled_by: by } as never })
  await momoService(scope).updateMomoPayments({ id: record.id, status, decided_at: new Date(), decided_by: by, reason } as never)
}

/** The order for a shop request, when its email matches and it is paid by MoMo; otherwise answers 404. */
export async function momoOrder(req: MedusaRequest, res: MedusaResponse, email: unknown): Promise<OrderFacts | null> {
  const order = await orderFacts(req.scope, req.params.order_id)
  const same = order?.email && typeof email === "string" && email.trim().toLowerCase() === order.email.toLowerCase()
  if (!order || !same || !paidByMomo(order)) {
    res.status(404).json({ type: "not_found", message: "No MoMo payment for this order and email." })
    return null
  }
  return order
}
