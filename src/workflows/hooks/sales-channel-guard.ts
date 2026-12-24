import { addToCartWorkflow, createCartWorkflow, updateLineItemInCartWorkflow } from "@medusajs/medusa/core-flows"
import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils"
import type { BasketLine } from "../../lib/basket-stock"
import { refuseMoreThanStock } from "../../lib/basket-stock-check"
import { outsideChannelMessage, variantsOutsideChannel, type NamedVariant } from "../../lib/channel-guard"

// CM-026: a cart takes only products that are in its own sales channel. Medusa 2.24 checks that a
// variant has stock at a location of the cart's channel, but not that its product is in the
// channel, so a product taken out of "Matlao shop" (by the Bridge, from the PIM's "allowed on
// Matlao") could still be bought by its variant id, e.g. from a bag saved earlier. Checked when a
// basket is made with its lines (Matlao's checkout does this) and when a line is added or raised;
// lowering or removing a line always works. Not at completion: by then the customer may already
// have paid on Paystack's page.
//
// The same three places refuse a basket whose lines share stock (a pack and its single piece) and
// together need more than there is (issue 63). `startsWithinStock` in src/api/middlewares.ts looks
// once more when a payment starts.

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

createCartWorkflow.hooks.validate(async ({ cart }, { container }) => {
  const { sales_channel_id, items } = cart as { sales_channel_id?: string | null; items?: { variant_id?: string | null }[] }
  await refuseOutsideChannel(container as Container, sales_channel_id, (items ?? []).map((i) => i.variant_id ?? ""))
  await refuseMoreThanStock(container as Container, sales_channel_id, (items ?? []) as BasketLine[], { sharedOnly: true })
})

addToCartWorkflow.hooks.validate(async ({ input, cart }, { container }) => {
  const added = (input as { items?: BasketLine[] }).items ?? []
  const { id, sales_channel_id } = cart as { id: string; sales_channel_id?: string | null }
  await refuseOutsideChannel(container as Container, sales_channel_id, added.map((i) => i.variant_id ?? ""))
  // Medusa hands this step the basket without its lines.
  const { data: [basket] } = await (container as Container).resolve(ContainerRegistrationKeys.QUERY).graph({ entity: "cart", fields: ["id", "items.variant_id", "items.quantity"], filters: { id } })
  await refuseMoreThanStock(container as Container, sales_channel_id, [...((basket?.items ?? []) as BasketLine[]), ...added], { sharedOnly: true })
})

updateLineItemInCartWorkflow.hooks.validate(async ({ input, cart }, { container }) => {
  const change = input as { item_id?: string; update?: { quantity?: number } }
  const items = ((cart as { items?: { id: string; variant_id?: string | null; quantity?: number }[] }).items ?? [])
  const item = items.find((i) => i.id === change.item_id)
  const quantity = Number(change.update?.quantity ?? 0)
  if (!item?.variant_id || quantity <= Number(item.quantity ?? 0)) return
  const channelId = (cart as { sales_channel_id?: string | null }).sales_channel_id
  await refuseOutsideChannel(container as Container, channelId, [item.variant_id])
  const lines = items.map((i) => ({ variant_id: i.variant_id, quantity: i.id === item.id ? quantity : Number(i.quantity ?? 0) }))
  await refuseMoreThanStock(container as Container, channelId, lines, { sharedOnly: true })
})
