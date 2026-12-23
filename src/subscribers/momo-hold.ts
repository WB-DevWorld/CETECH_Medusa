import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework/subscribers"
import { ensureRecord, orderFacts, paidByMomo } from "../lib/momo-store"

// CM-032: an order paid by manual MoMo starts its 15-minute hold when it is placed.
export default async function momoHold({ event: { data }, container }: SubscriberArgs<{ id: string }>) {
  const order = await orderFacts(container, data.id)
  if (order && paidByMomo(order)) await ensureRecord(container, order)
}

export const config: SubscriberConfig = { event: "order.placed" }
