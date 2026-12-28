// Many pretend shoppers at once, for rehearse.sh. Each looks at a page (3 Store API requests, as the
// shops ask for them) about every 5 seconds; one page in ten is a whole purchase instead: basket, piece,
// delivery choice, manual Mobile Money, order. `scarce` makes everyone buy the product with 40 pieces.
//   node rehearse-load.mjs <address> <host> <publishable key> <people> <seconds> [scarce]
import { appendFileSync } from "node:fs"
import { Agent, request } from "node:https"

const [, , address, host, key, people, seconds, scarce] = process.argv
const THINK = 5
const FIELDS = "id,title,handle,description,thumbnail,*images,+metadata,*options,*options.values,*categories,*variants,*variants.options,*variants.calculated_price,*variants.prices,+variants.inventory_quantity"
const agent = new Agent({ keepAlive: true, maxSockets: 200 })
const call = (path, body) => new Promise((resolve, reject) => {
  const req = request({ host: address, servername: host, path, method: body ? "POST" : "GET", agent, rejectUnauthorized: false, timeout: 15000,
    headers: { host, "x-publishable-api-key": key, "content-type": "application/json" } }, (res) => {
    let text = ""
    res.on("data", (d) => (text += d)).on("end", () => (res.statusCode === 200 ? resolve(JSON.parse(text)) : reject(new Error(`${res.statusCode} ${text.slice(0, 90)}`))))
  })
  req.on("timeout", () => req.destroy(new Error("no answer in 15 s")))
  req.on("error", reject)
  req.end(body && JSON.stringify(body))
})
const rnd = (n) => Math.floor(Math.random() * n)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const region = (await call("/store/regions")).regions.find((r) => r.currency_code === "ghs").id
const products = (o) => "/store/products?" + new URLSearchParams({ region_id: region, fields: FIELDS, ...o })
const pages = {
  home: () => [products({ limit: "12", order: "-created_at" }), "/store/product-categories?limit=50", "/store/regions"],
  list: () => [products({ limit: "24", offset: String(rnd(2) * 24) }), "/store/product-categories?limit=50", "/store/regions"],
  product: () => [products({ handle: `load-${rnd(60)}` }), products({ limit: "4", offset: String(rnd(50)) }), "/store/regions"],
}
let bought = 0
async function buy() {
  const id = `${Date.now()}${bought++}`.slice(-12)
  const { products: [product] } = await call(products({ handle: scarce ? "scarce" : `load-${rnd(60)}` }))
  const { cart } = await call("/store/carts", { region_id: region, email: `r${id}@example.com`,
    shipping_address: { first_name: "Re", last_name: "Hearsal", address_1: "1 Test Road", city: "Accra", country_code: "gh", phone: `02${id.slice(-8)}` } })
  await call(`/store/carts/${cart.id}/line-items`, { variant_id: product.variants[0].id, quantity: 1 })
  const { shipping_options: options } = await call(`/store/shipping-options?cart_id=${cart.id}`)
  await call(`/store/carts/${cart.id}/shipping-methods`, { option_id: options.find((o) => o.type?.code === "cb-pickup").id })
  const { payment_collection: money } = await call("/store/payment-collections", { cart_id: cart.id })
  await call(`/store/payment-collections/${money.id}/payment-sessions`, { provider_id: "pp_momo_momo" })
  const done = await call(`/store/carts/${cart.id}/complete`, {})
  if (done.type !== "order") throw new Error(`no order: ${done.error?.message ?? "?"}`)
  appendFileSync("/tmp/orders.txt", done.order.id + "\n")
}
const times = { page: [], order: [] }, failed = { page: 0, order: 0 }, why = {}
const end = Date.now() + seconds * 1000
async function person() {
  await sleep(Math.random() * THINK * 1000)
  while (Date.now() < end) {
    const start = Date.now(), x = Math.random()
    const kind = scarce || x < 0.1 ? "order" : "page"
    const work = kind === "order" ? [buy()] : pages[x < 0.25 ? "home" : x < 0.55 ? "list" : "product"]().map((p) => call(p))
    const bad = (await Promise.allSettled(work)).filter((r) => r.status === "rejected")
    for (const b of bad) why[b.reason.message] = (why[b.reason.message] ?? 0) + 1
    if (bad.length) failed[kind]++
    else times[kind].push(Date.now() - start)
    await sleep(Math.max(0, THINK * 1000 * (0.5 + Math.random()) - (Date.now() - start)))
  }
}
await Promise.all(Array.from({ length: Number(people) }, person))
const at = (a, x) => (a.length ? (a[Math.max(0, Math.ceil(a.length * x) - 1)] / 1000).toFixed(1) : "-")
for (const kind of ["page", "order"]) {
  const a = times[kind].sort((x, y) => x - y)
  console.log(`  ${people} people, ${kind}s: ${a.length} good, ${failed[kind]} failed; half within ${at(a, 0.5)} s, 95% within ${at(a, 0.95)} s, slowest ${at(a, 1)} s`)
}
for (const [reason, n] of Object.entries(why).sort((a, b) => b[1] - a[1]).slice(0, 5)) console.log(`    ${n}x ${reason}`)
process.exit(0)
