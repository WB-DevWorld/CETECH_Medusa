import type { ExecArgs } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { createApiKeysWorkflow, createSalesChannelsWorkflow, linkSalesChannelsToApiKeyWorkflow } from "@medusajs/medusa/core-flows"
import { paystackShops } from "../lib/launch-checks"
import { PLANS_CHANNEL } from "../lib/matlao-plans"
import { sellsOnly, shopLabel, UNLINKED_KEY, type ChannelCompanies } from "./channels"
import { setChannelCompany } from "./channel-company"
import { channelCompanies } from "./company"
import { CHANNELS } from "./ghana"

/**
 * Sets up a new brand's shop (CM-051): its sales channel, the one company that sells there with that
 * company's stock location, and a publishable key for this channel alone. Usage:
 *   SHOP_NAME="Acme Tools" COMPANY_CODE=cb pnpm exec medusa exec ./src/scripts/new-shop.ts              (shows, changes nothing)
 *   SHOP_NAME="Acme Tools" COMPANY_CODE=cb ACTION=make pnpm exec medusa exec ./src/scripts/new-shop.ts
 * Safe to run again: it makes only what is missing, and prints the key and what is left to do each time.
 * Everything is checked before anything is made. It leaves other shops alone: a channel that already
 * sells something else is refused (change that with channel-company.ts).
 * The company is written in the store's channel_companies, which a later seed follows, so the seed
 * keeps the link and adds no other company's location (one basket, one location: CM-028).
 */
export default async function newShop({ container }: ExecArgs) {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const name = process.env.SHOP_NAME?.trim()
  const code = process.env.COMPANY_CODE?.trim()
  const action = process.env.ACTION?.trim() || "show"
  if (!name || !code || !["show", "make"].includes(action)) throw new Error("Give SHOP_NAME, COMPANY_CODE (the company that sells there) and ACTION=show or make")
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
  if ([...CHANNELS.map((c) => c.name), PLANS_CHANNEL].some((n) => same(n, name))) throw new Error(`${name} is not a new shop. Nothing changed.`)

  const { data: found } = await query.graph({ entity: "stock_location", fields: ["id", "name", "metadata", "sales_channels.id"], pagination: { take: 1000 } })
  const locations = (found as { name: string; metadata?: Record<string, unknown> | null; sales_channels?: ({ id: string } | null)[] | null }[])
    .map((l) => ({ name: l.name, company: l.metadata?.company, channelIds: (l.sales_channels ?? []).flatMap((c) => (c ? [c.id] : [])) }))
  const home = locations.filter((l) => l.company === code)
  if (!home.length) {
    throw new Error(`No company ${code} here. Known: ${[...new Set(locations.map((l) => l.company).filter(Boolean))].join(", ") || "none"}. Add another with add-company first. Nothing changed.`)
  }

  const channels = await container.resolve(Modules.SALES_CHANNEL).listSalesChannels({}, { take: 1000 })
  const named = channels.filter((c) => same(c.name, name))
  if (named.length > 1) throw new Error(`${named.length} sales channels are named ${name}. Rename or delete the wrong ones in Medusa Admin first. Nothing changed.`)
  let channel: { id: string; name: string } | undefined = named[0]
  const [store] = await container.resolve(Modules.STORE).listStores()
  const setting = await channelCompanies(container)
  const here = channel ? [...(setting[channel.id] ?? []), ...locations.filter((l) => l.channelIds.includes(channel!.id)).map((l) => String(l.company ?? l.name))] : []
  const others = [...new Set(here.filter((c) => c !== code))]
  if (others.length || channel?.id === store.default_sales_channel_id) {
    throw new Error(`The sales channel ${name} is in use already${others.length ? ` and sells ${others.join(", ")}` : ""}. Change what a shop sells with channel-company. Nothing changed.`)
  }
  const unlinked = (store.metadata?.[UNLINKED_KEY] as ChannelCompanies | undefined) ?? {}
  const linked = !!channel && sellsOnly(code, channel.id, setting, unlinked, locations)

  // The key is found by its channel: a key for this channel alone counts, whatever its title.
  const title = `${name} API`
  const { data: keyRows } = await query.graph({ entity: "api_key", fields: ["id", "title", "token", "revoked_at", "sales_channels.id"], filters: { type: "publishable" }, pagination: { take: 1000 } })
  const keys = (keyRows as { id: string; title: string; token: string; revoked_at?: unknown; sales_channels?: ({ id: string } | null)[] | null }[])
    .map((k) => ({ ...k, channelIds: (k.sales_channels ?? []).flatMap((c) => (c ? [c.id] : [])) }))
  if (keys.some((k) => same(k.title, title) && k.channelIds.some((id) => id !== channel?.id))) {
    throw new Error(`The publishable key "${title}" belongs to another shop. Choose another SHOP_NAME. Nothing changed.`)
  }
  const live = keys.filter((k) => !k.revoked_at)
  let key: { id: string; token: string } | undefined = live.find((k) => k.channelIds.length === 1 && k.channelIds[0] === channel?.id)
  // Made, but the run stopped before its channel was linked.
  const bare = key ? undefined : live.find((k) => same(k.title, title) && !k.channelIds.length)

  const missing = [
    ...(channel ? [] : [`the sales channel ${name}`]),
    ...(linked ? [] : [`${code} as its only seller, with ${home.map((l) => l.name).join(", ")}`]),
    ...(key ? [] : [`the publishable key "${title}"`]),
  ]
  if (!missing.length) console.log(`${name} is set up already. Nothing changed.`)
  else if (action === "show") {
    console.log(`Would make: ${missing.join("; ")}.\nNothing changed. Run it again with ACTION=make.`)
    return
  } else {
    if (!channel) {
      const { result } = await createSalesChannelsWorkflow(container).run({ input: { salesChannelsData: [{ name, description: `The ${name} storefront` }] } })
      channel = result[0]
    }
    if (!linked) await setChannelCompany(container, { code, channel, action: "only" })
    if (!key) {
      key = bare ?? (await createApiKeysWorkflow(container).run({ input: { api_keys: [{ title, type: "publishable", created_by: "" }] } })).result[0]
      await linkSalesChannelsToApiKeyWorkflow(container).run({ input: { id: key.id, add: [channel.id] } })
    }
    console.log(`Made: ${missing.join("; ")}.`)
  }

  const id = channel!.id
  const paystack = paystackShops().find((s) => s.channelId === id)
  console.log(`SALES_CHANNEL_ID=${id}\nPUBLISHABLE_KEY=${key!.token}`)
  console.log("The publishable key is public: give it to the shop's team. Left to do:")
  console.log(paystack
    ? `- Paystack: this server has it, with the label ${paystack.source} and the return page ${paystack.returnUrl}`
    : `- Paystack: add to the list in PAYSTACK_SHOPS, with the shop's own return page, and restart:\n  ${JSON.stringify({ channel: id, label: shopLabel(name), return_url: "https://<the shop's return page>" })}`)
  console.log("- Customer sign-in, if the shop has it: its public key in SHOP_SIGN_IN_KEYS (docs/handover/SHOP-SIGN-IN.md)")
  console.log(`- Products: the Commerce Bridge must send ${code}'s products to this sales channel. Until then the key lists none`)
}
