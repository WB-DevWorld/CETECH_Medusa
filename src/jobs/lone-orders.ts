import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { sendAlert } from "../lib/alerts"
import { describeLone, loneNews } from "../lib/lone-orders"
import { findLoneOrders } from "../lib/lone-orders-run"

// Every 10 minutes: tells staff about an order whose making was cut short (CM-055, ../lib/lone-orders.ts).
// It never cancels one. Told once for each order; after a restart, or by another server's worker, again.
let told: ReadonlySet<string> = new Set()

export default async function loneOrders(container: MedusaContainer) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  try {
    const found = await findLoneOrders(container)
    for (const order of found) logger.warn(`lone-orders: ${describeLone(order)}`)
    const news = loneNews(found, told)
    const sent = !news.message || await sendAlert(process.env.ALERT_WEBHOOK_URL, `[CETECH Medusa ${process.env.MEDUSA_ENV || "medusa"}] ${news.message}`)
    // Not taken by the channel: told again in ten minutes.
    if (sent) told = news.told
  } catch (e) {
    logger.warn(`lone-orders: could not check (${(e as Error).message})`)
  }
}

export const config = { name: "lone-orders", schedule: "*/10 * * * *" }
