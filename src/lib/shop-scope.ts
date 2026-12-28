// Which shop a basket, order or payment belongs to, and whether the calling shop's key may use it.
// A key reaches what is in its own sales channels; the server's wiring is in ../api/middlewares.ts.

export type Reached = { entity: "cart" | "order" | "payment_collection"; id: string }

type Asked = { params?: Record<string, unknown>; query?: Record<string, unknown>; body?: unknown }

const text = (value: unknown): value is string => typeof value === "string" && value !== ""

/** The basket and order a request names beside its path. Anything but text is left to Medusa, which refuses it. */
export function namedIn({ query, body }: Asked): Reached[] {
  const sent = (body && typeof body === "object" ? body : {}) as Record<string, unknown>
  const found: Reached[] = []
  for (const from of [query ?? {}, sent]) {
    if (text(from.cart_id)) found.push({ entity: "cart", id: from.cart_id })
    if (text(from.order_id)) found.push({ entity: "order", id: from.order_id })
  }
  return found
}

/** Saved addresses a basket request names by id. The caller lets through the basket's own. */
export function addressesNamed(body: unknown): string[] {
  const sent = (body && typeof body === "object" ? body : {}) as Record<string, unknown>
  return [sent.shipping_address, sent.billing_address]
    .map((address) => (address && typeof address === "object" ? (address as { id?: unknown }).id : address))
    .filter(text)
}

type Owned = { sales_channel_id?: string | null } | null | undefined

/** The sales channel of a basket, an order, or a payment (its basket's, or else its order's). */
export function channelOf(record: (Owned & { cart?: Owned; order?: Owned }) | null | undefined): string | null {
  return record?.sales_channel_id ?? record?.cart?.sales_channel_id ?? record?.order?.sales_channel_id ?? null
}

/** True only for a known channel that the key has: no record, no channel and a key without channels are refused. */
export function mayReach(channel: string | null, keyChannels: string[] | undefined): boolean {
  return channel !== null && (keyChannels ?? []).includes(channel)
}

/** The fields asked of a customer, without their orders. */
export const withoutOrders = (fields: string[]) => fields.filter((field) => !/^\*?orders(\.|$)/.test(field))
