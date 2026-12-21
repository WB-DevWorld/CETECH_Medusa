// Pure helper for the sales channel guard (CM-026); no Medusa imports, so tests run it directly.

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
