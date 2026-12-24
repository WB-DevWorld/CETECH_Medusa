import type { ExecArgs } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { createRegionsWorkflow, updateStoresWorkflow } from "@medusajs/medusa/core-flows"
import { DOLLARS, GHANA } from "./ghana"

/**
 * Makes the dollar region (CM-036): US dollars as a second currency of the store, and a region in
 * dollars with every country that has no region yet. Ghana stays in the Ghana region. The region gets
 * NO payment method, so a dollar basket can be filled but not paid: how dollar orders are paid is
 * the owner's decision. This is the switch for the delivery-address step and the daily rate as well.
 *   pnpm exec medusa exec ./src/scripts/dollars.ts
 * Safe to run again: nothing is made twice, and nothing of the Ghana region changes.
 */
export default async function dollars({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const regions = container.resolve(Modules.REGION)
  const [ghana] = await regions.listRegions({ name: GHANA.regionName })
  if (!ghana) throw new Error("Run the seed first")

  const [store] = await container.resolve(Modules.STORE).listStores({}, { relations: ["supported_currencies"] })
  const held = store.supported_currencies ?? []
  if (held.some((c) => c.currency_code === DOLLARS.currency)) logger.info("The store has dollars already")
  else {
    await updateStoresWorkflow(container).run({ input: { selector: { id: store.id }, update: { supported_currencies: [
      ...held.map((c) => ({ currency_code: c.currency_code, is_default: c.is_default, is_tax_inclusive: true })),
      { currency_code: DOLLARS.currency, is_default: false, is_tax_inclusive: true },
    ] } } })
    logger.info("Added dollars to the store's currencies")
  }

  const [region] = await regions.listRegions({ currency_code: DOLLARS.currency })
  if (region) return logger.info(`The dollar region exists already: ${region.name}`)
  const countries = (await regions.listCountries({}, { select: ["iso_2", "region_id"], take: 1000 }))
    .filter((c) => !(c as { region_id?: string | null }).region_id && c.iso_2 !== GHANA.country)
    .map((c) => c.iso_2)
  await createRegionsWorkflow(container).run({ input: { regions: [{ name: DOLLARS.regionName, currency_code: DOLLARS.currency, countries, payment_providers: [], automatic_taxes: true, is_tax_inclusive: true }] } })
  logger.info(`Made region ${DOLLARS.regionName} with ${countries.length} countries and no payment method`)
}
