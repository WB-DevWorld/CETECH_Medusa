import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { clickOf, goodsMinor, trackingConfig } from "../lib/matlao-tracking"
import { OUTGOING_MODULE } from "../modules/outgoing"
import type OutgoingModuleService from "../modules/outgoing/service"

// M-117 addendum: tells Matlao about orders from buyers it sent here (see ../lib/matlao-tracking.ts).
// Off unless MATLAO_TRACKING_URL, MATLAO_TRACKING_STORE_KEY and MATLAO_TRACKING_TOKEN are set.
// A placed order is reported paid; a cancelled order, or a payment refunded in full, refunded.
// Nobody reads these orders later, so the line tries longer when Matlao does not answer (../lib/outgoing.ts).
// Matlao keeps one report for a repeat. A late "placed" for an order cancelled or refunded meanwhile says refunded.
export default async function matlaoTracking({ event: { name, data }, container }: SubscriberArgs<{ id: string }>) {
  if (!trackingConfig()) return
  const query = container.resolve(ContainerRegistrationKeys.QUERY)

  let orderId = data.id
  if (name === "payment.refunded") {
    const { data: [payment] } = await query.graph({ entity: "payment", fields: ["id", "amount", "refunds.amount", "payment_collection.order.id"], filters: { id: data.id } })
    const refunded = (payment?.refunds ?? []).reduce((sum: number, r: any) => sum + Number(r?.amount?.numeric ?? r?.amount ?? 0), 0)
    const paid = Number((payment as any)?.amount?.numeric ?? payment?.amount ?? 0)
    orderId = (payment as any)?.payment_collection?.order?.id
    if (!orderId || refunded < paid) return
  }
  const { data: [order] } = await query.graph({
    entity: "order",
    fields: ["id", "display_id", "currency_code", "canceled_at", "payment_collections.captured_amount", "payment_collections.refunded_amount", "metadata", "cart.metadata", "item_subtotal", "discount_subtotal"],
    filters: { id: orderId },
  })
  const clickId = order ? clickOf(order.metadata, (order as any).cart?.metadata) : null
  if (!order || !clickId) return
  const undone = (order as any).canceled_at || ((order as any).payment_collections ?? []).some((c: any) => Number(c?.refunded_amount ?? 0) > 0 && Number(c.refunded_amount) >= Number(c.captured_amount ?? 0))
  const status = name === "order.placed" && !undone ? "paid" : "refunded"
  await container.resolve<OutgoingModuleService>(OUTGOING_MODULE).send("tracking", {
    orderId: String(order.display_id ?? order.id), clickId, status,
    currency: String(order.currency_code).toUpperCase(), totalMinor: goodsMinor(order as any),
  })
}

export const config: SubscriberConfig = { event: ["order.placed", "order.canceled", "payment.refunded"] }
