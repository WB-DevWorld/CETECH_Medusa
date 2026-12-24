// A customer who has started paying gets the order, also when the promotion in the basket ends or runs
// out meanwhile (issue 78, src/lib/paid-promotions.ts). On a NON-production server with the manual
// payment provider: it makes a test product, promotions and orders. Usage:
//   MEDUSA_URL=http://localhost:9000 MEDUSA_PUBLISHABLE_KEY=pk_... \
//   MEDUSA_ADMIN_EMAIL=... MEDUSA_ADMIN_PASSWORD=... node scripts/smoke-promotions.mjs
const base = process.env.MEDUSA_URL ?? "http://localhost:9000"
const pk = process.env.MEDUSA_PUBLISHABLE_KEY
if (!pk) throw new Error("MEDUSA_PUBLISHABLE_KEY is needed")
if (process.env.MEDUSA_ENV === "production") throw new Error("Refusing to run on production (MEDUSA_ENV=production): it makes test promotions")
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

;({ token } = await call("/auth/user/emailpass", { email: process.env.MEDUSA_ADMIN_EMAIL, password: process.env.MEDUSA_ADMIN_PASSWORD }))
const { stock_locations: [location] } = await call("/admin/stock-locations?name=Consolidated%20Businesses%20store")
const { sales_channels: [channel] } = await call("/admin/sales-channels?name=Matlao%20shop")
const { shipping_profiles: [profile] } = await call("/admin/shipping-profiles?type=default")
const { regions: [region] } = await call("/store/regions")

const run = Date.now()
const sku = `smoke-promotions-${run}`
const { product } = await call("/admin/products", {
  title: "Smoke test, sold on offer (not for sale)", handle: sku, status: "published",
  options: [{ title: "Size", values: ["One"] }],
  variants: [{ title: "One", sku, options: { Size: "One" }, manage_inventory: true, prices: [{ currency_code: "ghs", amount: 100 }] }],
  shipping_profile_id: profile.id, sales_channels: [{ id: channel.id }], metadata: { smoke_test: true, company: "cb" },
})
const { variants: [stocked] } = await call(`/admin/products/${product.id}/variants?fields=id,inventory_items.inventory_item_id`)
await call(`/admin/inventory-items/${stocked.inventory_items[0].inventory_item_id}/location-levels`, { location_id: location.id, stocked_quantity: 100 })

let made = 0
/** A promotion of 10% off each item, with whatever limits it. */
async function offer(more = {}) {
  const code = `SMOKE${run}N${++made}`
  const { promotion } = await call("/admin/promotions", {
    code, type: "standard", status: "active", is_automatic: false,
    application_method: { type: "percentage", target_type: "items", allocation: "across", value: 10, currency_code: "ghs" }, ...more,
  })
  return promotion
}
const campaign = (more) => ({ campaign: { name: `Smoke ${run} ${made}`, campaign_identifier: `smoke-${run}-${made}`, ...more } })
/** The promotion as it is now, with its campaign's budget. */
const now = async (promotion) => (await call(`/admin/promotions/${promotion.id}?fields=id,used,limit,status,campaign.id,campaign.budget.*`)).promotion

let buyers = 0
const orders = []
/** A basket of GHS 100 with the offer on it: GHS 90, ready to pay. */
async function basket(promotion) {
  let { cart } = await call("/store/carts", { region_id: region.id, sales_channel_id: channel.id })
  await call(`/store/carts/${cart.id}/line-items`, { variant_id: product.variants[0].id, quantity: 1 })
  await call(`/store/carts/${cart.id}`, { email: `buyer-${run}-${++buyers}@example.test`, shipping_address: { first_name: "Smoke", last_name: "Test", address_1: "1 Test Road", city: "Accra", country_code: "gh", phone: "0200000000" } })
  const { shipping_options } = await call(`/store/shipping-options?cart_id=${cart.id}`)
  await call(`/store/carts/${cart.id}/shipping-methods`, { option_id: shipping_options.find((o) => /^Pick up at the Consolidated Businesses/.test(o.name)).id })
  ;({ cart } = await call(`/store/carts/${cart.id}/promotions`, { promo_codes: [promotion.code] }))
  if (Number(cart.total) !== 90) throw new Error(`FAILED: the offer gives GHS 90, not ${cart.total}`)
  return cart.id
}
async function startPaying(cartId) {
  const { payment_collection } = await call("/store/payment-collections", { cart_id: cartId })
  return ask(`/store/payment-collections/${payment_collection.id}/payment-sessions`, { provider_id: "pp_system_default" })
}
async function paying(promotion) {
  const cartId = await basket(promotion)
  const { status, text } = await startPaying(cartId)
  if (status !== 200) throw new Error(`FAILED: the payment starts: ${status} ${text.slice(0, 200)}`)
  return cartId
}
/** Completes the basket and says whether it became an order of GHS 90. */
async function ordered(cartId, why) {
  const done = await call(`/store/carts/${cartId}/complete`, {})
  if (done.type === "order") orders.push(done.order.id)
  check(done.type === "order" && Number(done.order.total) === 90, `${why}: ${done.type === "order" ? `order of GHS ${done.order.total}` : `no order, ${done.error?.message}`}`)
}

