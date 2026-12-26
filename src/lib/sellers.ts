// Which company sells a variant in a shop and a currency (CM-037, docs/handover/SELLERS-AND-CURRENCIES.md).
// The Bridge sends it in variant.metadata.cetech_sellers: {channel id: {currency: {company, company_name, sku?}}}.
// No field: nothing changes, the seller is the product's metadata.company as before.
// Pure, no Medusa imports, so the tests run it directly.

export const SELLERS_KEY = "cetech_sellers"
export const SELLER_KEY = "cetech_seller"

/** `sku`: that company's own code for the item (CM-057). Left out while the companies share one code. */
export type Seller = { company: string; company_name: string; sku?: string }

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v)
const has = (o: object, key: string) => Object.prototype.hasOwnProperty.call(o, key)
const COMPANY = /^[a-z0-9][a-z0-9_-]{0,39}$/
const SKU = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,63}$/

/**
 * undefined: the variant has no `cetech_sellers`, or an empty one (the Bridge's "switched off"), so today's rules apply.
 * null: it has the field, but nobody (or nobody we can read) sells it in this shop and currency.
 */
export function sellerOf(variantMetadata: unknown, channelId: string | null | undefined, currency: string | null | undefined): Seller | null | undefined {
  if (!isObject(variantMetadata) || variantMetadata[SELLERS_KEY] === undefined || variantMetadata[SELLERS_KEY] === null) return undefined
  const all = variantMetadata[SELLERS_KEY]
  if (isObject(all) && !Object.keys(all).length) return undefined
  if (!isObject(all) || !channelId || !currency) return null
  const shop = has(all, channelId) ? all[channelId] : null
  const code = currency.toLowerCase()
  const entry = isObject(shop) && has(shop, code) ? shop[code] : null
  if (!isObject(entry) || typeof entry.company !== "string") return null
  const company = entry.company.trim().toLowerCase()
  if (!COMPANY.test(company)) return null
  const name = typeof entry.company_name === "string" ? entry.company_name.trim() : ""
  // A code we can't read is left out: the item still sells, and its variant's own SKU still names it.
  const sku = typeof entry.sku === "string" ? entry.sku.trim() : ""
  return { company, company_name: name || company, ...(SKU.test(sku) ? { sku } : {}) }
}

/**
 * What a basket line's metadata must become, or null when it is right already. The server's answer
 * always wins: a `cetech_seller` a storefront sent is replaced, or removed when there is no seller.
 */
export function stampedMetadata(current: Record<string, unknown> | null | undefined, seller: Seller | null | undefined): Record<string, unknown> | null {
  const held = current?.[SELLER_KEY]
  if (!seller) {
    if (held === undefined || held === null) return null
    // Medusa merges metadata: only an empty string takes a key away.
    return { ...(current ?? {}), [SELLER_KEY]: "" }
  }
  if (isObject(held) && held.company === seller.company && held.company_name === seller.company_name && held.sku === seller.sku && Object.keys(held).length === Object.keys(seller).length) return null
  return { ...(current ?? {}), [SELLER_KEY]: seller }
}

/** The company on an order line, as Medusa wrote it; null when the line has none. */
export function companyOnLine(metadata: unknown): string | null {
  const held = isObject(metadata) ? metadata[SELLER_KEY] : null
  return isObject(held) && typeof held.company === "string" && COMPANY.test(held.company) ? held.company : null
}

export type SellerTaxRate = { id?: string; code?: string | null; name: string; rate: number; metadata?: Record<string, unknown> | null }
/** What the tax hook gives the Ghana tax provider: the rate of each line that has its own seller. */
export type SellerTaxContext = { seller_rates?: Record<string, SellerTaxRate> }

/** The rates to use for one line: its seller's, or else what Medusa picked for the product. */
export function ratesForLine<R>(lineId: string, picked: R[], additional: unknown): (R | SellerTaxRate)[] {
  const rates = isObject(additional) ? (additional as SellerTaxContext).seller_rates : undefined
  return rates && has(rates, lineId) ? [rates[lineId]] : picked
}
