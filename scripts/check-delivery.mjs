// Checks the owner's delivery prices (CM-031) on a running shop, as Matlao sees them. Safe on production:
// it makes one basket that nobody pays, places no order and changes nothing else. Usage:
//   MEDUSA_URL=https://... MEDUSA_PUBLISHABLE_KEY=<Matlao API key> [FLAT=on|off] node scripts/check-delivery.mjs
// FLAT says whether the old GHS 30 "Delivery" should still be offered (src/scripts/flat-delivery.ts); default on.
// Same-day is offered only while it can arrive today (CM-060), so after its hour the check expects it to be gone.
// It needs one product in stock. Prices from GHS 10,000 are checked when stock allows; else it says so.
import { pathToFileURL } from "node:url"
import { plain } from "./check-live.mjs"

export const FREE_FROM = 10_000
const SELLER = "cb"
/** Option code to its price in cedis, below and from GHS 10,000 of goods. */
export const PRICES = {
  "cb-delivery-next-day": [50, 0],
  "cb-delivery-same-day": [80, 0],
  "cb-delivery-station": [30, 30],
  "cb-pickup": [0, 0],
}

/** Whether same-day may be missing now: next-day says the shop's hours, and the hour is over, or today has no delivery. */
export function sameDayIsOver(options, free, now = new Date()) {
  const terms = options.find((o) => o.type?.code === "cb-delivery-next-day")?.metadata?.cetech_delivery
  // Written on every next-day choice since CM-064, also while the company has no holiday list and no day is named.
  if (!terms?.day_if_paid_now && !Array.isArray(terms?.open)) return false
  const [day, hour] = [now.toISOString().slice(0, 10), now.toISOString().slice(11, 16)]
  return hour >= (free ? "13:00" : "15:00") || now.getUTCDay() === 0 || (terms.closed ?? []).some((d) => d.date === day)
}

/** What is wrong with the options a basket was offered; an empty list means they are right. */
export function deliveryProblems(options, goods, flat = "on", now = new Date()) {
  const problems = []
  const wanted = { ...PRICES, ...(flat === "on" ? { "cb-delivery": [30, 30] } : {}) }
  const free = goods >= FREE_FROM ? 1 : 0
  for (const [code, prices] of Object.entries(wanted)) {
    const found = options.filter((o) => o.type?.code === code)
    if (code === "cb-delivery-same-day" && !found.length && sameDayIsOver(options, free === 1, now)) continue
    if (found.length !== 1) { problems.push(`${code} is offered ${found.length} times, not once`); continue }
    const amount = Number(found[0].amount ?? found[0].calculated_price?.calculated_amount)
    if (amount !== prices[free]) problems.push(`${code} costs GHS ${amount}, not GHS ${prices[free]}, for goods of GHS ${goods}`)
    if (code !== "cb-pickup" && code !== "cb-delivery" && !found[0].type?.description) problems.push(`${code} has no description to show`)
  }
  for (const o of options) {
    const code = o.type?.code ?? "(no code)"
    if (code in wanted) continue
    problems.push(code.startsWith(`${SELLER}-`) ? `${code} is offered but should not be` : `${code} is another company's: run channel-company.js (CM-028)`)
  }
  return problems
}

export async function checkDelivery({ base, pk, flat = "on", fetchFn = fetch, log = console.log }) {
  const call = async (path, body, method = body ? "POST" : "GET") => {
    const res = await fetchFn(base + path, {
      method, headers: { "content-type": "application/json", "x-publishable-api-key": pk },
      body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20_000),
    })
    const text = await res.text()
    if (!res.ok) throw new Error(`${method} ${path.split("?")[0]} answered ${res.status}: ${text}`)
    return JSON.parse(text)
  }
  const { regions } = await call("/store/regions")
  const ghana = regions.find((r) => r.currency_code === "ghs")
  if (!ghana) throw new Error("no Ghana region in cedis: run the seed")
  const { products } = await call(`/store/products?limit=100&region_id=${ghana.id}&fields=id,*variants,+variants.inventory_quantity,*variants.calculated_price`)
  const stock = (v) => (v.manage_inventory && !v.allow_backorder ? Number(v.inventory_quantity) : Infinity)
  const price = (v) => Number(v.calculated_price?.calculated_amount)
  const variants = products.flatMap((p) => p.variants ?? []).filter((v) => price(v) > 0 && stock(v) >= 1)
  const small = variants.find((v) => price(v) < FREE_FROM)
  if (!small) throw new Error(`nothing under GHS ${FREE_FROM} is in stock among ${products.length} products, so delivery can't be checked`)

  const quote = async (variant, quantity, label) => {
    let { cart } = await call("/store/carts", { region_id: ghana.id, email: "delivery-check@example.com", shipping_address: { first_name: "Delivery", last_name: "Check", address_1: "1 Test Road", city: "Accra", country_code: "gh", phone: "0200000000" } })
    ;({ cart } = await call(`/store/carts/${cart.id}/line-items`, { variant_id: variant.id, quantity }))
    const goods = Number(cart.item_total ?? cart.total)
    const read = async () => (await call(`/store/shipping-options?cart_id=${cart.id}`)).shipping_options
    const problems = deliveryProblems(await read(), goods, flat)
    if (problems.length) throw new Error(`${label}: ${problems.join("; ")}`)
    log(`ok  ${label}, GHS ${goods} of goods: every choice and price is right`)
    return { cart, goods, read }
  }
  await quote(small, 1, "a small basket")

  const needed = (v) => Math.ceil(FREE_FROM / price(v))
  const big = variants.find((v) => price(v) < FREE_FROM && needed(v) <= stock(v))
  if (!big) { log(`warning  not enough stock of one product to reach GHS ${FREE_FROM}, so free delivery was not checked`); return { free: false } }
  const { cart, read } = await quote(big, needed(big), "a large basket")
  const after = await call(`/store/carts/${cart.id}/line-items/${cart.items[0].id}`, { quantity: 1 })
  const goods = Number(after.cart.item_total ?? after.cart.total)
  const problems = deliveryProblems(await read(), goods, flat)
  if (problems.length) throw new Error(`the basket made small again: ${problems.join("; ")}`)
  log(`ok  the same basket made small again, GHS ${goods}: delivery is charged again`)
  return { free: true }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const base = (process.env.MEDUSA_URL ?? "").replace(/\/$/, "")
  const pk = process.env.MEDUSA_PUBLISHABLE_KEY
  const flat = process.env.FLAT ?? "on"
  try {
    if (!base || !pk) throw new Error("MEDUSA_URL and MEDUSA_PUBLISHABLE_KEY are needed")
    if (!["on", "off"].includes(flat)) throw new Error("FLAT must be on or off")
    await checkDelivery({ base, pk, flat })
    console.log("delivery check passed")
  } catch (e) {
    console.error(`FAILED: ${plain(e)}`)
    process.exit(1)
  }
}
