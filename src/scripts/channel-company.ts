import type { ExecArgs, MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { linkSalesChannelsToStockLocationWorkflow, updateStoresWorkflow } from "@medusajs/medusa/core-flows"
import { channelCompanies } from "./company"
import { onlyCompany, UNLINKED_KEY, withCompany, withoutCompany, type ChannelCompanies } from "./channels"

/**
 * Sets which company a sales channel sells (CM-028, CM-029). Usage:
 *   COMPANY_CODE=cetech CHANNEL="Matlao shop" ACTION=remove pnpm exec medusa exec ./src/scripts/channel-company.ts
 * remove: the company leaves the channel's setting (store metadata.channel_companies, so the Bridge
 *   stops putting its products there) and its stock location is unlinked from the channel. Medusa
 *   then neither offers that location's delivery and pickup in the channel nor takes stock from it
 *   for the channel's carts, so a basket can't be filled from two companies' locations.
 * add: the reverse. A fixed channel refuses other companies.
 * only: the channel sells this company alone: it is added (even to a fixed channel, which is then no
 *   longer fixed) and every other company's location is unlinked. Used to make the CETECH Next.js
 *   shop sell `cb` (CM-024: Consolidated Businesses sells every online order).
 * seller: the company sells in the channel, but its stock location is NOT linked, and a later seed
 *   doesn't link it (CM-037: several sellers share the stock of the one linked location, so a basket
 *   is not split and one store's delivery choices show). Kept in the store's metadata.unlinked_companies.
 * Safe to run again. Changes nothing else: products, stock levels, options and orders stay as they are.
 */
export default async function channelCompany({ container }: ExecArgs) {
  const code = process.env.COMPANY_CODE?.trim()
  const channelName = process.env.CHANNEL?.trim()
  const action = process.env.ACTION?.trim()
  if (!code || !channelName || !["add", "remove", "only", "seller"].includes(action ?? "")) throw new Error("Give COMPANY_CODE, CHANNEL (its name) and ACTION=add, remove, only or seller")

  const [channel] = await container.resolve(Modules.SALES_CHANNEL).listSalesChannels({ name: channelName })
  if (!channel) throw new Error(`No sales channel named ${channelName}`)
  await setChannelCompany(container, { code, channel, action: action as ChannelAction })
}

type ChannelAction = "add" | "remove" | "only" | "seller"

/** The work itself, which new-shop.ts does too (action only). */
export async function setChannelCompany(container: MedusaContainer, { code, channel, action }: { code: string; channel: { id: string; name: string }; action: ChannelAction }) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const all = await container.resolve(Modules.STOCK_LOCATION).listStockLocations({}, { take: 1000 })
  const companyOf = (l: (typeof all)[number]) => (l.metadata as Record<string, unknown> | null)?.company
  const own = all.filter((l) => companyOf(l) === code)
  if (!own.length) throw new Error(`No stock location has metadata.company = ${code}`)

  const [store] = await container.resolve(Modules.STORE).listStores()
  const current = await channelCompanies(container)
  const fixed = (store.metadata?.fixed_channels as string[] | undefined) ?? []
  const setting = action === "remove" ? withoutCompany(current, code, [channel.id])
    : action === "add" || action === "seller" ? withCompany(current, code, [channel.id], fixed)
    : onlyCompany(current, code, channel.id)
  const fixedNext = action === "only" ? fixed.filter((id) => id !== channel.id) : fixed
  const held = (store.metadata?.[UNLINKED_KEY] as ChannelCompanies | undefined) ?? {}
  const unlinked = action === "seller" ? withCompany(held, code, [channel.id]) : action === "only" ? { ...held, [channel.id]: [] } : withoutCompany(held, code, [channel.id])
  await updateStoresWorkflow(container).run({ input: { selector: { id: store.id }, update: { metadata: { ...(store.metadata ?? {}), channel_companies: setting, fixed_channels: fixedNext, [UNLINKED_KEY]: unlinked } } } })

  const link = async (id: string, name: string, how: "add" | "remove") => {
    await linkSalesChannelsToStockLocationWorkflow(container).run({ input: { id, [how]: [channel.id] } })
    logger.info(`${how === "remove" ? "Unlinked" : "Linked"} ${name} ${how === "remove" ? "from" : "to"} ${channel.name}`)
  }
  for (const location of own) await link(location.id, location.name, action === "remove" || action === "seller" ? "remove" : "add")
  if (action === "only") {
    const { data } = await query.graph({ entity: "stock_location", fields: ["id", "name", "metadata", "sales_channels.id"], filters: { id: all.map((l) => l.id) } })
    for (const l of data as { id: string; name: string; metadata?: Record<string, unknown> | null; sales_channels?: { id: string }[] }[]) {
      if (l.metadata?.company !== code && (l.sales_channels ?? []).some((c) => c?.id === channel.id)) await link(l.id, l.name, "remove")
    }
  }
  logger.info(`${channel.name} now sells: ${(setting[channel.id] ?? []).join(", ") || "no company"}${fixedNext.includes(channel.id) ? " (fixed)" : ""}`)
}
