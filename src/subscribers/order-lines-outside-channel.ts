import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { sendAlert } from "../lib/alerts"
import { linesOutsideChannel, type OrderForChannelCheck } from "../lib/channel-guard"

// MX-002: the channel guard (CM-026) does not run at completion, because the shopper may have
// paid already. So a product taken off the shop between "add to basket" and payment still
// becomes an order line. This marks such an order so staff see it before promising the goods:
// order metadata `lines_not_in_shop` lists the lines (shown in the Admin's order metadata),
// the log has a warning, and ALERT_WEBHOOK_URL is told when set. Nothing is cancelled or
// refunded here; a person decides (supply it, substitute with the buyer's yes, or refund).
export default async function orderLinesOutsideChannel({ event: { data }, container }: SubscriberArgs<{ id: string }>) {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const { data: [order] } = await query.graph({
    entity: "order",
    fields: ["id", "display_id", "metadata", "sales_channel_id", "items.id", "items.title", "items.product_title", "items.variant_id", "items.variant.product.sales_channels.id"],
    filters: { id: data.id },
  })
  if (!order) return
  const outside = linesOutsideChannel(order as unknown as OrderForChannelCheck)
  if (!outside.length) return
  const orderModule = container.resolve(Modules.ORDER)
  await orderModule.updateOrders([{ id: order.id, metadata: { ...(order.metadata ?? {}), lines_not_in_shop: outside } }])
  const text = `Order ${order.display_id ?? order.id} was paid with ${outside.length} line(s) no longer sold in this shop: ${outside.map((l) => l.title).join("; ")}. Check before promising them: supply, substitute with the buyer's agreement, or refund.`
  logger.warn(`order-lines-outside-channel: ${text}`)
  const where = process.env.MEDUSA_ENV || "medusa"
  await sendAlert(process.env.ALERT_WEBHOOK_URL, `[CETECH Medusa ${where}] ${text}`)
}

export const config: SubscriberConfig = { event: "order.placed" }
