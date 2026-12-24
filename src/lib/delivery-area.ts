// Delivery choices that go to one region only (CM-042). Pure, so the tests run it directly.

/** The type codes of these choices end like this, after the company's short word (src/scripts/ghana.ts). */
const GREATER_ACCRA_ONLY = /-delivery-(same|next)-day$/
/** Greater Accra as people and address forms write it: ISO 3166-2 code, or the name with or without "Region". */
const GREATER_ACCRA = new Set(["greater accra", "accra", "gh aa"])

/** Starts the message, so a storefront can know it. */
export const OUTSIDE_AREA = "Same-day and next-day delivery are only for Greater Accra"

const plain = (region: string) => region.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\bregion\b/g, "").replace(/ +/g, " ").trim()

/**
 * Why this choice can't go to an address with this region, in words a storefront can show as they are,
 * or null. An address without a region passes: Matlao sends none, and checks the area itself.
 */
export function outsideAreaMessage(typeCode: string | null | undefined, region: string | null | undefined): string | null {
  if (!typeCode || !GREATER_ACCRA_ONLY.test(typeCode)) return null
  const given = plain(region ?? "")
  if (!given || GREATER_ACCRA.has(given)) return null
  return `${OUTSIDE_AREA}. Choose another delivery or pickup for this address.`
}
