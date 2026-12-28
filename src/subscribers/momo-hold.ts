import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework/subscribers"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { sendAlert } from "../lib/alerts"
import { ensureRecord, lastPiecesHeld, orderFacts, paidByMomo } from "../lib/momo-store"

// CM-033: an order paid by manual MoMo starts its 15-minute hold when it is placed. CM-045: staff are
// told when it holds the last pieces of a product, because nobody else can buy that product meanwhile.
export default async function momoHold({ event: { data }, container }: SubscriberArgs<{ id: string }>) {
  const order = await orderFacts(container, data.id)
  if (!order || !paidByMomo(order)) return
  const record = await ensureRecord(container, order)
  if (order.status === "canceled" || (record.status !== "awaiting_payment" && record.status !== "submitted")) return // a late run: decided already
  try {
    const last = await lastPiecesHeld(container, order.id)
    if (!last.length) return
    const text = `MoMo order ${order.display_id ?? order.id} is not paid yet and holds the last pieces of: ${last.join(", ")}. Check it in MoMo payments in the admin.`
    container.resolve(ContainerRegistrationKeys.LOGGER).info(`momo-hold: ${text}`)
    await sendAlert(process.env.ALERT_WEBHOOK_URL, `[CETECH Medusa ${process.env.MEDUSA_ENV || "medusa"}] ${text}`)
  } catch (e) {
    // The hold is made; only the message to staff is missing.
    container.resolve(ContainerRegistrationKeys.LOGGER).warn(`momo-hold: could not tell staff about order ${order.id} (${(e as Error).message})`)
  }
}

export const config: SubscriberConfig = { event: "order.placed" }
