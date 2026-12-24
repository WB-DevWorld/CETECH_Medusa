// Checks what docs/handover/STOREFRONT-GUIDE.md promises to any shop, with that shop's own key. Safe on
// production: it makes one basket that nobody pays, places no order and changes nothing else. Usage:
//   MEDUSA_URL=https://... MEDUSA_PUBLISHABLE_KEY=<the shop's key> [SELLER=cb] node scripts/check-storefront.mjs
// SELLER is the short word of the company that sells in that shop. It needs one product in stock.
import { pathToFileURL } from "node:url"
import { plain } from "./check-live.mjs"

export const PRODUCT_FIELDS = "id,title,handle,description,thumbnail,*images,+metadata,*options,*options.values,*categories,*variants,*variants.options,*variants.calculated_price,*variants.prices,+variants.inventory_quantity"
const cents = (n) => Math.round(Number(n) * 100)

/** What a shop could not show or sell in one product; an empty list means nothing. */
export function productProblems(p, seller) {
  const problems = []
  const say = (what) => problems.push(`"${p.title ?? p.id}" ${what}`)
  for (const field of ["id", "title", "handle"]) if (!p[field]) say(`has no ${field}`)
  if (p.metadata?.company !== seller) say(`is sold by "${p.metadata?.company ?? "nobody"}", not "${seller}"`)
  for (const { url } of p.images ?? []) if (!/^https:/.test(url ?? "")) say("has a picture whose address is not https")
  if (!p.variants?.length) say("has nothing to choose")
  for (const v of p.variants ?? []) {
    if (!(v.calculated_price?.calculated_amount > 0)) say(`has no price for "${v.title}"`)
    if (v.manage_inventory && typeof v.inventory_quantity !== "number") say(`does not say how many of "${v.title}" are left`)
  }
  return problems
}

/** What is wrong with a tax split: it must add up to the pesewa, and to the basket's own total. */
export function taxProblems(split, total) {
  const problems = []
  const taxes = split.taxes.reduce((sum, t) => sum + cents(t.amount), 0)
  if (taxes !== cents(split.tax_total)) problems.push(`the tax lines make ${taxes / 100}, not ${split.tax_total}`)
  if (cents(split.net) + taxes !== cents(split.total)) problems.push(`net and taxes do not make ${split.total}`)
  if (cents(split.total) !== cents(total)) problems.push(`the split is for ${split.total}, the basket is ${total}`)
  for (const t of split.taxes) if (!t.code || !t.name) problems.push("a tax line has no code or name")
  return problems
}

