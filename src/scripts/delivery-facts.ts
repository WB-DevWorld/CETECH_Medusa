import { isDeepStrictEqual } from "node:util"
import type { ExecArgs } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { factsFor, namesFor, withFacts } from "../lib/delivery-facts"

/**
 * Writes each delivery choice's rules as values into its `metadata.cetech_delivery`, so that a shop
 * can say "order within 2 hours", and its short names and French text (../lib/delivery-facts.ts).
 * The French text follows the English one, so run this again whenever a choice's text changes. Usage:
 *   ACTION=show pnpm exec medusa exec ./src/scripts/delivery-facts.ts   (changes nothing)
 *   ACTION=on   pnpm exec medusa exec ./src/scripts/delivery-facts.ts
 *   ACTION=off  pnpm exec medusa exec ./src/scripts/delivery-facts.ts   (undo)
 * Prices, names and what is offered stay as they are, and so do the other metadata fields, also those
 * inside `cetech_delivery` that are not ours. A shop
 * that doesn't ask for metadata sees no difference. Safe to run again.
 */
export default async function deliveryFacts({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const fulfillment = container.resolve(Modules.FULFILLMENT)
  const action = process.env.ACTION?.trim()
  if (action !== "show" && action !== "on" && action !== "off") throw new Error("Give ACTION=show, ACTION=on or ACTION=off")

  const options = await fulfillment.listShippingOptions({}, { relations: ["type"], take: 1000 })
  for (const option of options) {
    const facts = factsFor(option.type?.code)
    if (!facts) continue
    const has = option.metadata?.cetech_delivery ?? null
    const wanted = withFacts(has, action === "off" ? null : { ...facts, ...namesFor(option.type) })
    if (action === "show" || isDeepStrictEqual(has, wanted)) {
      logger.info(`${option.type?.code}: ${JSON.stringify(has)}`)
      continue
    }
    await fulfillment.updateShippingOptions(option.id, { metadata: { ...option.metadata, cetech_delivery: wanted } } as never)
    logger.info(`${option.type?.code}: now ${JSON.stringify(wanted)}`)
  }
}
