// Each shop's key reaches only that shop's baskets and orders (src/lib/shop-scope.ts), on a NON-production server.
// Makes a basket and orders in the Matlao shop, then asks for them with the CETECH shop's key: every
// answer must be the same as for an id that does not exist. Every check runs; it fails at the end.
//   MEDUSA_URL=... MEDUSA_PUBLISHABLE_KEY=<Matlao's> OTHER_PUBLISHABLE_KEY=<the CETECH shop's> \
//   MEDUSA_ADMIN_EMAIL=... MEDUSA_ADMIN_PASSWORD=... SHOP_ID=... SHOP_KEY_FILE=... node scripts/smoke-shop-scope.mjs
// SHOP_ID and SHOP_KEY_FILE as for scripts/smoke-sign-in.mjs.
import { createPrivateKey, randomUUID, sign } from "node:crypto"
import { readFileSync } from "node:fs"

const base = process.env.MEDUSA_URL ?? "http://localhost:9000"
const own = process.env.MEDUSA_PUBLISHABLE_KEY, other = process.env.OTHER_PUBLISHABLE_KEY, shop = process.env.SHOP_ID
if (!own || !other || !shop || !process.env.SHOP_KEY_FILE) throw new Error("MEDUSA_PUBLISHABLE_KEY, OTHER_PUBLISHABLE_KEY, SHOP_ID and SHOP_KEY_FILE are needed")
if (process.env.MEDUSA_ENV === "production") throw new Error("Refusing to run on production (MEDUSA_ENV=production): it makes test orders")

let failed = 0
const check = (cond, msg) => { if (!cond) failed++; console.log((cond ? "ok  " : "FAILED: ") + msg) }
async function ask(key, path, { method = "GET", body, token } = {}) {
  const headers = { "content-type": "application/json", ...(key ? { "x-publishable-api-key": key } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) }
  const res = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined })
  const text = await res.text()
  let data = {}
  try { data = text ? JSON.parse(text) : {} } catch { /* not JSON */ }
  return { status: res.status, data, text }
}
async function call(key, path, options) {
  const r = await ask(key, path, options)
  if (r.status >= 300) throw new Error(`${options?.method ?? "GET"} ${path} -> ${r.status} ${r.text.slice(0, 300)}`)
  return r.data
}
const post = (key, path, body = {}, token) => call(key, path, { method: "POST", body, token })

const { token: admin } = await post(null, "/auth/user/emailpass", { email: process.env.MEDUSA_ADMIN_EMAIL, password: process.env.MEDUSA_ADMIN_PASSWORD })
const channelOf = async (name) => (await call(null, `/admin/sales-channels?name=${encodeURIComponent(name)}`, { token: admin })).sales_channels[0]
const matlao = await channelOf("Matlao shop"), cetech = await channelOf("CETECH Next.js shop")
const { shipping_profiles: [profile] } = await call(null, "/admin/shipping-profiles?type=default", { token: admin })
const { regions: [region] } = await call(own, "/store/regions")
const run = Date.now(), email = `scope-${run}@example.test`
const { product } = await post(null, "/admin/products", {
  title: "Shop scope test (not for sale)", handle: `scope-${run}`, status: "published", options: [{ title: "Size", values: ["One"] }],
  variants: [{ title: "One", options: { Size: "One" }, manage_inventory: false, prices: [{ currency_code: "ghs", amount: 100 }] }],
  shipping_profile_id: profile.id, sales_channels: [{ id: matlao.id }, { id: cetech.id }], metadata: { smoke_test: true, company: "cb" },
}, admin)
const variant_id = product.variants[0].id
const place = { first_name: "Scope", last_name: "Test", address_1: "1 Test Road", city: "Accra", country_code: "gh", phone: `020${String(run).slice(-7)}` }

