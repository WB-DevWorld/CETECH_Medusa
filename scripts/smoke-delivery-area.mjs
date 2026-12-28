// Same-day and next-day delivery only for Greater Accra (CM-044, src/lib/delivery-area.ts), on a
// NON-production server with the manual payment provider: it makes a test product and orders. Usage:
//   MEDUSA_URL=http://localhost:9000 MEDUSA_PUBLISHABLE_KEY=pk_... \
//   MEDUSA_ADMIN_EMAIL=... MEDUSA_ADMIN_PASSWORD=... node scripts/smoke-delivery-area.mjs
const base = process.env.MEDUSA_URL ?? "http://localhost:9000"
const pk = process.env.MEDUSA_PUBLISHABLE_KEY
if (!pk) throw new Error("MEDUSA_PUBLISHABLE_KEY is needed")
if (process.env.MEDUSA_ENV === "production") throw new Error("Refusing to run on production (MEDUSA_ENV=production): it makes test products")
if (/matlao\.com/.test(base) && !/staging/.test(base)) throw new Error("Refusing to run against production")

let token
async function ask(path, body, method = body ? "POST" : "GET") {
  const headers = { "content-type": "application/json" }
  if (path.startsWith("/store")) headers["x-publishable-api-key"] = pk
  else if (token) headers.authorization = `Bearer ${token}`
  const res = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined })
  const text = await res.text()
  return { status: res.status, data: text ? JSON.parse(text) : {}, text }
}
async function call(path, body, method) {
  const { status, data, text } = await ask(path, body, method)
  if (status >= 300) throw new Error(`${path} -> ${status} ${text.slice(0, 300)}`)
  return data
}
const check = (cond, msg) => { if (!cond) throw new Error("FAILED: " + msg); console.log("ok  " + msg) }
const refused = (answer) => answer.status === 400 && /^Same-day and next-day delivery are only for Greater Accra/.test(answer.data.message ?? "")

;({ token } = await call("/auth/user/emailpass", { email: process.env.MEDUSA_ADMIN_EMAIL, password: process.env.MEDUSA_ADMIN_PASSWORD }))
const { stock_locations: [location] } = await call("/admin/stock-locations?name=Consolidated%20Businesses%20store")
const { sales_channels: [channel] } = await call("/admin/sales-channels?name=Matlao%20shop")
const { shipping_profiles: [profile] } = await call("/admin/shipping-profiles?type=default")
const { regions: [region] } = await call("/store/regions")
const sku = `smoke-area-${Date.now()}`
const { product } = await call("/admin/products", {
  title: "Smoke test, delivery area (not for sale)", handle: sku, status: "published",
  options: [{ title: "Size", values: ["One"] }],
  variants: [{ title: "One", sku, options: { Size: "One" }, manage_inventory: true, prices: [{ currency_code: "ghs", amount: 100 }] }],
  shipping_profile_id: profile.id, sales_channels: [{ id: channel.id }], metadata: { smoke_test: true, company: "cb" },
})
const { variants: [stocked] } = await call(`/admin/products/${product.id}/variants?fields=id,inventory_items.inventory_item_id`)
await call(`/admin/inventory-items/${stocked.inventory_items[0].inventory_item_id}/location-levels`, { location_id: location.id, stocked_quantity: 100 })

const address = (city, province) => ({ first_name: "Smoke", last_name: "Test", address_1: "1 Test Road", city, country_code: "gh", phone: "0200000000", ...(province === undefined ? {} : { province }) })
/** A basket for this address, and its delivery choices by code. */
async function basket(city, province) {
  const { cart } = await call("/store/carts", { region_id: region.id, email: "smoke@example.test", items: [{ variant_id: product.variants[0].id, quantity: 1 }], shipping_address: address(city, province) })
  const { shipping_options } = await call(`/store/shipping-options?cart_id=${cart.id}`)
  return { id: cart.id, option: Object.fromEntries(shipping_options.map((o) => [o.type.code, o.id])) }
}
const choose = (b, code) => ask(`/store/carts/${b.id}/shipping-methods`, { option_id: b.option[code] })
async function startPaying(b, provider_id = "pp_system_default") {
  const { payment_collection } = await call("/store/payment-collections", { cart_id: b.id })
  return ask(`/store/payment-collections/${payment_collection.id}/payment-sessions`, { provider_id })
}
async function order(b) {
  const done = await call(`/store/carts/${b.id}/complete`, {})
  if (done.type !== "order") throw new Error("FAILED: the basket became no order")
  await call(`/admin/orders/${done.order.id}/cancel`, {})
  return done.order
}
const ACCRA_ONLY = [["cb-delivery-next-day", 150], ["cb-delivery-same-day", 180]]
/** Same-day is offered only while it can arrive today (CM-060), so late in the day and on Sundays it is not tried here. */
const offered = (b) => {
  const now = ACCRA_ONLY.filter(([code]) => b.option[code])
  if (!b.option["cb-delivery-next-day"]) throw new Error("FAILED: next-day is not offered")
  return now
}

for (const [who, city, province] of [["no region, as Matlao sends it", "Labone", undefined], ["an empty region", "Labone", ""], ["Greater Accra, as the CETECH shop sends it", "Accra", "Greater Accra"], ["greater accra region", "Tema", "greater accra region"]]) {
  const b = await basket(city, province)
  const choices = offered(b)
  for (const [code, total] of choices) {
    const { status, data } = await choose(b, code)
    check(status === 200 && Number(data.cart.total) === total, `${who}: ${code} accepted, total GHS ${data.cart?.total}`)
  }
  const pay = await startPaying(b)
  check(pay.status === 200, `${who}: the payment starts`)
  if (province === undefined || province === "Greater Accra") check(Number((await order(b)).total) === choices.at(-1)[1], `${who}: it becomes an order of GHS ${choices.at(-1)[1]}`)
}

