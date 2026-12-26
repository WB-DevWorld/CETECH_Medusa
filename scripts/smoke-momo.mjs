// End-to-end check of manual Mobile Money (CM-033) on a NON-production server: an order paid by
// MoMo is placed with its stock held; the waiting screen's facts; the one extension; proof
// (transaction ID and screenshot) refused when wrong, accepted when right; a reused transaction
// ID refused; the limits on unpaid orders (CM-045); two requests at the same moment (CM-056); staff see it, open the screenshot and confirm it (the payment is captured); an
// order whose hold runs out is cancelled by the job and its stock freed. Needs psql and
// DATABASE_URL to move a hold's clock. Usage as smoke-checkout.mjs.
import { execFileSync } from "node:child_process"

const base = process.env.MEDUSA_URL ?? "http://localhost:9000"
const pk = process.env.MEDUSA_PUBLISHABLE_KEY
if (!pk) throw new Error("MEDUSA_PUBLISHABLE_KEY is needed")
if (process.env.MEDUSA_ENV === "production") throw new Error("Refusing to run on production (MEDUSA_ENV=production): it makes test products")
if (/matlao\.com/.test(base) && !/staging/.test(base)) throw new Error("Refusing to run against production")
const sql = (q) => execFileSync("psql", [process.env.DATABASE_URL, "-Atc", q], { encoding: "utf8" }).trim()

async function call(path, { method = "GET", body, token, store = false, raw = false } = {}) {
  const headers = { "content-type": "application/json" }
  if (token) headers.authorization = `Bearer ${token}`
  if (store) headers["x-publishable-api-key"] = pk
  const res = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined })
  if (raw) return res
  const text = await res.text()
  const data = text ? JSON.parse(text) : {}
  if (!res.ok) { const e = new Error(`${method} ${path} -> ${res.status} ${text.slice(0, 300)}`); e.status = res.status; e.data = data; throw e }
  return data
}
const refused = async (fn) => { try { await fn() } catch (e) { return e } throw new Error("FAILED: it was accepted") }
const check = (cond, msg) => { if (!cond) throw new Error("FAILED: " + msg); console.log("ok  " + msg) }

const { token } = await call("/auth/user/emailpass", { method: "POST", body: { email: process.env.MEDUSA_ADMIN_EMAIL, password: process.env.MEDUSA_ADMIN_PASSWORD } })
const { stock_locations: [location] } = await call("/admin/stock-locations?name=Consolidated%20Businesses%20store", { token })
const { sales_channels: [channel] } = await call("/admin/sales-channels?name=Matlao%20shop", { token })
const { shipping_profiles: [profile] } = await call("/admin/shipping-profiles?type=default", { token })
const { regions: [region] } = await call("/store/regions", { store: true })
const { payment_providers } = await call(`/store/payment-providers?region_id=${region.id}`, { store: true })
check(payment_providers.some((p) => p.id === "pp_momo_momo"), `manual MoMo offered in the Ghana region: ${payment_providers.map((p) => p.id).join(", ")}`)

const handle = `smoke-momo-${Date.now()}`
const { product } = await call("/admin/products", { method: "POST", token, body: {
  title: "Smoke test, MoMo (not for sale)", handle, status: "published",
  options: [{ title: "Size", values: ["One"] }],
  variants: [{ title: "One", sku: handle, options: { Size: "One" }, manage_inventory: true, prices: [{ currency_code: "ghs", amount: 100 }] }],
  shipping_profile_id: profile.id, sales_channels: [{ id: channel.id }], metadata: { smoke_test: true, company: "cb" },
} })
const { variants: [withInv] } = await call(`/admin/products/${product.id}/variants?fields=id,inventory_items.inventory_item_id`, { token })
const inventoryItemId = withInv.inventory_items[0].inventory_item_id
await call(`/admin/inventory-items/${inventoryItemId}/location-levels`, { method: "POST", token, body: { location_id: location.id, stocked_quantity: 13 } })
const level = async () => (await call(`/admin/inventory-items/${inventoryItemId}?fields=location_levels.*`, { token })).inventory_item.location_levels.find((l) => l.location_id === location.id)