// One customer, signed in through a shop; Medusa keeps one customer for all the shops.
const part = (x) => Buffer.from(JSON.stringify(x)).toString("base64url")
const person = randomUUID(), shopKey = createPrivateKey(readFileSync(process.env.SHOP_KEY_FILE))
async function signIn() {
  const at = Math.floor(Date.now() / 1000)
  const text = `${part({ alg: "ES256", kid: shop, typ: "JWT" })}.${part({ iss: shop, aud: "medusa-customer", sub: person, iat: at, exp: at + 60, jti: randomUUID() })}`
  return (await post(null, "/auth/customer/shop", { note: `${text}.${sign("sha256", Buffer.from(text), { key: shopKey, dsaEncoding: "ieee-p1363" }).toString("base64url")}` })).token
}
await post(own, "/store/customers", { email, first_name: "Scope" }, await signIn())
const token = await signIn()

async function basket(key, provider = "pp_system_default", signedIn = true) {
  const { cart } = await post(key, "/store/carts", { region_id: region.id, email, items: [{ variant_id, quantity: 1 }] })
  if (signedIn) await post(key, `/store/carts/${cart.id}/customer`, {}, token)
  await post(key, `/store/carts/${cart.id}`, { email, shipping_address: { ...place, address_1: key === own ? "1 Test Road, Matlao" : "2 Test Road" }, billing_address: place })
  const { cart: { shipping_address: { id: address } } } = await call(key, `/store/carts/${cart.id}`)
  const { shipping_options } = await call(key, `/store/shipping-options?cart_id=${cart.id}`)
  const option = shipping_options.find((o) => o.amount === 0)
  await post(key, `/store/carts/${cart.id}/shipping-methods`, { option_id: option.id })
  const { payment_collection } = await post(key, "/store/payment-collections", { cart_id: cart.id })
  const { payment_collection: paying } = await post(key, `/store/payment-collections/${payment_collection.id}/payment-sessions`, { provider_id: provider })
  return { cart, address, line: cart.items[0].id, option: option.id, collection: payment_collection.id, session: paying.payment_sessions[0].id }
}
const order = async (key, ...how) => (await post(key, `/store/carts/${(await basket(key, ...how)).cart.id}/complete`)).order
const b = await basket(own), sold = await order(own), momo = await order(own, "pp_momo_momo", false), here = await order(other)
const before = (await call(null, `/admin/orders/${sold.id}?fields=id,updated_at,status`, { token: admin })).order
const cartNow = async () => JSON.stringify((await call(own, `/store/carts/${b.cart.id}`)).cart)
const cartBefore = await cartNow()

