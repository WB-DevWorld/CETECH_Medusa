import { addToCartWorkflow, createCartWorkflow, updateLineItemInCartWorkflow } from "@medusajs/medusa/core-flows"
import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils"
import { outsideChannelMessage, variantsOutsideChannel, type NamedVariant } from "../../lib/channel-guard"
import { sellerOf } from "../../lib/sellers"

// CM-026: a cart takes only products that are in its own sales channel. Medusa 2.24 checks that a
// variant has stock at a location of the cart's channel, but not that its product is in the
// channel, so a product taken out of "Matlao shop" (by the Bridge, from the PIM's "allowed on
// Matlao") could still be bought by its variant id, e.g. from a bag saved earlier. Checked when a
// basket is made with its lines (Matlao's checkout does this) and when a line is added or raised;
// lowering or removing a line always works. Not at completion: by then the customer may already
// have paid on Paystack's page.

type Container = { resolve: (key: string) => any }

async function refuseOutsideChannel(container: Container, channelId: string | null | undefined, variantIds: string[]) {
  const ids = [...new Set(variantIds.filter(Boolean))]
  if (!channelId || !ids.length) return
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data } = await query.graph({ entity: "product_variant", fields: ["id", "title", "product.title", "product.sales_channels.id"], filters: { id: ids } })
  const outside = variantsOutsideChannel(data as NamedVariant[], channelId)
  if (outside.length) {
    throw new MedusaError(MedusaError.Types.NOT_ALLOWED, outsideChannelMessage(data as NamedVariant[], outside))
  }
}

/**
 * CM-037: a variant with `cetech_sellers` but no seller for this shop and currency is refused, even
 * if it still has a price. A variant without the field is not looked at.
 */
export async function refuseUnsold(container: Container, channelId: string | null | undefined, currency: string | null | undefined, variantIds: string[]) {
  const ids = [...new Set(variantIds.filter(Boolean))]
  if (!ids.length) return
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data } = await query.graph({ entity: "product_variant", fields: ["id", "title", "metadata", "product.title"], filters: { id: ids } })
  const unsold = (data as (NamedVariant & { metadata?: unknown })[]).filter((v) => sellerOf(v.metadata, channelId, currency) === null).map((v) => v.id)
  if (unsold.length) throw new MedusaError(MedusaError.Types.NOT_ALLOWED, outsideChannelMessage(data as NamedVariant[], unsold))
}

type GuardedCart = { sales_channel_id?: string | null; currency_code?: string | null }

createCartWorkflow.hooks.validate(async ({ cart }, { container }) => {
  const { sales_channel_id, currency_code, items } = cart as GuardedCart & { items?: { variant_id?: string | null }[] }
  const ids = (items ?? []).map((i) => i.variant_id ?? "")
  await refuseOutsideChannel(container as Container, sales_channel_id, ids)
  await refuseUnsold(container as Container, sales_channel_id, currency_code, ids)
})

addToCartWorkflow.hooks.validate(async ({ input, cart }, { container }) => {
  const ids = ((input as { items?: { variant_id?: string | null }[] }).items ?? []).map((i) => i.variant_id ?? "")
  const { sales_channel_id, currency_code } = cart as GuardedCart
  await refuseOutsideChannel(container as Container, sales_channel_id, ids)
  await refuseUnsold(container as Container, sales_channel_id, currency_code, ids)
})

updateLineItemInCartWorkflow.hooks.validate(async ({ input, cart }, { container }) => {
  const change = input as { item_id?: string; update?: { quantity?: number } }
  const items = ((cart as { items?: { id: string; variant_id?: string | null; quantity?: number }[] }).items ?? [])
  const item = items.find((i) => i.id === change.item_id)
  const quantity = Number(change.update?.quantity ?? 0)
  if (!item?.variant_id || quantity <= Number(item.quantity ?? 0)) return
  const { sales_channel_id, currency_code } = cart as GuardedCart
  await refuseOutsideChannel(container as Container, sales_channel_id, [item.variant_id])
  await refuseUnsold(container as Container, sales_channel_id, currency_code, [item.variant_id])
})
