import { StepResponse } from "@medusajs/framework/workflows-sdk"
import { createCartWorkflow, refreshCartItemsWorkflow, updateOrderTaxLinesWorkflow, updateTaxLinesWorkflow, upsertTaxLinesWorkflow } from "@medusajs/medusa/core-flows"
import { sellerTaxRates } from "../../lib/company-tax"
import { stampCart } from "../../lib/cart-sellers"
import { companyOnLine, type SellerTaxContext } from "../../lib/sellers"
import { refuseUnsold } from "./sales-channel-guard"

// CM-036: the seller of each basket line, and tax by that seller.
//
// metadata.cetech_seller is written by the server whenever Medusa works out a basket's tax (a line
// added or repriced, a new region or address), and again at the end of every basket refresh, because
// changing only a line's quantity or metadata does not work out tax. So whatever a storefront sends,
// the line ends with the right seller, and Medusa copies it to the order. The tax hooks also give the
// provider the seller's own rate. A basket whose variants have no `cetech_sellers` stays as before.

type Container = { resolve: (key: string) => any }

const answer = (seller_rates: SellerTaxContext["seller_rates"]) =>
  new StepResponse(seller_rates && Object.keys(seller_rates).length ? { seller_rates } : undefined)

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