// What the other shop's key must not reach. {id} stands for the Matlao shop's id, then for one nobody has.
const cart = (tail = "", method = "GET", body) => [`cart ${method} ${tail || "/"}`, b.cart.id, "cart_nobody", (id) => [`/store/carts/${id}${tail}`, { method, body }]]
const ord = (tail = "", method = "GET", body) => [`order ${method} ${tail || "/"}`, sold.id, "order_nobody", (id) => [`/store/orders/${id}${tail}`, { method, body }]]
const pay = (tail, body) => [`payment ${tail}`, b.collection, "pay_col_nobody", (id) => [`/store/payment-collections/${id}${tail}`, { method: "POST", body }]]
const mm = (tail, method, body) => [`momo ${method} ${tail || "/"}`, momo.id, "order_nobody", (id) => [`/store/momo/${id}${tail}`, { method, body }]]
const tries = [
  cart(), cart("?fields=id,email,*shipping_address"), cart("/tax-split"), cart("", "POST", { metadata: { taken: "yes" } }),
  cart("/line-items", "POST", { variant_id, quantity: 1 }), cart(`/line-items/${b.line}`, "POST", { quantity: 5 }),
  cart("/promotions", "POST", { promo_codes: ["X"] }), cart("/promotions", "DELETE", { promo_codes: ["X"] }), cart("/taxes", "POST", {}),
  cart("/shipping-methods", "POST", { option_id: b.option }), cart("/customer", "POST", {}),
  ["delivery choices", b.cart.id, "cart_nobody", (id) => [`/store/shipping-options?cart_id=${id}`, {}]],
  ["delivery price", b.cart.id, "cart_nobody", (id) => [`/store/shipping-options/${b.option}/calculate`, { method: "POST", body: { cart_id: id } }]],
  ["start paying", b.cart.id, "cart_nobody", (id) => ["/store/payment-collections", { method: "POST", body: { cart_id: id } }]],
  pay(`/payment-sessions/${b.session}`, { client_data: { a: 1 } }), pay("/payment-sessions", { provider_id: "pp_system_default" }),
  ord(), ord("?fields=id,email,*shipping_address"), ord("/tax-split"), ord("/transfer/accept", "POST", { token: "x" }), ord("/transfer/decline", "POST", { token: "x" }), ord("/transfer/cancel", "POST", {}),
  mm(`?email=${encodeURIComponent(email)}`, "GET"), mm("/extend", "POST", { email }), mm("/proof", "POST", { email, transaction_id: "ABC123456", screenshot: "x" }),
  cart(`/line-items/${b.line}`, "DELETE"), cart("/complete", "POST", {}),
]
for (const [what, id, nobody, make] of tries) {
  const [path, options] = make(id), [noPath, noOptions] = make(nobody)
  const got = await ask(other, path, { ...options, token }), none = await ask(other, noPath, { ...noOptions, token })
  const same = got.status === none.status && got.text.replaceAll(id, "ID") === none.text.replaceAll(nobody, "ID")
  check(got.status === 404 && same, `${what}: another shop's is not found, the same as one nobody has (${got.status}, ${none.status}${got.status === 404 && !same ? `: ${got.text} / ${none.text}` : ""})`)
}
check((await cartNow()) === cartBefore, "the basket is as it was")
const after = (await call(null, `/admin/orders/${sold.id}?fields=id,updated_at,status`, { token: admin })).order
check(JSON.stringify(after) === JSON.stringify(before), "the order is as it was")