const email = "momo-smoke@example.test"
const phone = "0200000000"
async function momoBasket(quantity, who = {}) {
  let { cart } = await call("/store/carts", { method: "POST", store: true, body: { region_id: region.id, sales_channel_id: channel.id } })
  ;({ cart } = await call(`/store/carts/${cart.id}/line-items`, { method: "POST", store: true, body: { variant_id: product.variants[0].id, quantity } }))
  ;({ cart } = await call(`/store/carts/${cart.id}`, { method: "POST", store: true, body: { email: who.email ?? email, shipping_address: { first_name: "Smoke", last_name: "Test", address_1: "1 Test Road", city: "Accra", country_code: "gh", phone: who.phone ?? phone } } }))
  const { shipping_options } = await call(`/store/shipping-options?cart_id=${cart.id}`, { store: true })
  const pickup = shipping_options.find((o) => o.amount === 0 && /Consolidated Businesses/.test(o.name))
  await call(`/store/carts/${cart.id}/shipping-methods`, { method: "POST", store: true, body: { option_id: pickup.id } })
  const { payment_collection } = await call("/store/payment-collections", { method: "POST", store: true, body: { cart_id: cart.id } })
  return { cart: cart.id, collection: payment_collection.id }
}
const pay = (basket, provider_id = "pp_momo_momo") => call(`/store/payment-collections/${basket.collection}/payment-sessions`, { method: "POST", store: true, body: { provider_id } })
const complete = (basket) => call(`/store/carts/${basket.cart}/complete`, { method: "POST", store: true })
async function momoOrder(quantity, who) {
  const basket = await momoBasket(quantity, who)
  await pay(basket)
  const done = await complete(basket)
  check(done.type === "order", `MoMo checkout placed order ${done.order?.display_id} before any money is checked`)
  return done.order
}

// The limits (CM-045), while this person has nothing unpaid yet.
const large = await momoBasket(11)
const tooMany = await refused(() => pay(large))
check(tooMany.status === 400 && /at most 10 pieces/.test(tooMany.data?.message), `11 pieces of one product: refused (${tooMany.data?.message})`)
await pay(large, "pp_system_default")
check(true, "the same basket may be paid another way")
const early = await momoBasket(1)
await pay(early)

const order = await momoOrder(3)
const after = await level()
check(after.reserved_quantity === 3, `its stock is held: reserved ${after.reserved_quantity}`)
const again = await refused(() => complete(early))
check(again.status === 400 && /already have a Mobile Money order/.test(again.data?.message), "a second unpaid order of this person is refused, also when its payment had started before")
for (const written of ["complete/", "COMPLETE"]) {
  const other = await refused(() => call(`/store/carts/${early.cart}/${written}`, { method: "POST", store: true }))
  check(other.status === 400 && /already have/.test(other.data?.message), `also when the address is written /${written}`)
}
const samePhone = await momoBasket(1, { email: "momo-smoke-2@example.test", phone: "+233 20 000 0000" })
check((await refused(() => pay(samePhone))).status === 400, "and with another email but the same phone")
check((await level()).reserved_quantity === 3, "what was refused holds no stock")
const path = `/store/momo/${order.id}`
check((await refused(() => call(`${path}?email=someone@else.test`, { store: true }))).status === 404, "another email sees nothing")
let { momo } = await call(`${path}?email=${encodeURIComponent(email)}`, { store: true })
check(momo.status === "awaiting_payment" && momo.seconds_left > 880 && momo.seconds_left <= 900, `waiting, ${momo.seconds_left}s left of 15 minutes`)
check(momo.account?.number && momo.amount === 300 && momo.can_extend === false, `the account to pay and GHS ${momo.amount}; no extension yet`)
check((await refused(() => call(`${path}/extend`, { method: "POST", store: true, body: { email } }))).status === 409, "extension refused with more than 5 minutes left")
sql(`update momo_payment set expires_at = now() + interval '4 minutes' where order_id = '${order.id}'`)
;({ momo } = await call(`${path}/extend`, { method: "POST", store: true, body: { email } }))
check(momo.extended && momo.seconds_left > 1100, `extended once: ${momo.seconds_left}s left`)
check((await refused(() => call(`${path}/extend`, { method: "POST", store: true, body: { email } }))).status === 409, "a second extension is refused")