const kumasi = await basket("Kumasi", "Ashanti")
for (const [code] of offered(kumasi)) {
  const answer = await choose(kumasi, code)
  check(refused(answer), `Ashanti: ${code} refused: ${answer.data.message ?? answer.status}`)
}
const { cart: untouched } = await call(`/store/carts/${kumasi.id}`)
check(!untouched.shipping_methods?.length && Number(untouched.total) === 100, "after the refusals the basket holds no delivery and costs GHS 100")
check((await choose(kumasi, "cb-pickup")).status === 200, "Ashanti: pickup accepted")
const byBus = await choose(kumasi, "cb-delivery-station")
check(byBus.status === 200 && Number(byBus.data.cart.total) === 130, "Ashanti: by bus accepted, total GHS 130")
check((await startPaying(kumasi)).status === 200 && Number((await order(kumasi)).total) === 130, "Ashanti, by bus: paid and ordered")

// The address moves after the choice was made.
const moved = await basket("Accra", "Greater Accra")
await choose(moved, "cb-delivery-next-day")
const move = await ask(`/store/carts/${moved.id}`, { shipping_address: address("Kumasi", "Ashanti") })
check(move.status === 200, "the address can still be changed to Ashanti after next-day was chosen")
for (const provider of ["pp_system_default", "pp_momo_momo"]) check(refused(await startPaying(moved, provider)), `then the payment is refused before it starts (${provider})`)
await choose(moved, "cb-delivery-station")
check((await startPaying(moved)).status === 200, "with the bus instead, the payment starts")

// Delivery replaced by pickup before the address moves: nothing is left to refuse.
const swapped = await basket("Accra", "Greater Accra")
await choose(swapped, offered(swapped).at(-1)[0])
const { data: { cart: withPickup } } = await choose(swapped, "cb-pickup")
check(withPickup.shipping_methods.length === 1 && Number(withPickup.total) === 100, "pickup replaces the delivery: one method, total GHS 100")
await call(`/store/carts/${swapped.id}`, { shipping_address: address("Kumasi", "Ashanti") })
check((await startPaying(swapped)).status === 200, "then moved to Ashanti, the payment starts")

// Delivery and pickup in one basket. Medusa keeps one method for each shipping profile, so the second
// product and its pickup get a profile of their own.
const { shipping_profile: second } = await call("/admin/shipping-profiles", { name: `Smoke ${sku}`, type: `smoke-${sku}` })
const { shipping_option: pickup } = await call(`/admin/shipping-options/${swapped.option["cb-pickup"]}?fields=id,service_zone_id,provider_id`)
const { shipping_option: ownPickup } = await call("/admin/shipping-options", {
  name: `Smoke pickup ${sku}`, service_zone_id: pickup.service_zone_id, shipping_profile_id: second.id, provider_id: pickup.provider_id, price_type: "flat",
  type: { label: "Smoke pickup", description: "Test", code: `smoke-${sku}-pickup` }, prices: [{ currency_code: "ghs", amount: 0 }],
  rules: [{ attribute: "enabled_in_store", value: "true", operator: "eq" }, { attribute: "is_return", value: "false", operator: "eq" }],
})
const { product: other } = await call("/admin/products", {
  title: "Smoke test, delivery area, picked up (not for sale)", handle: `${sku}-2`, status: "published",
  options: [{ title: "Size", values: ["One"] }],
  variants: [{ title: "One", sku: `${sku}-2`, options: { Size: "One" }, manage_inventory: false, prices: [{ currency_code: "ghs", amount: 100 }] }],
  shipping_profile_id: second.id, sales_channels: [{ id: channel.id }], metadata: { smoke_test: true, company: "cb" },
})
try {
  for (const pickupFirst of [false, true]) {
    const both = await basket("Accra", "Greater Accra")
    await call(`/store/carts/${both.id}/line-items`, { variant_id: other.variants[0].id, quantity: 1 })
    both.option.own = ownPickup.id
    for (const code of pickupFirst ? ["own", "cb-delivery-next-day"] : ["cb-delivery-next-day", "own"]) await choose(both, code)
    const { cart } = await call(`/store/carts/${both.id}`)
    const order = pickupFirst ? "pickup, then next-day" : "next-day, then pickup"
    check(cart.shipping_methods.length === 2 && Number(cart.total) === 250, `${order}: both in the basket, total GHS ${cart.total}`)
    check((await startPaying(both)).status === 200, `${order}: Greater Accra, the payment starts`)
    await call(`/store/carts/${both.id}`, { shipping_address: address("Kumasi", "Ashanti") })
    check(refused(await startPaying(both)), `${order}: moved to Ashanti, the payment is refused`)
  }
} finally {
  await call(`/admin/products/${other.id}`, undefined, "DELETE")
  await call(`/admin/shipping-options/${ownPickup.id}`, undefined, "DELETE")
  await call(`/admin/shipping-profiles/${second.id}`, undefined, "DELETE")
}

await call(`/admin/products/${product.id}`, undefined, "DELETE")
console.log("delivery area check passed")
