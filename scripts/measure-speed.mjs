// Measures how fast a shop answers, against the budgets in docs/quality/README.md (MX-008). For staging
// and local servers only: it refuses any other address. Usage:
//   MEDUSA_URL=https://<staging> MEDUSA_PUBLISHABLE_KEY=pk_... [ROUNDS=40] [SHOPPERS=1] [THINK=0] node scripts/measure-speed.mjs
// SHOPPERS shoppers work at the same time (at most 20; 100 on this machine), each doing ROUNDS rounds, with about
// THINK ms between two steps, as people read. Several on staging: ask first, other shops share that server.
// It makes one unpaid
// basket for each shopper and no order. The budgets are server time, and it can only see round trips from
// where it runs. So it takes off the usual time of /health, which does almost no work and is mostly the way
// there and back. /health itself is shown without a verdict.
import { pathToFileURL } from "node:url"
import { plain } from "./check-live.mjs"
import { PRODUCT_FIELDS } from "./check-storefront.mjs"

/** Path to its budget in milliseconds at p95, as in docs/quality/README.md. */
export const BUDGETS = { "health": 100, "product list, 50": 400, "product page": 400, "add to basket": 500, "read the basket": 300, "change a basket line": 500, "save the address": 500, "delivery choices": 400, "choose the delivery": 500 }

/** Only a local server, or a host whose own name says staging. Never production. */
export function mayMeasure(address) {
  const { hostname } = new URL(address)
  return ["localhost", "127.0.0.1"].includes(hostname) || hostname.split(".")[0].includes("staging")
}

/** Staging shares its server with other shops, so few there. */
export const mostShoppers = (address) => (["localhost", "127.0.0.1"].includes(new URL(address).hostname) ? 100 : 20)

/** The time that `share` of the calls stayed within (nearest rank). */
export function percentile(times, share) {
  const sorted = [...times].sort((a, b) => a - b)
  return sorted[Math.max(0, Math.ceil(sorted.length * share) - 1)]
}

/** Each path's round trips, and its server time at p95: the round trip less the usual one of /health. */
export function report(times) {
  const way = percentile(times.health, 0.5)
  return Object.entries(times).map(([name, t]) => {
    const p95 = percentile(t, 0.95), server = Math.max(0, Math.round(p95 - way))
    return { name, calls: t.length, p50: Math.round(percentile(t, 0.5)), p95: Math.round(p95), server, budget: BUDGETS[name], slow: name !== "health" && server > BUDGETS[name] }
  })
}

export async function measure({ base, pk, rounds = 40, shoppers = 1, think = 0, fetchFn = fetch, now = () => performance.now() }) {
  if (!mayMeasure(base)) throw new Error("only a local or staging server may be measured")
  const times = Object.fromEntries(Object.keys(BUDGETS).map((name) => [name, []]))
  const call = async (path, body) => {
    const res = await fetchFn(base + path, {
      method: body ? "POST" : "GET", headers: { "content-type": "application/json", "x-publishable-api-key": pk },
      body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(30_000),
    })
    const text = await res.text()
    if (!res.ok) throw new Error(`${body ? "POST" : "GET"} ${path.split("?")[0]} answered ${res.status}: ${text}`)
    return text.startsWith("{") ? JSON.parse(text) : {}
  }
  const { regions } = await call("/store/regions")
  const region = regions.find((r) => r.currency_code === "ghs")
  const list = (more) => `/store/products?${new URLSearchParams({ region_id: region.id, fields: PRODUCT_FIELDS, ...more })}`
  const { products, count } = await call(list({ limit: "50" }))
  const variant = products.flatMap((p) => p.variants).find((v) => v.calculated_price?.calculated_amount > 0 && (!v.manage_inventory || v.inventory_quantity >= 3))
  if (!variant) throw new Error("three of one product must be in stock")

  const read = () => (think ? new Promise((r) => setTimeout(r, think * (0.5 + Math.random()))) : undefined)
  const shopper = async () => {
    await read()
    const { cart } = await call("/store/carts", { region_id: region.id, items: [{ variant_id: variant.id, quantity: 1 }], shipping_address: { country_code: "gh" } })
    const lines = `/store/carts/${cart.id}/line-items`, line = `${lines}/${cart.items[0].id}`
    const { shipping_options: choices } = await call(`/store/shipping-options?cart_id=${cart.id}`)
    const steps = {
      "health": () => call("/health"),
      "product list, 50": (i) => call(list({ limit: "50", offset: String((i * 50) % Math.max(count - 49, 1)) })),
      "product page": (i) => call(list({ limit: "1", handle: products[i % products.length].handle })),
      // The same item again, so the basket keeps one line. The next change puts its number back.
      "add to basket": () => call(lines, { variant_id: variant.id, quantity: 1 }),
      "read the basket": () => call(`/store/carts/${cart.id}`),
      "change a basket line": (i) => call(line, { quantity: 1 + (i % 2) }),
      "save the address": () => call(`/store/carts/${cart.id}`, { email: "speed@example.test", shipping_address: { first_name: "Speed", last_name: "Test", address_1: "1 Test Road", city: "Accra", province: "Greater Accra", country_code: "gh", phone: "0200000000" } }),
      "delivery choices": () => call(`/store/shipping-options?cart_id=${cart.id}`),
      "choose the delivery": (i) => call(`/store/carts/${cart.id}/shipping-methods`, { option_id: choices[i % choices.length].id }),
    }
    // The first two rounds only warm the server up.
    for (let i = -2; i < rounds; i++) {
      for (const [name, step] of Object.entries(steps)) {
        const start = now()
        await step(Math.abs(i))
        if (i >= 0) times[name].push(now() - start)
        await read()
      }
    }
  }
  await Promise.all(Array.from({ length: shoppers }, shopper))
  return { products: count, rows: report(times) }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const base = (process.env.MEDUSA_URL ?? "").replace(/\/$/, "")
  const pk = process.env.MEDUSA_PUBLISHABLE_KEY
  const shoppers = Number(process.env.SHOPPERS || 1), rounds = Number(process.env.ROUNDS || 40), think = Number(process.env.THINK || 0)
  try {
    if (!base || !pk) throw new Error("MEDUSA_URL and MEDUSA_PUBLISHABLE_KEY are needed")
    const most = mostShoppers(base)
    if (!(shoppers >= 1 && shoppers <= most && rounds >= 1 && think >= 0)) throw new Error(`SHOPPERS must be 1 to ${most}, ROUNDS at least 1 and THINK 0 or more`)
    const { products, rows } = await measure({ base, pk, rounds, shoppers, think })
    console.log(`${products} products, ${shoppers} at the same time, ${think} ms between steps`)
    for (const r of rows) {
      const trip = `half within ${r.p50} ms, 95% within ${r.p95} ms there and back, ${r.calls} calls`
      console.log(r.name === "health" ? `       health: ${trip}` : `${r.slow ? "SLOW  " : "ok    "} ${r.name}: about ${r.server} ms on the server (budget ${r.budget}); ${trip}`)
    }
    if (rows.some((r) => r.slow)) process.exitCode = 1
  } catch (e) {
    console.error(`FAILED: ${plain(e)}`)
    process.exit(1)
  }
}
