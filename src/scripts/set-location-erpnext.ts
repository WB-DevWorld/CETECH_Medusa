import type { ExecArgs } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { updateStockLocationsWorkflow } from "@medusajs/medusa/core-flows"
import { channelCompanies } from "./company"
import { erpnextMetadataUpdate } from "../lib/location-erpnext"

/**
 * Sets the ERPNext names on one company's stock location, the ones the Commerce Bridge puts on
 * that company's Sales Orders (docs/handover/MEDUSA-FOR-THE-BRIDGE.md, section 4). The names
 * belong to the ERPNext site the Bridge runs on, so they are given here, never written in code:
 *
 *   LOCATION_COMPANY=cetech ERPNEXT_COMPANY="..." ERPNEXT_WAREHOUSE="..." ERPNEXT_COST_CENTER="..." \
 *   [ERPNEXT_TAX_ACCOUNT="..."] [ERPNEXT_DELIVERY_ACCOUNT="..."] [CONFIRMED=yes] \
 *   medusa exec ./src/scripts/set-location-erpnext.js
 *
 * - LOCATION_COMPANY is the location's `company` short word. It must be a company listed in
 *   the store's `channel_companies`, or nothing is changed.
 * - Only the keys given change; the location's other metadata stays. An empty optional key
 *   is left as it is.
 * - CONFIRMED=yes also clears `placeholder` (use it when these are the real names, as the owner
 *   confirms them). Without it, `placeholder` stays as it is.
 * - Running it again with the same values changes nothing. The seed never overwrites these.
 */
export default async function setLocationErpnext({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const code = process.env.LOCATION_COMPANY?.trim().toLowerCase()
  if (!code) throw new Error("Give LOCATION_COMPANY (the location's company short word, such as cetech).")

  const setting = await channelCompanies(container)
  const known = new Set(Object.values(setting).flat())
  if (!known.has(code)) throw new Error(`"${code}" is not a company in the store's channel_companies (${[...known].join(", ") || "none"}). Nothing changed.`)

  const locations = await container.resolve(Modules.STOCK_LOCATION).listStockLocations({}, { take: 500 })
  const matches = locations.filter((l: any) => String(l.metadata?.company ?? "").toLowerCase() === code)
  if (matches.length !== 1) throw new Error(`Expected one stock location with company "${code}", found ${matches.length}. Nothing changed.`)
  const location = matches[0] as any

  const { metadata, changed } = erpnextMetadataUpdate(location.metadata, process.env)
  if (!changed.length) {
    logger.info(`${location.name}: already set. Nothing changed.`)
    return
  }
  await updateStockLocationsWorkflow(container).run({ input: { selector: { id: location.id }, update: { metadata } } })
  logger.info(`${location.name}: set ${changed.join(", ")}.`)
}
