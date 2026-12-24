import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { StepResponse } from "@medusajs/framework/workflows-sdk"
import { createCartWorkflow, refreshCartItemsWorkflow, updateOrderTaxLinesWorkflow, updateTaxLinesWorkflow, upsertTaxLinesWorkflow } from "@medusajs/medusa/core-flows"
import { sellerTaxRates } from "../../lib/company-tax"
import { companyOnLine, sellerOf, stampedMetadata, type SellerTaxContext } from "../../lib/sellers"
import { refuseUnsold } from "./sales-channel-guard"

// CM-036: the seller of each basket line, and tax by that seller.
//
// metadata.cetech_seller is written by the server whenever Medusa works out a basket's tax (a line
// added or repriced, a new region or address), and again at the end of every basket refresh, because
// changing only a line's quantity or metadata does not work out tax. So whatever a storefront sends,
// the line ends with the right seller, and Medusa copies it to the order. The tax hooks also give the
// provider the seller's own rate. A basket whose variants have no `cetech_sellers` stays as before.

type Container = { resolve: (key: string) => any }
type CartLine = { id: string; metadata?: Record<string, unknown> | null; variant?: { metadata?: Record<string, unknown> | null } | null }

const answer = (seller_rates: SellerTaxContext["seller_rates"]) =>
  new StepResponse(seller_rates && Object.keys(seller_rates).length ? { seller_rates } : undefined)

/** Puts the right seller on every line of the basket; returns each line's company. */
async function stampCart(cartId: string, container: Container): Promise<Record<string, string>> {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data: [cart] } = await query.graph({
    entity: "cart",
    fields: ["id", "currency_code", "sales_channel_id", "items.id", "items.metadata", "items.variant.metadata"],
    filters: { id: cartId },
  })
  const companies: Record<string, string> = {}
  const updates: { selector: { id: string }; data: { metadata: Record<string, unknown> } }[] = []
  for (const line of ((cart?.items ?? []) as (CartLine | null)[])) {
    if (!line) continue
    const seller = sellerOf(line.variant?.metadata, cart.sales_channel_id, cart.currency_code)
    if (seller) companies[line.id] = seller.company
    const metadata = stampedMetadata(line.metadata, seller)
    if (metadata) updates.push({ selector: { id: line.id }, data: { metadata } })
  }
  if (updates.length) await container.resolve(Modules.CART).updateLineItems(updates)
  return companies
}

const forCart = async (cartId: string, container: Container) => answer(await sellerTaxRates(container as never, await stampCart(cartId, container)))

updateTaxLinesWorkflow.hooks.setTaxLineContext(async ({ cart }, { container }) => forCart((cart as { id: string }).id, container as Container))
upsertTaxLinesWorkflow.hooks.setTaxLineContext(async ({ cart }, { container }) => forCart((cart as { id: string }).id, container as Container))

refreshCartItemsWorkflow.hooks.beforeRefreshingPaymentCollection(async ({ input }, { container }) => {
  await stampCart((input as { cart_id: string }).cart_id, container as Container)
})

// An order whose lines are changed by staff keeps the seller Medusa wrote on each line.
updateOrderTaxLinesWorkflow.hooks.setTaxLineContext(async ({ items }, { container }) => {
  const companies: Record<string, string> = {}
  for (const line of ((items ?? []) as { id: string; metadata?: unknown }[])) {
    const company = companyOnLine(line?.metadata)
    if (company) companies[line.id] = company
  }
  return answer(await sellerTaxRates(container as never, companies))
})

// A basket made with its lines at once (as Matlao does) is checked too, for the seller only.
createCartWorkflow.hooks.validate(async ({ cart }, { container }) => {
  const made = cart as { sales_channel_id?: string | null; currency_code?: string | null; items?: { variant_id?: string | null }[] }
  await refuseUnsold(container as Container, made.sales_channel_id, made.currency_code, (made.items ?? []).map((i) => i.variant_id ?? ""))
})
