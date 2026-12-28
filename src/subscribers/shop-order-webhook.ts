import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { buildEvent, webhookConfig } from "../lib/bridge-webhook"
import { paystackShops } from "../lib/launch-checks"
import { orderFacts } from "../lib/order-facts"
import { shopOfChannel } from "../lib/paystack-reconcile"
import { OUTGOING_MODULE } from "../modules/outgoing"
import type OutgoingModuleService from "../modules/outgoing/service"

// Tells CETECH's own shop that one of its orders was placed (issue 67), also when Paystack's message
// made the order after the customer closed the page. The same signed message as the Bridge's, with
// its own address and secret, and its own line (CM-066), so neither message waits for the other.
// Off unless CETECH_ORDER_WEBHOOK_URL and CETECH_ORDER_WEBHOOK_SECRET are set.
export default async function shopOrderWebhook({ event: { name, data }, container }: SubscriberArgs<{ id: string }>) {
  if (!webhookConfig(process.env, "CETECH_ORDER")) return
  const order = await orderFacts(container, data.id)
  if (shopOfChannel(order.sales_channel, null, paystackShops()) !== "cetech-shop") return
  await container.resolve<OutgoingModuleService>(OUTGOING_MODULE).send("shop", buildEvent(name, order))
}

export const config: SubscriberConfig = { event: "order.placed" }
