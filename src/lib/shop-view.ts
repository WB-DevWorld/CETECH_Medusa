// What a shop reads about a product that stands in several shops (CM-057). One Medusa product holds every
// shop's own words, pictures and sellers in its metadata, by sales channel id. A shop's key gets its own
// part only, so words meant for one shop, country or language can't show in another.
// Pure, no Medusa imports, so the tests run it directly.

const SELLERS_KEY = "cetech_sellers"

/** `{sales channel id: what that shop has}`, written by the Commerce Bridge. A delivery wish may also be one word for every shop. */
export const BY_SHOP = ["cetech_words_by_channel", "cetech_media_by_channel", "cetech_delivery_wish", SELLERS_KEY] as const

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v)

/** The metadata with only these channels' parts; the same object when there is nothing to take out. */
export function ownPart(metadata: unknown, channelIds: readonly string[]): unknown {
  if (!isObject(metadata)) return metadata
  let own = metadata
  for (const key of BY_SHOP) {
    const all = metadata[key]
    if (!isObject(all) || Object.keys(all).every((id) => channelIds.includes(id))) continue
    const mine: Record<string, unknown> = Object.fromEntries(Object.entries(all).filter(([id]) => channelIds.includes(id)))
    // No sellers at all means "everyone's rules of before"; sellers in other shops only means "nobody sells it
    // here". An empty entry for the asking shop keeps the second meaning (./sellers.ts, sellerOf).
    if (key === SELLERS_KEY && !Object.keys(mine).length) for (const id of channelIds) mine[id] = {}
    own = { ...own, [key]: mine }
  }
  return own
}

type Item = Record<string, unknown>

const shown = (item: unknown, channelIds: readonly string[]): unknown => {
  if (!isObject(item)) return item
  const own: Item = { ...item }
  if ("metadata" in item) own.metadata = ownPart(item.metadata, channelIds)
  if (Array.isArray(item.variants)) own.variants = item.variants.map((v) => shown(v, channelIds))
  if (isObject(item.product)) own.product = shown(item.product, channelIds)
  return own
}

/** An answer of Medusa's product addresses, as the asking shop may see it. */
export function forShop(body: unknown, channelIds: readonly string[]): unknown {
  if (!isObject(body)) return body
  const own: Item = { ...body }
  for (const key of ["product", "variant"]) if (key in own) own[key] = shown(own[key], channelIds)
  for (const key of ["products", "variants"]) if (Array.isArray(own[key])) own[key] = (own[key] as unknown[]).map((item) => shown(item, channelIds))
  return own
}
