import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { BRIDGE_TOPICS, buildEvent, sendEvent, webhookConfig } from "../lib/bridge-webhook"

// Tells the Commerce Bridge about an order's changes (see ../lib/bridge-webhook.ts).
// Off unless BRIDGE_WEBHOOK_URL and BRIDGE_WEBHOOK_SECRET are set.
type Data = { id?: string; order_id?: string; fulfillment_id?: string }

export default async function bridgeOrderWebhooks({ event: { name, data }, container }: SubscriberArgs<Data>) {
  const config = webhookConfig()
  if (!config) return
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)

  let orderId = data.order_id ?? data.id
  let paymentId: string | undefined
  if (name.startsWith("payment.")) {
    paymentId = data.id
    const { data: [payment] } = await query.graph({ entity: "payment", fields: ["id", "payment_collection.order.id"], filters: { id: data.id } })
    orderId = (payment as any)?.payment_collection?.order?.id
    if (!orderId) return // a payment that belongs to no order (yet): nothing for the Bridge
  }
  if (!orderId) return
  const { data: [order] } = await query.graph({
    entity: "order",
    fields: ["id", "display_id", "status", "payment_status", "fulfillment_status", "sales_channel_id", "currency_code", "created_at", "updated_at", "canceled_at"],
    filters: { id: orderId },
  })
  if (!order) return
  const event = buildEvent(name, order as any, { payment_id: paymentId, fulfillment_id: data.fulfillment_id })
  const result = await sendEvent(config, event)
  if (!result.ok) logger.warn(`The Commerce Bridge did not take ${name} for order ${order.id} (HTTP ${result.status}). Its hourly read will pick the order up.`)
}

export const config: SubscriberConfig = { event: [...BRIDGE_TOPICS] }