// Two customers on the payment page, one use left.
const once = await offer({ limit: 1 })
const [first, second] = [await paying(once), await paying(once)]
await ordered(first, "the last use of a limited offer")
await ordered(second, "one use too many, with the payment page already open")
let state = await now(once)
check(state.used === 2 && state.limit === 1, `both uses are counted and the limit is kept: ${state.used} of ${state.limit}`)

// Switched off, ended, deleted.
const off = await offer()
const whenOff = await paying(off)
await call(`/admin/promotions/${off.id}`, { status: "inactive" })
await ordered(whenOff, "the offer was switched off while the customer paid")

const ending = await offer(campaign({ starts_at: new Date(run - 86400000).toISOString(), ends_at: new Date(run + 86400000).toISOString() }))
const whenEnded = await paying(ending)
await call(`/admin/campaigns/${(await now(ending)).campaign.id}`, { ends_at: new Date(run - 3600000).toISOString() })
await ordered(whenEnded, "the offer's end date passed while the customer paid")

const gone = await offer({ limit: 5 })
const whenGone = await paying(gone)
await call(`/admin/promotions/${gone.id}`, undefined, "DELETE")
await ordered(whenGone, "the offer was deleted while the customer paid")

// Budgets: by money and by number of uses. Medusa counts the money without tax: 8.33 for each order. The budget itself must stay as staff set it.
for (const [what, budget, used] of [["money", { type: "spend", currency_code: "ghs", limit: 15 }, 16.67], ["uses", { type: "usage", limit: 1 }, 2]]) {
  const spent = await offer(campaign({ budget }))
  const [one, two] = [await paying(spent), await paying(spent)]
  await ordered(one, `inside a budget of ${what}`)
  await ordered(two, `above a budget of ${what}, with the payment page already open`)
  state = (await now(spent)).campaign.budget
  check(Math.abs(Number(state.used) - used) < 0.01 && Number(state.limit) === budget.limit && state.type === budget.type, `the budget of ${what} is kept, with both orders counted: ${state.used} of ${state.limit}`)
}

// Before the payment page: the customer is told, sees the new total, and can pay that.
for (const [why, promotion, end] of [
  ["was switched off", await offer(), (p) => call(`/admin/promotions/${p.id}`, { status: "inactive" })],
  ["ran out", await offer({ limit: 1 }), async (p) => ordered(await paying(p), "somebody else takes the last use")],
]) {
  const late = await basket(promotion)
  await end(promotion)
  const refused = await startPaying(late)
  check(refused.status === 400 && /An offer in this basket has changed or ended/.test(refused.text), `an offer that ${why} before paying starts is refused once: ${refused.status} ${refused.data.message ?? ""}`)
  const { cart } = await call(`/store/carts/${late}`)
  check(Number(cart.total) === 100, `the basket then shows the full price: GHS ${cart.total}`)
  check((await startPaying(late)).status === 200, "and the customer can pay it")
  const done = await call(`/store/carts/${late}/complete`, {})
  if (done.type === "order") orders.push(done.order.id)
  check(done.type === "order" && Number(done.order.total) === 100, `which makes an order of GHS ${done.order?.total}`)
}

// The orders' stock is let go first; the promotions go too.
for (const id of orders) await call(`/admin/orders/${id}/cancel`, {})
const { promotions } = await call(`/admin/promotions?q=SMOKE${run}&limit=100&fields=id`)
for (const { id } of promotions) await call(`/admin/promotions/${id}`, undefined, "DELETE")
await call(`/admin/products/${product.id}`, undefined, "DELETE")
console.log("All promotion checks passed")