export async function checkStorefront({ base, pk, seller = "cb", fetchFn = fetch, log = console.log }) {
  const ask = async (path, { body, method = body ? "POST" : "GET", key = pk } = {}) => {
    const res = await fetchFn(base + path, {
      method, headers: { "content-type": "application/json", ...(key ? { "x-publishable-api-key": key } : {}) },
      body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20_000),
    })
    const text = await res.text()
    let answer = {}
    try { answer = JSON.parse(text) } catch { /* reported by its status */ }
    return { status: res.status, answer, text }
  }
  const call = async (path, options) => {
    const { status, answer, text } = await ask(path, options)
    if (status >= 400) throw new Error(`${options?.method ?? (options?.body ? "POST" : "GET")} ${path.split("?")[0]} answered ${status}: ${text}`)
    return answer
  }
  const check = (ok, message) => { if (!ok) throw new Error(message); log(`ok  ${message}`) }
  const refused = async (path, options, status, type, what) => {
    const got = await ask(path, options)
    check(got.status === status && got.answer.type === type && got.answer.message, `${what}: ${got.status}, ${got.answer.type}`)
  }

  // The key
  await refused("/store/regions", { key: "" }, 400, "not_allowed", "a call without a key is refused")
  await refused("/store/regions", { key: "pk_not_a_real_key" }, 400, "not_allowed", "a call with a wrong key is refused")

  // The market
  const { regions } = await call("/store/regions?fields=id,currency_code,*countries")
  const region = regions.find((r) => r.countries?.some((c) => c.iso_2 === "gh"))
  check(region?.currency_code === "ghs", "Ghana has a region, in cedis")
  const { payment_providers } = await call(`/store/payment-providers?region_id=${region.id}`)
  check(payment_providers.length > 0, `payment methods: ${payment_providers.map((p) => p.id).join(", ")}`)

  // The catalogue
  const list = (more) => call(`/store/products?${new URLSearchParams({ region_id: region.id, fields: PRODUCT_FIELDS, order: "id", ...more })}`)
  const { products, count } = await list({ limit: "100" })
  check(products.length > 0, `${count} products in this shop`)
  const problems = products.flatMap((p) => productProblems(p, seller))
  check(!problems.length, problems.length ? `${problems.length} problems: ${problems.slice(0, 5).join("; ")}` : `the first ${products.length} can be shown and sold, all by ${seller}`)
  if (count > 1) {
    const [one, two] = [await list({ limit: "1" }), await list({ limit: "1", offset: "1" })]
    check(one.products[0].id !== two.products[0].id && one.count === count, "pages follow each other, each with the full count")
  }
  check((await list({ handle: products[0].handle })).products[0]?.id === products[0].id, "a product is found by its handle")
  check((await list({ handle: "no-such-product-here" })).products.length === 0, "an unknown handle gives an empty list")
  await refused("/store/products/prod_does_not_exist", {}, 404, "not_found", "an unknown product is refused")
  check(Array.isArray((await call("/store/product-categories?limit=1")).product_categories), "categories answer")

  // The basket
  const buyable = products.flatMap((p) => p.variants).find((v) => !v.manage_inventory || v.inventory_quantity > 0)
  if (!buyable) { log("warning  nothing is in stock, so the basket was not checked"); return { basket: false } }
  let { cart } = await call("/store/carts", { body: { region_id: region.id, email: "storefront-check@example.com", metadata: { storefront: "check" }, shipping_address: { first_name: "Storefront", last_name: "Check", address_1: "1 Test Road", city: "Accra", country_code: "gh", phone: "0200000000" } } })
  const at = `/store/carts/${cart.id}`
  const line = { source: "storefront-check" }
  ;({ cart } = await call(`${at}/line-items`, { body: { variant_id: buyable.id, quantity: 1, metadata: line } }))
  const goods = Number(cart.item_total)
  check(cents(goods) === cents(buyable.calculated_price.calculated_amount), `one piece costs its listed price, GHS ${goods}`)
  check(cart.items[0].metadata?.source === line.source, "the basket line keeps the shop's own notes")
  if (buyable.manage_inventory && !buyable.allow_backorder) {
    await refused(`${at}/line-items/${cart.items[0].id}`, { body: { quantity: buyable.inventory_quantity + 1 } }, 400, "not_allowed", "more than the stock is refused")
    ;({ cart } = await call(at))
    check(cart.items[0].quantity === 1, "and the basket stays as it was")
  }

  // Delivery, tax and total
  const { shipping_options } = await call(`/store/shipping-options?cart_id=${cart.id}`)
  check(shipping_options.length > 0, `${shipping_options.length} ways to receive it`)
  const foreign = shipping_options.filter((o) => !o.type?.code?.startsWith(`${seller}-`))
  check(!foreign.length, foreign.length ? `not ${seller}'s: ${foreign.map((o) => o.name).join(", ")}` : `every one is ${seller}'s own`)
  const option = shipping_options.find((o) => Number(o.amount) > 0) ?? shipping_options[0]
  ;({ cart } = await call(`${at}/shipping-methods`, { body: { option_id: option.id } }))
  check(cents(cart.total) === cents(goods) + cents(option.amount), `goods and delivery make the total, GHS ${cart.total}`)
  const { tax_split } = await call(`${at}/tax-split`)
  const wrong = taxProblems(tax_split, cart.total)
  check(!wrong.length, wrong.length ? wrong.join("; ") : `the tax split adds up (${tax_split.taxes.map((t) => t.code).join(", ") || "no tax lines set"})`)

  // Leaving
  const unpaid = await ask(`${at}/complete`, { method: "POST" })
  check(unpaid.answer.type !== "order", `an unpaid basket does not become an order: ${unpaid.status}, ${unpaid.answer.type}`)
  await call(`${at}/line-items/${cart.items[0].id}`, { method: "DELETE" })
  ;({ cart } = await call(at))
  check(cart.items.length === 0, "a line can always be removed")
  return { basket: true }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const base = (process.env.MEDUSA_URL ?? "").replace(/\/$/, "")
  const pk = process.env.MEDUSA_PUBLISHABLE_KEY
  try {
    if (!base || !pk) throw new Error("MEDUSA_URL and MEDUSA_PUBLISHABLE_KEY are needed")
    await checkStorefront({ base, pk, seller: process.env.SELLER || "cb" })
    console.log("storefront check passed")
  } catch (e) {
    console.error(`FAILED: ${plain(e)}`)
    process.exit(1)
  }
}
