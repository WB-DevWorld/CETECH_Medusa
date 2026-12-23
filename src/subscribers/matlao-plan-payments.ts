import { randomUUID } from "node:crypto"
import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { sendEvent } from "../lib/bridge-webhook"
import { plansConfig } from "../lib/launch-checks"
import type { PlanEvent } from "../lib/matlao-plans"
import { invoiceOfCart } from "../lib/matlao-plans-run"

// Tells Matlao that a plan was paid, refunded or cancelled (CM-032). Signed like the Bridge's
// messages, with MATLAO_PLANS_SECRET. The message only names the invoice: Matlao reads the payment
// back before it changes a plan, so a lost or repeated message does no harm. Off unless set up.
const TOPICS: Record<string, PlanEvent["topic"]> = { "order.placed": "plan.paid", "payment.refunded": "plan.refunded", "order.canceled": "plan.cancelled" }

export default async function matlaoPlanPayments({ event: { name, data }, container }: SubscriberArgs<{ id: string }>) {
  const config = plansConfig()
  if (!config) return
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  let orderId: string | undefined = data.id
  if (name === "payment.refunded") {
    const { data: [payment] } = await query.graph({ entity: "payment", fields: ["id", "payment_collection.order.id"], filters: { id: data.id } })
    orderId = (payment as any)?.payment_collection?.order?.id
  }
  if (!orderId) return
  const { data: [link] } = await query.graph({ entity: "order_cart", fields: ["cart_id"], filters: { order_id: orderId } })
  const invoice = link?.cart_id ? await invoiceOfCart(container, link.cart_id) : null
  if (!invoice) return
  const event: PlanEvent = { id: randomUUID(), topic: TOPICS[name], occurred_at: new Date().toISOString(), invoice_id: invoice }
  const result = await sendEvent({ url: config.webhookUrl, secret: config.secret }, event)
  if (!result.ok) container.resolve(ContainerRegistrationKeys.LOGGER).warn(`Matlao did not take ${event.topic} for invoice ${invoice} (HTTP ${result.status}). Its own check will pick it up.`)
}

export const config: SubscriberConfig = { event: Object.keys(TOPICS) }