const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 7)]).toString("base64")
const txn = `CI${Date.now()}`
check((await refused(() => call(`${path}/proof`, { method: "POST", store: true, body: { email, transaction_id: txn } }))).status === 400, "no screenshot: refused")
check((await refused(() => call(`${path}/proof`, { method: "POST", store: true, body: { email, transaction_id: "12", screenshot: png } }))).status === 400, "a bad transaction ID: refused")
check((await refused(() => call(`${path}/proof`, { method: "POST", store: true, body: { email, transaction_id: txn, screenshot: Buffer.from("<svg/>").toString("base64") } }))).status === 400, "a file that is not a picture: refused")
;({ momo } = await call(`${path}/proof`, { method: "POST", store: true, body: { email, transaction_id: txn, screenshot: `data:image/png;base64,${png}` } }))
check(momo.status === "submitted" && /within 1 hour|by 9:30 am/.test(momo.message), `"I have made payment": ${momo.message}`)
check((await refused(() => call(`${path}/proof`, { method: "POST", store: true, body: { email, transaction_id: txn, screenshot: png } }))).status === 409, "proof cannot be sent twice")

check((await refused(() => pay(early))).status === 400, "still one at a time after the proof was sent, until staff decide")

const other = { email: "momo-smoke-3@example.test", phone: "0200000003" }
const second = await momoOrder(10, other) // the last pieces: staff are told
const reuse = await refused(() => call(`/store/momo/${second.id}/proof`, { method: "POST", store: true, body: { email: other.email, transaction_id: txn, screenshot: png } }))
check(reuse.status === 409 && /already used/.test(reuse.data?.message), "the same transaction ID for another order is refused")

const { momo_payments } = await call("/admin/momo?status=submitted", { token })
const row = momo_payments.find((r) => r.order_id === order.id)
check(row && row.transaction_id === txn && row.has_proof && !("proof" in row), "staff see it to check, without the picture in the list")
const picture = await call(`/admin/momo/${row.id}/proof`, { token, raw: true })
check(picture.ok && picture.headers.get("content-type") === "image/png", "staff open the screenshot")
check(!(await call(`/admin/momo/${row.id}/proof`, { raw: true })).ok, "the screenshot needs a staff sign-in")
await call(`/admin/momo/${row.id}/confirm`, { method: "POST", token, body: {} })
const { order: paid } = await call(`/admin/orders/${order.id}?fields=id,payment_collections.payments.captured_at,payment_collections.payments.data`, { token })
check(!!paid.payment_collections[0].payments[0].captured_at, "confirmed: the payment is captured")
check(paid.payment_collections[0].payments[0].data?.reference === txn, "the MoMo transaction ID is the payment's reference, for the Bridge")
;({ momo } = await call(`${path}?email=${encodeURIComponent(email)}`, { store: true }))
check(momo.status === "confirmed", `the shop shows: ${momo.message}`)

// The second order never got proof: its hold runs out and the job cancels it. Its record is taken away
// first, as if the server had stopped before making it: it is made again, from the order's own time.
sql(`delete from momo_payment where order_id = '${second.id}'`)
sql(`update "order" set created_at = created_at - interval '16 minutes' where id = '${second.id}'`)
let status = ""
for (let i = 0; i < 50 && status !== "expired"; i++) {
  await new Promise((r) => setTimeout(r, 2000))
  status = sql(`select status from momo_payment where order_id = '${second.id}'`)
}
check(status === "expired", "a hold that ran out is expired by the job")
const { order: gone } = await call(`/admin/orders/${second.id}?fields=id,status`, { token })
check(gone.status === "canceled", "and its order cancelled")
const freed = await level()
check(freed.reserved_quantity === 3, `its stock freed: reserved ${freed.reserved_quantity} (the confirmed order's 3)`)

// Staff can also press Medusa's own "Capture payment" on the order, before any proof arrives. That order
// is paid: when its hold runs out it is kept, never cancelled and refunded, and it can't be rejected.
const third = await momoOrder(1)
check(true, "after staff confirmed the first order, this person can order again")
const { order: held } = await call(`/admin/orders/${third.id}?fields=id,payment_collections.payments.id`, { token })
await call(`/admin/payments/${held.payment_collections[0].payments[0].id}/capture`, { method: "POST", token, body: {} })
// The hold's record is made just after the order is placed; reading the waiting screen makes sure it is there.
await call(`/store/momo/${third.id}?email=${encodeURIComponent(email)}`, { store: true })
const thirdRecord = sql(`select id from momo_payment where order_id = '${third.id}'`)
const rejected = await refused(() => call(`/admin/momo/${thirdRecord}/reject`, { method: "POST", token, body: { reason: "Smoke test" } }))
check(rejected.status === 400 && /already captured/.test(rejected.data?.message), `a captured payment can't be rejected (${rejected.status})`)
sql(`update momo_payment set status = 'awaiting_payment', expires_at = now() - interval '1 second' where order_id = '${third.id}'`)
status = ""
for (let i = 0; i < 50 && !["confirmed", "expired"].includes(status); i++) {
  await new Promise((r) => setTimeout(r, 2000))
  status = sql(`select status from momo_payment where order_id = '${third.id}'`)
}
check(status === "confirmed", `captured on the order itself: the shop shows confirmed (${status})`)
const { order: kept } = await call(`/admin/orders/${third.id}?fields=id,status`, { token })
check(kept.status !== "canceled", "and the job does not cancel it")
await call(`/admin/orders/${third.id}/cancel`, { method: "POST", token }).catch(() => {})

