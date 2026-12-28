// What a shopper can do with a product in each shop, and what a person does next (CM-059). The Commerce
// Bridge shows it to staff at the end of their steps, and Medusa Admin on the product's page: "the shop
// accepted it" is not yet "a customer can buy it". Facts only Medusa has; nothing is changed by asking.
// Pure, no Medusa imports, so the tests run it directly.

export type VariantFacts = {
  id: string; sku: string | null; title: string | null; price: number | null; allow_backorder: boolean
  /** What can still be sold in this shop; null when the variant's stock is not counted. */
  available: number | null
}
export type ProductFacts = { status: string; variants: VariantFacts[] }

// The Bridge tests by the codes of `state` and `reasons`: one may be added, never renamed (test/shop-results.test.ts).
export type ShopState = "not_in_shop" | "hidden_draft" | "cannot_be_bought" | "sold_out" | "for_sale"
export type Reason = { code: "no_variants" | "no_price" | "no_stock"; message: string; skus: string[] }
/** Who does the next thing, and what. `medusa`: a person in Medusa Admin; `erpnext`: in ERPNext or the PIM. */
export type Next = { where: "medusa" | "erpnext"; message: string } | null
export type ShopResult = {
  state: ShopState; label: string; can_be_bought: boolean; reasons: Reason[]; next: Next
  variants: { id: string; sku: string | null; title: string | null; price: number | null; available: number | null; can_be_bought: boolean }[]
}

const LABELS: Record<ShopState, string> = {
  not_in_shop: "Not in this shop",
  hidden_draft: "Hidden draft: shoppers can't see it yet",
  cannot_be_bought: "Shoppers see it, but can't buy it",
  sold_out: "Shoppers see it as sold out",
  for_sale: "Shoppers can buy it",
}

const named = (list: VariantFacts[]) => list.map((v) => v.sku || v.title || v.id)
const inStock = (v: VariantFacts) => v.available === null || v.allow_backorder || v.available > 0

export function shopResult(product: ProductFacts, inShop: boolean): ShopResult {
  const { variants } = product
  const priced = variants.filter((v) => v.price !== null)
  const buyable = priced.filter(inStock)
  const reasons: Reason[] = []
  const noPrice = variants.filter((v) => v.price === null), noStock = variants.filter((v) => !inStock(v))
  if (!variants.length) reasons.push({ code: "no_variants", message: "It has no version to sell.", skus: [] })
  if (noPrice.length) reasons.push({ code: "no_price", message: "No price in cedis.", skus: named(noPrice) })
  if (noStock.length) reasons.push({ code: "no_stock", message: "No stock for this shop.", skus: named(noStock) })

  const state: ShopState = !inShop ? "not_in_shop"
    : product.status !== "published" ? "hidden_draft"
    : buyable.length ? "for_sale"
    : priced.length ? "sold_out" : "cannot_be_bought"
  const missing = reasons.map((r) => r.message).join(" ")
  const next: Next = state === "not_in_shop" ? { where: "erpnext", message: "Choose this shop for the product in the PIM, then send it again." }
    // A price first: publishing now would show shoppers something they can't buy.
    : state === "hidden_draft" ? (priced.length ? { where: "medusa", message: "Look it through, then press Publish on its page in Medusa Admin." } : { where: "erpnext", message: `${missing} Put that right in ERPNext, then publish it in Medusa Admin.` })
    : state === "for_sale" ? null
    : { where: "erpnext", message: `${missing} Put that right in ERPNext; Medusa follows by itself.` }
  return {
    state, label: LABELS[state], can_be_bought: state === "for_sale", reasons: inShop ? reasons : [], next,
    variants: variants.map(({ id, sku, title, price, available }) => ({ id, sku, title, price, available, can_be_bought: state === "for_sale" && buyable.some((v) => v.id === id) })),
  }
}

export const MOST_PRODUCTS = 50
const PRODUCT_ID = /^prod_[A-Za-z0-9]{1,60}$/

/** The products asked for, by Medusa's id or by the PIM's (`external_id`); a sentence when the question can't be read. */
export function askedFor(query: Record<string, unknown>): { key: "id" | "external_id"; values: string[] } | string {
  const list = (v: unknown) => [...new Set((Array.isArray(v) ? v : [v]).flatMap((x) => (typeof x === "string" ? x.split(",") : [])).map((x) => x.trim()).filter(Boolean))]
  const ids = list(query.product_id), external = list(query.external_id)
  if (!!ids.length === !!external.length) return "Give product_id or external_id, one of the two."
  const values = ids.length ? ids : external
  if (values.length > MOST_PRODUCTS) return `Ask for at most ${MOST_PRODUCTS} products at a time.`
  if (ids.some((id) => !PRODUCT_ID.test(id)) || external.some((id) => id.length > 200)) return "That is not a product's id."
  return { key: ids.length ? "id" : "external_id", values }
}
