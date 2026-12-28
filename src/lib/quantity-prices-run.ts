import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { amountsToAsk, lookedUp, otherPrice, stepsOf, type PricedLine, type Step } from "./quantity-prices"

// The part of a shopper's own prices that needs Medusa (CM-052, issue 64). Every amount comes from
// Medusa's pricing module, asked the way a basket line asks it: so sale lists, lists for one shop or one
// customer group, and "the lower price wins" are Medusa's own answer, never worked out here again.

type Container = { resolve: (key: string) => any }
export type Buyer = {
  currency_code: string
  region_id: string | null
  sales_channel_id: string | null
  customer?: { id: string; groups?: ({ id: string } | null)[] | null } | null
}
type Price = { amount: number; tax_inclusive: boolean }

/** What one piece costs this buyer in a line of `quantity`, for each price set that has a price. */
async function pricesAt(container: Container, buyer: Buyer, quantity: number, priceSetIds: string[]): Promise<Map<string, Price>> {
  const { customer, ...where } = buyer
  // Only what a price list's rule can name. With so few parts Medusa also reads the rules anew each time (../workflows/hooks/shop-prices.ts).
  const context = {
    ...where, quantity,
    ...(customer ? { customer_id: customer.id, customer: { id: customer.id, groups: (customer.groups ?? []).filter((g) => !!g).map((g) => ({ id: g!.id })) } } : {}),
  }
  const found = await container.resolve(Modules.PRICING).calculatePrices({ id: priceSetIds }, { context })
  return new Map((found as { id: string; calculated_amount: number | null; is_calculated_price_tax_inclusive: boolean }[])
    .filter((p) => p.calculated_amount !== null)
    .map((p) => [p.id, { amount: p.calculated_amount as number, tax_inclusive: !!p.is_calculated_price_tax_inclusive }]))
}

/** Asks for each amount once, with all its price sets together. */
async function pricesFor(container: Container, buyer: Buyer, wanted: { quantity: number; priceSetId: string }[]) {
  const sets = new Map<number, Set<string>>()
  for (const { quantity, priceSetId } of wanted) sets.set(quantity, (sets.get(quantity) ?? new Set()).add(priceSetId))
  const answers = new Map<number, Map<string, Price>>()
  for (const [quantity, ids] of sets) answers.set(quantity, await pricesAt(container, buyer, quantity, [...ids]))
  return (quantity: number, priceSetId: string) => answers.get(quantity)?.get(priceSetId) ?? null
}

type Variant = { id: string; price_set?: { id: string } | null }
type Product = { id: string; status: string; sales_channels?: ({ id: string } | null)[] | null; variants?: (Variant | null)[] | null }

/** The quantity steps of these products for this buyer. A product that the shop doesn't sell is left out, like one that doesn't exist. */
export async function ownSteps(container: Container, buyer: Buyer, productIds: string[]): Promise<{ id: string; variants: { id: string; prices: Step[] }[] }[]> {
  const { data } = await container.resolve(ContainerRegistrationKeys.QUERY).graph({
    entity: "product", fields: ["id", "status", "sales_channels.id", "variants.id", "variants.price_set.id"], filters: { id: productIds },
  })
  const sold = new Map((data as Product[])
    .filter((p) => p.status === "published" && p.sales_channels?.some((c) => c?.id === buyer.sales_channel_id))
    .map((p) => [p.id, (p.variants ?? []).filter((v): v is Variant => !!v)]))
  const setIds = [...sold.values()].flat().flatMap((v) => v.price_set?.id ?? [])
  const prices: { price_set_id?: string; min_quantity?: unknown; max_quantity?: unknown }[] = setIds.length
    ? await container.resolve(Modules.PRICING).listPrices({ price_set_id: setIds, currency_code: buyer.currency_code }, { take: null })
    : []
  const amounts = new Map(setIds.map((id) => [id, amountsToAsk(prices.filter((p) => p.price_set_id === id))]))
  const priceOf = await pricesFor(container, buyer, [...amounts].flatMap(([priceSetId, all]) => all.map((quantity) => ({ quantity, priceSetId }))))
  const steps = (setId: string | undefined) =>
    setId ? stepsOf(amounts.get(setId)!.map((quantity) => ({ quantity, amount: priceOf(quantity, setId)?.amount ?? null }))) : []
  return productIds.filter((id) => sold.has(id)).map((id) => ({ id, variants: sold.get(id)!.map((v) => ({ id: v.id, prices: steps(v.price_set?.id) })) }))
}

/** Compares a basket's lines with today's prices. Reads only. `gone` is the first line whose product has no price any more. */
export async function comparePrices(container: Container, buyer: Buyer, items: (PricedLine | null)[]): Promise<{ changed: boolean; gone: PricedLine | null }> {
  const lines = lookedUp(items)
  if (!lines.length) return { changed: false, gone: null }
  const { data } = await container.resolve(ContainerRegistrationKeys.QUERY).graph({
    entity: "product_variant", fields: ["id", "price_set.id"], filters: { id: [...new Set(lines.map((l) => l.variant_id))] },
  })
  const setOf = new Map((data as Variant[]).map((v) => [v.id, v.price_set?.id]))
  const wanted = lines.flatMap((l) => (setOf.get(l.variant_id) ? { quantity: Number(l.quantity), priceSetId: setOf.get(l.variant_id)! } : []))
  const priceOf = await pricesFor(container, buyer, wanted)
  const now = lines.map((line) => ({ line, price: priceOf(Number(line.quantity), setOf.get(line.variant_id) ?? "") }))
  return { changed: now.some(({ line, price }) => !!price && otherPrice(line, price)), gone: now.find(({ price }) => !price)?.line ?? null }
}
