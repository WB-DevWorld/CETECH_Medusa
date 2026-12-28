// Pure helper for the sales channel guard (CM-026); no Medusa imports, so tests run it directly.

/** The fixed code beside the refusal's words, so that a shop needn't read English. */
export const NOT_IN_SHOP = "not_in_this_shop"

/** A variant as Query returns it with `product.sales_channels.id`. */
export type VariantChannels = { id: string; product?: { sales_channels?: ({ id: string } | null)[] | null } | null }

/**
 * Ids of the variants whose product is not in the channel (pure; tested). A variant Query did
 * not return is left out: Medusa's own checks refuse an unknown variant.
 */
export function variantsOutsideChannel(variants: VariantChannels[], channelId: string): string[] {
  return variants
    .filter((v) => !(v.product?.sales_channels ?? []).some((c) => c?.id === channelId))
    .map((v) => v.id)
}

/** A variant with the names a shopper recognises (product title, variant title). */
export type NamedVariant = VariantChannels & { title?: string | null; product?: (VariantChannels["product"] & { title?: string | null; status?: string | null }) | null }

/**
 * The message a storefront can show as it is (MX-006): product names, never ids. Starts with
 * "Not sold in this shop" so a storefront that matched the earlier text keeps working.
 */
export function outsideChannelMessage(variants: NamedVariant[], outsideIds: string[]): string {
  const names = outsideIds.map((id) => {
    const v = variants.find((x) => x.id === id)
    const product = v?.product?.title?.trim()
    const variant = v?.title?.trim()
    if (!product) return "an item in your basket"
    return variant && variant !== "Default" && variant !== "One" && variant !== product ? `"${product}" (${variant})` : `"${product}"`
  })
  const unique = [...new Set(names)]
  const list = unique.length > 1 ? `${unique.slice(0, -1).join(", ")} and ${unique[unique.length - 1]}` : unique[0]
  const them = outsideIds.length > 1 ? "them" : "it"
  return `Not sold in this shop: ${list}. Remove ${them} from your basket to continue.`
}

/** An order as Query returns it for the MX-002 check. */
export type OrderForChannelCheck = {
  sales_channel_id?: string | null
  items?: ({ id: string; title?: string | null; product_title?: string | null; variant_id?: string | null; variant?: { product?: { sales_channels?: ({ id: string } | null)[] | null } | null } | null } | null)[] | null
}

/**
 * The order's lines whose product is not (any more) in the order's channel (pure; tested).
 * A line without a variant (deleted since) counts as outside: nobody can supply it as listed.
 */
export function linesOutsideChannel(order: OrderForChannelCheck): { item_id: string; title: string }[] {
  const channel = order.sales_channel_id
  if (!channel) return []
  return (order.items ?? [])
    .filter((i): i is NonNullable<typeof i> => !!i)
    .filter((i) => !(i.variant?.product?.sales_channels ?? []).some((c) => c?.id === channel))
    .map((i) => ({ item_id: i.id, title: String(i.product_title || i.title || i.id) }))
}