const back = { method: "POST", token, body: { order_id: sold.id, items: [{ id: sold.items[0].id, quantity: 1 }], return_shipping: { option_id: b.option } } }
for (const [whose, key] of [["another shop's key", other], ["the shop's own key", own]]) check((await ask(key, "/store/returns", back)).status === 400, `no return can be opened with ${whose}`)
check((await call(null, `/admin/returns?order_id=${sold.id}`, { token: admin })).returns.length === 0, "and the order has none")
// The signed-in customer's own list, and lists reached through other records.
const ids = (data) => (data.orders ?? []).map((o) => o.id)
const mineThere = await call(other, "/store/orders", { token })
check(ids(mineThere).join() === here.id && mineThere.count === 1, `the customer's list holds this shop's orders only (${mineThere.count})`)
const mineHere = await call(own, "/store/orders", { token })
check(ids(mineHere).includes(sold.id) && !ids(mineHere).includes(here.id), "and in the other shop, that shop's only")
check(ids(await call(other, `/store/orders?id=${sold.id}`, { token })).length === 0, "asking the list for another shop's order finds nothing")
for (const more of [`$or[0][id]=${sold.id}`, `$and[0][id]=${sold.id}`, `sales_channel_id=${matlao.id}`]) {
  const r = await ask(other, `/store/orders?${more}`, { token })
  check(!r.text.includes(sold.id), `nor with ${more.split("=")[0]} (${r.status})`)
}
const hers = await basket(other)
// Another shop's records named through this shop's own basket and payment.
for (const [what, path, options] of [
  ["a line", `/store/carts/${hers.cart.id}/line-items/${b.line}`, { method: "POST", body: { quantity: 7 } }],
  ["a line, to remove", `/store/carts/${hers.cart.id}/line-items/${b.line}`, { method: "DELETE" }],
  ["a payment", `/store/payment-collections/${hers.collection}/payment-sessions/${b.session}`, { method: "POST", body: { client_data: { a: 1 } } }],
  ["an address", `/store/carts/${hers.cart.id}`, { method: "POST", body: { shipping_address: { id: b.address, city: "Changed" } } }],
  ["an address, for a new basket", "/store/carts", { method: "POST", body: { region_id: region.id, shipping_address: b.address } }],
]) {
  const r = await ask(other, path, options)
  check([404, 400].includes(r.status) && !r.text.includes("1 Test Road, Matlao") && (await cartNow()) === cartBefore, `${what} of another shop's basket can't be used from this shop's own (${r.status})`)
}
const secrets = [sold.id, momo.id, b.cart.id]
for (const path of [
  `/store/customers/me?fields=id,*orders`, `/store/customers/me?fields=orders.id,orders.email`, `/store/customers/me?fields=*carts`,
  `/store/orders/${here.id}?fields=id,customer.orders.id`, `/store/orders/${here.id}?fields=id,*customer.orders`, `/store/orders?fields=id,customer.orders.id`,
  `/store/orders/${here.id}?fields=id,sales_channel.orders.id`, `/store/products?fields=id,sales_channels.orders.id`, `/store/products?fields=id,*sales_channels.carts`,
  `/store/products/${product.id}?fields=id,sales_channels.orders.id,sales_channels.carts.id`, `/store/product-variants?fields=id,product.sales_channels.orders.id`,
  `/store/orders/${here.id}?fields=id,*cart.customer.orders`, `/store/carts/${hers.cart.id}?fields=id,customer.orders.id`, `/store/carts/${hers.cart.id}?fields=id,*customer.orders,*customer.carts`,
  `/store/regions?fields=id,*orders,*carts`, `/store/collections?fields=id,products.sales_channels.orders.id`, `/store/shipping-options?cart_id=${hers.cart.id}&fields=id,*carts`,
]) {
  const r = await ask(other, path, { token })
  check(!secrets.some((s) => r.text.includes(s)), `nothing of another shop's in ${path.replace(/(order|prod|cart)_\w{20,}/g, "ID")} (${r.status})`)
}

for (const [path, options] of [["/store/customers/me/addresses?fields=id,*orders", { method: "POST", body: place }], ["ID", { method: "POST", body: { city: "Tema" } }], ["ID", { method: "DELETE" }]]) {
  const mine = (await call(other, "/store/customers/me/addresses", { token })).addresses[0]?.id
  const r = await ask(other, path === "ID" ? `/store/customers/me/addresses/${mine}?fields=id,*orders` : path, { ...options, token })
  check(r.status === 200 && !r.text.includes(sold.id) && !r.text.includes("sales_channel_id"), `nothing of another shop's after ${options.method} of an address (${r.status})`)
}
check((await ask(own, `/store/payment-collections/${b.collection}/payment-sessions/${b.session}`, { method: "POST", body: { client_data: { a: 1 } } })).status === 400, "a started payment is not changed")

// The shop itself still can.
const again = await ask(own, `/store/carts/${b.cart.id}`, { method: "POST", body: { shipping_address: { id: b.address, city: "Tema" } } })
check(again.status === 200 && again.data.cart.shipping_address.city === "Tema", "the shop changes its own basket's address by id")
check((await ask(own, `/store/orders/${sold.id}`)).status === 200, "the shop reads its own order")
check((await ask(own, `/store/momo/${momo.id}?email=${encodeURIComponent(email)}`)).status === 200, "and its own MoMo payment")
check((await post(own, `/store/carts/${b.cart.id}/complete`)).type === "order", "and completes its own basket")
if (failed) { console.error(`${failed} checks failed`); process.exit(1) }
console.log("Each shop's key reaches only that shop's baskets and orders.")
