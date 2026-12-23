// Checks a running shop from outside, as a storefront sees it, without placing an order. Usage:
//   MEDUSA_URL=https://... MEDUSA_PUBLISHABLE_KEY=pk_... [EXPECT_COMMIT=<sha>] [WAIT_MINUTES=20] \
//   node scripts/check-live.mjs
// With EXPECT_COMMIT it first waits until GET /release answers that commit, so the checks run on the
// new version and not on the one it replaces. The basket step makes one unpaid cart. A shop with
// nothing in stock is reported as a warning, not a failure: that is data, not a bad release.
import { pathToFileURL } from "node:url"

/** One line a person can act on, with no address in it (the workflow logs are public). */
export const plain = (e) => String(e?.message ?? e).replace(/https?:\/\/[^\s/"']+/g, "<server>").slice(0, 300)

export async function waitForCommit({ base, commit, minutes, fetchFn = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = Date.now }) {
  const until = now() + minutes * 60_000
  let last = "no answer"
  for (;;) {
    try {
      const res = await fetchFn(`${base}/release`, { signal: AbortSignal.timeout(10_000) })
      last = res.ok ? (await res.json()).commit : `answered ${res.status}`
      if (last === commit) return
    } catch (e) {
      last = plain(e)
    }
    if (now() >= until) throw new Error(`release ${commit} did not answer within ${minutes} minutes (last seen: ${last})`)
    await sleep(15_000)
  }
}

export async function checkShop({ base, pk, fetchFn = fetch, log = console.log }) {
  const call = async (path, body) => {
    const res = await fetchFn(base + path, {
      method: body ? "POST" : "GET",
      headers: { "content-type": "application/json", "x-publishable-api-key": pk },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20_000),
    })
    const text = await res.text()
    if (!res.ok) throw new Error(`${body ? "POST" : "GET"} ${path.split("?")[0]} answered ${res.status}: ${text}`)
    return text === "OK" ? {} : JSON.parse(text)
  }
  const check = (ok, message) => { if (!ok) throw new Error(message); log(`ok  ${message}`) }

  await call("/health")
  log("ok  /health answers")
  const { regions } = await call("/store/regions")
  const ghana = regions.find((r) => r.currency_code === "ghs")
  check(ghana, "a Ghana region in cedis")
  const { payment_providers } = await call(`/store/payment-providers?region_id=${ghana.id}`)
  check(payment_providers.some((p) => p.id === "pp_matlao-paystack_paystack"), "Paystack is offered in Ghana")

  const { products } = await call(`/store/products?limit=20&region_id=${ghana.id}&fields=id,title,*variants,+variants.inventory_quantity,*variants.calculated_price`)
  const variant = products.flatMap((p) => p.variants ?? []).find((v) => v.calculated_price?.calculated_amount > 0 && (!v.manage_inventory || v.inventory_quantity > 0))
  if (!variant) {
    log(`warning  nothing in stock among ${products.length} products, so the basket was not checked`)
    return { basket: false }
  }
  let { cart } = await call("/store/carts", { region_id: ghana.id })
  ;({ cart } = await call(`/store/carts/${cart.id}/line-items`, { variant_id: variant.id, quantity: 1 }))
  check(Number(cart.total) === Number(variant.calculated_price.calculated_amount), `the basket total is the listed price, GHS ${cart.total}`)
  ;({ cart } = await call(`/store/carts/${cart.id}`, { email: "release-check@example.com", shipping_address: { first_name: "Release", last_name: "Check", address_1: "1 Test Road", city: "Accra", country_code: "gh", phone: "0200000000" } }))
  const { shipping_options } = await call(`/store/shipping-options?cart_id=${cart.id}`)
  check(shipping_options.length > 0, `delivery or pickup is offered (${shipping_options.length} options)`)
  const option = shipping_options[0]
  ;({ cart } = await call(`/store/carts/${cart.id}/shipping-methods`, { option_id: option.id }))
  check(Number(cart.total) === Number(variant.calculated_price.calculated_amount) + Number(option.amount), `the total with delivery is right, GHS ${cart.total}`)
  return { basket: true }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const base = (process.env.MEDUSA_URL ?? "").replace(/\/$/, "")
  const pk = process.env.MEDUSA_PUBLISHABLE_KEY
  try {
    if (!base || !pk) throw new Error("MEDUSA_URL and MEDUSA_PUBLISHABLE_KEY are needed")
    if (process.env.EXPECT_COMMIT) await waitForCommit({ base, commit: process.env.EXPECT_COMMIT, minutes: Number(process.env.WAIT_MINUTES || 20) })
    await checkShop({ base, pk })
    console.log("live check passed")
  } catch (e) {
    console.error(`FAILED: ${plain(e)}`)
    process.exit(1)
  }
}
