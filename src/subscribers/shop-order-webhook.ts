import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { buildEvent, sendEvent, webhookConfig } from "../lib/bridge-webhook"
import { shopOfChannel } from "../lib/paystack-reconcile"

// Tells CETECH's own shop that one of its orders was placed (issue 67), also when Paystack's message
// made the order after the customer closed the page. The same signed message as the Bridge's, with
// its own address and secret. It is a separate subscriber, so neither message waits for the other.
// Off unless CETECH_ORDER_WEBHOOK_URL and CETECH_ORDER_WEBHOOK_SECRET are set.
export default async function shopOrderWebhook({ event: { name, data }, container }: SubscriberArgs<{ id: string }>) {
  const config = webhookConfig(process.env, "CETECH_ORDER")
  if (!config) return
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data: [order] } = await query.graph({
    entity: "order",
    fields: ["id", "display_id", "status", "payment_status", "fulfillment_status", "sales_channel_id", "currency_code", "created_at", "updated_at", "canceled_at", "sales_channel.id", "sales_channel.name"],
    filters: { id: data.id },
  })
  if (!order || shopOfChannel((order as any).sales_channel) !== "cetech-shop") return
  const result = await sendEvent(config, buildEvent(name, order as any))
  if (!result.ok) {
    container.resolve(ContainerRegistrationKeys.LOGGER).warn(`The CETECH shop did not take ${name} for order ${order.id} (HTTP ${result.status}). The order itself is not affected.`)
  }
}

export const config: SubscriberConfig = { event: "order.placed" }
