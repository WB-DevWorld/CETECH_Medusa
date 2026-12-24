import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { sellerOf, stampedMetadata, type Seller } from "./sellers"

// The seller of each line of a basket (CM-036): read from the variants, the shop and the currency.

type Container = { resolve: (key: string) => any }
type CartLine = { id: string; variant_id?: string | null; metadata?: Record<string, unknown> | null; variant?: { metadata?: Record<string, unknown> | null } | null }
type LineSeller = { id: string; variant_id: string | null; seller: Seller | null | undefined; metadata: Record<string, unknown> | null }

/** Each line's seller, and the metadata it must get (null when what it holds is right). */
export async function lineSellers(cartId: string, container: Container): Promise<{ sales_channel_id: string | null; currency_code: string | null; lines: LineSeller[] }> {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data: [cart] } = await query.graph({
    entity: "cart",
    fields: ["id", "currency_code", "sales_channel_id", "items.id", "items.variant_id", "items.metadata", "items.variant.metadata"],
    filters: { id: cartId },
  })
  const lines = ((cart?.items ?? []) as (CartLine | null)[]).filter((l): l is CartLine => !!l).map((line) => {
    const seller = sellerOf(line.variant?.metadata, cart.sales_channel_id, cart.currency_code)
    return { id: line.id, variant_id: line.variant_id ?? null, seller, metadata: stampedMetadata(line.metadata, seller) }
  })
  return { sales_channel_id: cart?.sales_channel_id ?? null, currency_code: cart?.currency_code ?? null, lines }
}

/** Puts the right seller on every line of the basket; returns each line's company. */
export async function stampCart(cartId: string, container: Container): Promise<Record<string, string>> {
  const { lines } = await lineSellers(cartId, container)
  const updates = lines.filter((l) => l.metadata).map((l) => ({ selector: { id: l.id }, data: { metadata: l.metadata } }))
  if (updates.length) await container.resolve(Modules.CART).updateLineItems(updates)
  return Object.fromEntries(lines.filter((l) => l.seller).map((l) => [l.id, (l.seller as Seller).company]))
}