// Two requests at the same moment (CM-056): one transaction ID is taken for one order only, and one
// payment gets one decision. Several rounds, so that timing differs.
const answer = (request) => request.then(() => 200, (e) => e.status)
for (let round = 1; round <= 3; round++) {
  const people = [1, 2].map((n) => ({ email: `momo-smoke-${round}${n}@example.test`, phone: `02000001${round}${n}` }))
  const orders = [await momoOrder(1, people[0]), await momoOrder(1, people[1])]
  const id = `SAME${Date.now()}`
  const sent = await Promise.all(orders.map((o, i) => answer(call(`/store/momo/${o.id}/proof`, { method: "POST", store: true, body: { email: people[i].email, transaction_id: id, screenshot: png } }))))
  check([...sent].sort().join() === "200,409", `round ${round}: one transaction ID sent for two orders at once is taken for one (${sent})`)
  const taken = orders[sent.indexOf(200)]
  const record = sql(`select id from momo_payment where order_id = '${taken.id}'`)
  const decided = await Promise.all(["confirm", "reject"].map((what) => answer(call(`/admin/momo/${record}/${what}`, { method: "POST", token, body: { reason: "Smoke test" } }))))
  check([...decided].sort().join() === "200,409", `round ${round}: confirmed and rejected at once, one counts (${decided})`)
  const { order: after } = await call(`/admin/orders/${taken.id}?fields=id,status,payment_collections.payments.captured_at`, { token })
  const captured = !!after.payment_collections[0].payments[0].captured_at
  check(decided[0] === 200 ? captured && after.status !== "canceled" : !captured && after.status === "canceled", `round ${round}: and the order agrees (${after.status}, ${captured ? "paid" : "not paid"})`)
  for (const o of orders) await call(`/admin/orders/${o.id}/cancel`, { method: "POST", token }).catch(() => {})
}

// Medusa's own Capture button takes its turn too.
for (const [round, wait] of [0, 60, 120].entries()) {
  const who = { email: `momo-smoke-own-${round}@example.test`, phone: `020000020${round}` }
  const own = await momoOrder(1, who)
  await call(`/store/momo/${own.id}/proof`, { method: "POST", store: true, body: { email: who.email, transaction_id: `OWN${Date.now()}`, screenshot: png } })
  const record = sql(`select id from momo_payment where order_id = '${own.id}'`)
  const { order: before } = await call(`/admin/orders/${own.id}?fields=id,payment_collections.payments.id`, { token })
  const both = await Promise.all([
    answer(call(`/admin/momo/${record}/reject`, { method: "POST", token, body: { reason: "Smoke test" } })),
    new Promise((r) => setTimeout(r, wait)).then(() => answer(call(`/admin/payments/${before.payment_collections[0].payments[0].id}/capture`, { method: "POST", token, body: {} }))),
  ])
  const { order: after } = await call(`/admin/orders/${own.id}?fields=id,status,payment_collections.payments.captured_at`, { token })
  const captured = !!after.payment_collections[0].payments[0].captured_at
  check(both.filter((code) => code === 200).length === 1 && captured === (after.status !== "canceled"), `rejected, and captured on the order ${wait} ms later: one counts (${both}, ${after.status}, ${captured ? "paid" : "not paid"})`)
  await call(`/admin/orders/${own.id}/cancel`, { method: "POST", token }).catch(() => {})
}

await call(`/admin/orders/${order.id}/cancel`, { method: "POST", token }).catch(() => {})
await call(`/admin/products/${product.id}`, { method: "DELETE", token })
console.log("smoke momo passed")
