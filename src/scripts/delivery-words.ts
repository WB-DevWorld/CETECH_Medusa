import type { ExecArgs } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { newerDescription } from "./channels"
import { DELIVERY_SERVICES } from "./ghana"

/**
 * Puts today's descriptions (DELIVERY_SERVICES in ghana.ts) on delivery choices that already exist
 * (CM-047). Usage:
 *   pnpm exec medusa exec ./src/scripts/delivery-words.ts                 (shows what would change)
 *   CONFIRMED=yes pnpm exec medusa exec ./src/scripts/delivery-words.ts   (changes it)
 * It replaces a description only where our own earlier words stand, for every company. Words typed in
 * the admin, prices, names and every other setting stay. The seed leaves existing choices alone, so
 * run this after a release that changes a description; on production only on the owner's word. Safe
 * to run again.
 */
export default async function deliveryWords({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const fulfillment = container.resolve(Modules.FULFILLMENT)
  const confirmed = process.env.CONFIRMED?.trim() === "yes"
  let changes = 0
  for (const type of await fulfillment.listShippingOptionTypes({}, { take: 1000 })) {
    const service = DELIVERY_SERVICES.find((s) => type.code.endsWith(`-${s.code}`))
    if (!service) continue
    const description = newerDescription(service, type.description)
    if (!description) {
      logger.info(`${type.code}: ${type.description === service.description ? "already has today's words" : "has other words, kept"}`)
      continue
    }
    changes++
    if (confirmed) await fulfillment.updateShippingOptionTypes(type.id, { description })
    logger.info(`${type.code}: ${confirmed ? "now says" : "would say"} "${description}"`)
  }
  logger.info(confirmed ? `${changes} descriptions changed.` : `${changes} descriptions would change. Nothing was changed; add CONFIRMED=yes to do it.`)
}
