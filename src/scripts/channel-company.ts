import type { ExecArgs } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { linkSalesChannelsToStockLocationWorkflow, updateStoresWorkflow } from "@medusajs/medusa/core-flows"
import { channelCompanies } from "./company"
import { withCompany, withoutCompany } from "./channels"

/**
 * Takes a company out of a sales channel, or puts it back (CM-027). Usage:
 *   COMPANY_CODE=cetech CHANNEL="Matlao shop" ACTION=remove pnpm exec medusa exec ./src/scripts/channel-company.ts
 * remove: the company leaves the channel's setting (store metadata.channel_companies, so the Bridge
 * stops putting its products there) and its stock location is unlinked from the channel. Medusa
 * then neither offers that location's delivery and pickup in the channel nor takes stock from it
 * for the channel's carts, so a basket can't be filled from two companies' locations.
 * add: the reverse. A fixed channel (CETECH Next.js shop) refuses other companies. Safe to run again.
 * Changes nothing else: products, stock levels, options and orders stay as they are.
 */
export default async function channelCompany({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const code = process.env.COMPANY_CODE?.trim()
  const channelName = process.env.CHANNEL?.trim()
  const action = process.env.ACTION?.trim()
  if (!code || !channelName || (action !== "add" && action !== "remove")) throw new Error('Give COMPANY_CODE, CHANNEL (its name) and ACTION=add or ACTION=remove')

  const [channel] = await container.resolve(Modules.SALES_CHANNEL).listSalesChannels({ name: channelName })
  if (!channel) throw new Error(`No sales channel named ${channelName}`)
  const locations = (await container.resolve(Modules.STOCK_LOCATION).listStockLocations({}, { take: 1000 }))
    .filter((l) => (l.metadata as Record<string, unknown> | null)?.company === code)
  if (!locations.length) throw new Error(`No stock location has metadata.company = ${code}`)

  const stores = container.resolve(Modules.STORE)
  const [store] = await stores.listStores()
  const current = await channelCompanies(container)
  const setting = action === "remove"
    ? withoutCompany(current, code, [channel.id])
    : withCompany(current, code, [channel.id], (store.metadata?.fixed_channels as string[] | undefined) ?? [])
  await updateStoresWorkflow(container).run({ input: { selector: { id: store.id }, update: { metadata: { ...(store.metadata ?? {}), channel_companies: setting } } } })

  for (const location of locations) {
    await linkSalesChannelsToStockLocationWorkflow(container).run({ input: { id: location.id, [action]: [channel.id] } })
    logger.info(`${action === "remove" ? "Unlinked" : "Linked"} ${location.name} ${action === "remove" ? "from" : "to"} ${channel.name}`)
  }
  logger.info(`${channel.name} now sells: ${(setting[channel.id] ?? []).join(", ") || "no company"}`)
}
