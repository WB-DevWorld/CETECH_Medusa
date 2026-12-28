import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { BRIDGE_TOPICS, buildEvent, webhookConfig } from "../lib/bridge-webhook"
import { orderFacts } from "../lib/order-facts"
import { OUTGOING_MODULE } from "../modules/outgoing"
import type OutgoingModuleService from "../modules/outgoing/service"

// Tells the Commerce Bridge about an order's changes (see ../lib/bridge-webhook.ts).
// It only puts the message in the Bridge's own line, so a Bridge that doesn't answer holds up nothing here (CM-066).
// Off unless BRIDGE_WEBHOOK_URL and BRIDGE_WEBHOOK_SECRET are set.
type Data = { id?: string; order_id?: string; fulfillment_id?: string }

export default async function bridgeOrderWebhooks({ event: { name, data }, container }: SubscriberArgs<Data>) {
  if (!webhookConfig()) return
  const query = container.resolve(ContainerRegistrationKeys.QUERY)

  let orderId = data.order_id ?? data.id
  let paymentId: string | undefined
  if (name.startsWith("payment.")) {
    paymentId = data.id
    const { data: [payment] } = await query.graph({ entity: "payment", fields: ["id", "payment_collection.order.id"], filters: { id: data.id } })
    orderId = (payment as any)?.payment_collection?.order?.id
    if (!orderId) return // a payment that belongs to no order (yet): nothing for the Bridge
  }
  if (!orderId) return
  const order = await orderFacts(container, orderId)
  const event = buildEvent(name, order, { payment_id: paymentId, fulfillment_id: data.fulfillment_id })
  await container.resolve<OutgoingModuleService>(OUTGOING_MODULE).send("bridge", event)
}

export const config: SubscriberConfig = { event: [...BRIDGE_TOPICS] }
