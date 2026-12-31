// Pure helper for the shared stock check (issue 63); no Medusa imports, so tests run it directly.
//
// A pack ("Box of 50") and its single piece are two variants that draw on one inventory item. Medusa
// checks each basket line alone, so together they could sell more than there is.

/** A variant as Query returns it, with the inventory items it takes stock from. */
export type StockVariant = {
  id: string
  title?: string | null
  manage_inventory?: boolean | null
  allow_backorder?: boolean | null
  product?: { title?: string | null } | null
  inventory_items?: ({ inventory_item_id: string; required_quantity?: number | null } | null)[] | null
}
export type BasketLine = { variant_id?: string | null; quantity: number }
/** What a whole basket takes from one inventory item, and the variants that take it. */
export type StockNeed = { inventory_item_id: string; quantity: number; variant_ids: string[] }

/** What the whole basket needs of each inventory item. Variants that Medusa never holds back are left out. */
export function stockNeeds(lines: BasketLine[], variants: StockVariant[]): StockNeed[] {
  const byId = new Map(variants.map((v) => [v.id, v]))
  const needs = new Map<string, StockNeed>()
  for (const line of lines) {
    const variant = line.variant_id ? byId.get(line.variant_id) : undefined
    if (!variant?.manage_inventory || variant.allow_backorder) continue
    for (const link of variant.inventory_items ?? []) {
      if (!link) continue
      const need = needs.get(link.inventory_item_id) ?? { inventory_item_id: link.inventory_item_id, quantity: 0, variant_ids: [] }
      need.quantity += Number(line.quantity) * Number(link.required_quantity ?? 1)
      if (!need.variant_ids.includes(variant.id)) need.variant_ids.push(variant.id)
      needs.set(link.inventory_item_id, need)
    }
  }
  return [...needs.values()]
}

/**
 * Medusa's own words when something sells out, said for the shopper (CM-073): the first is about "some
 * variant", the second names ids. Null for every other message.
 * Keep the words "not enough stock": Matlao's shop knows sold-out goods by them, not by the code. An order may be made after the money is in.
 */
export function stockWords(message: unknown, placing: boolean): string | null {
  if (typeof message !== "string" || !/^(Some variant does not have the required inventory|Not enough stock available for item )/.test(message)) return null
  return placing
    ? "There is not enough stock left for an item in this order, so the order could not be made. If you have already paid, don't pay again: contact us and we will put it right."
    : "There is not enough stock for this. Choose a lower number, or take the item out of your basket."
}

/** The message a storefront can show as it is: product names, never ids. It begins with "Not enough stock", which Matlao's shop looks for. */
export function notEnoughMessage(short: StockNeed[], variants: StockVariant[]): string {
  const names = short.flatMap((need) => need.variant_ids).map((id) => {
    const v = variants.find((x) => x.id === id)
    const product = v?.product?.title?.trim()
    const variant = v?.title?.trim()
    if (!product) return "an item in your basket"
    return variant && variant !== "Default" && variant !== "One" && variant !== product ? `"${product}" (${variant})` : `"${product}"`
  })
  const unique = [...new Set(names)]
  const list = unique.length > 1 ? `${unique.slice(0, -1).join(", ")} and ${unique[unique.length - 1]}` : unique[0]
  return `Not enough stock for your basket: ${list}. Lower the quantity to continue.`
}
