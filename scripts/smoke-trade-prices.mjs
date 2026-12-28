// Trade prices for a customer group, from the product page to the order (CM-052, issue 64), on a
// NON-production server. Makes test products, two customers, groups, price lists and orders in the Matlao
// shop, compares what /store/quantity-prices shows with what the basket charges, then changes prices
// under an old basket. The groups and prices are made up: they are nobody's agreed terms. Usage:
//   MEDUSA_URL=... MEDUSA_PUBLISHABLE_KEY=<Matlao's> OTHER_PUBLISHABLE_KEY=<the CETECH shop's> \
//   MEDUSA_ADMIN_EMAIL=... MEDUSA_ADMIN_PASSWORD=... SHOP_ID=... SHOP_KEY_FILE=... node scripts/smoke-trade-prices.mjs
// SHOP_ID and SHOP_KEY_FILE as for scripts/smoke-sign-in.mjs. With psql and DATABASE_URL it also cancels a payment.
import { execFileSync } from "node:child_process"
import { createPrivateKey, randomUUID, sign } from "node:crypto"
import { readFileSync } from "node:fs"

const base = process.env.MEDUSA_URL ?? "http://localhost:9000"
const own = process.env.MEDUSA_PUBLISHABLE_KEY, other = process.env.OTHER_PUBLISHABLE_KEY, shop = process.env.SHOP_ID
if (process.env.MEDUSA_ENV === "production") throw new Error("Refusing to run on production (MEDUSA_ENV=production): it makes test prices and orders")
if (/matlao\.com/.test(base) && !/staging/.test(base)) throw new Error("Refusing to run against production")
if (!own || !other || !shop || !process.env.SHOP_KEY_FILE || !process.env.DATABASE_URL) throw new Error("MEDUSA_PUBLISHABLE_KEY, OTHER_PUBLISHABLE_KEY, SHOP_ID, SHOP_KEY_FILE and DATABASE_URL are needed")

const check = (cond, msg) => { if (!cond) throw new Error("FAILED: " + msg); console.log("ok  " + msg) }
async function ask(path, { method, body, token, key = own } = {}) {
  const headers = { "content-type": "application/json", ...(path.startsWith("/store") ? { "x-publishable-api-key": key } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) }
  const res = await fetch(base + path, { method: method ?? (body ? "POST" : "GET"), headers, body: body ? JSON.stringify(body) : undefined })
  const text = await res.text()
  let data = {}
  try { data = text ? JSON.parse(text) : {} } catch { /* not JSON */ }
  return { status: res.status, data, text }
}
async function call(path, options) {
  const { status, data, text } = await ask(path, options)
  if (status >= 300) throw new Error(`${path} -> ${status} ${text.slice(0, 300)}`)
  return data
}

const sql = (query) => execFileSync("psql", [process.env.DATABASE_URL, "-v", "ON_ERROR_STOP=1", "-qAtc", query], { encoding: "utf8" })

const { token: admin } = await call("/auth/user/emailpass", { body: { email: process.env.MEDUSA_ADMIN_EMAIL, password: process.env.MEDUSA_ADMIN_PASSWORD } })
const staff = (path, body, method) => call(path, { body, method, token: admin })
const channelOf = async (name) => (await staff(`/admin/sales-channels?name=${encodeURIComponent(name)}`)).sales_channels[0]
const matlao = await channelOf("Matlao shop"), cetech = await channelOf("CETECH Next.js shop")
const { shipping_profiles: [profile] } = await staff("/admin/shipping-profiles?type=default")
const region = (await call("/store/regions")).regions.find((r) => r.currency_code === "ghs")
const run = Date.now(), email = (name) => `${name}-${run}@example.test`

const ghs = (amount, min_quantity, max_quantity) => ({ currency_code: "ghs", amount, ...(min_quantity ? { min_quantity } : {}), ...(max_quantity ? { max_quantity } : {}) })
async function product(name, prices, channels) {
  const { product } = await staff("/admin/products", {
    title: `Trade price test, ${name} (not for sale)`, handle: `trade-${name}-${run}`, status: "published", options: [{ title: "Size", values: ["One"] }],
    variants: [{ title: "One", options: { Size: "One" }, manage_inventory: false, prices }],
    shipping_profile_id: profile.id, sales_channels: channels.map((c) => ({ id: c.id })), metadata: { smoke_test: true, company: "cb" },
  })
  return { id: product.id, variant: product.variants[0].id }
}
const plain = await product("plain", [ghs(100), ghs(95, 20)], [matlao])
const onSale = await product("on-sale", [ghs(100)], [matlao, cetech])
const elsewhere = await product("elsewhere", [ghs(100)], [cetech])
const priceNow = (p, prices) => staff(`/admin/products/${p.id}/variants/${p.variant}`, { prices })

// Two customers, signed in through a shop.
const part = (x) => Buffer.from(JSON.stringify(x)).toString("base64url")
const shopKey = createPrivateKey(readFileSync(process.env.SHOP_KEY_FILE))
async function signIn(person) {
  const at = Math.floor(Date.now() / 1000)
  const text = `${part({ alg: "ES256", kid: shop, typ: "JWT" })}.${part({ iss: shop, aud: "medusa-customer", sub: person, iat: at, exp: at + 60, jti: randomUUID() })}`
  return (await call("/auth/customer/shop", { body: { note: `${text}.${sign("sha256", Buffer.from(text), { key: shopKey, dsaEncoding: "ieee-p1363" }).toString("base64url")}` } })).token
}
async function customer(name) {
  const person = randomUUID()
  const { customer: { id } } = await call("/store/customers", { token: await signIn(person), body: { email: email(name) } })
  return { id, token: await signIn(person) }
}
const trader = await customer("trader"), neighbour = await customer("neighbour"), guest = { token: undefined }

// The trader's group with its list; a second group, whose steps nobody here may see; a sale for one shop.
const group = async (name, members) => {
  const { customer_group: { id } } = await staff("/admin/customer-groups", { name: `${name} ${run}`, metadata: { internal: "secret-note" } })
  await staff(`/admin/customer-groups/${id}/customers`, { add: members })
  return id
}
const list = async (type, rules, prices) => (await staff("/admin/price-lists", {
  title: `Secret list ${run}`, description: "Made by a test", status: "active", type, rules,
  prices: prices.flatMap(([p, ...all]) => all.map((price) => ({ ...price, variant_id: p.variant }))),
})).price_list.id
const trade = await group("Installers", [trader.id]), rivals = await group("Rivals", [])
const lists = [
  await list("override", { "customer.groups.id": [trade] }, [[plain, ghs(90), ghs(80, 10), ghs(70, 50)], [onSale, ghs(90), ghs(80, 10), ghs(70, 50)], [elsewhere, ghs(90)]]),
  await list("override", { "customer.groups.id": [rivals] }, [[plain, ghs(60), ghs(50, 33)]]),
  await list("sale", { sales_channel_id: [matlao.id] }, [[onSale, ghs(85)]]),
]

// What the shop shows, and what the basket charges.
const shown = (who, ids, key) => ask(`/store/quantity-prices?region_id=${region.id}&ids=${ids}`, { token: who.token, key })
const words = (steps) => steps.map((s) => `${s.min_quantity}-${s.max_quantity ?? ""}: ${s.amount}`).join(", ")
const AMOUNTS = [1, 9, 10, 19, 20, 33, 49, 50, 60]
async function charged(who, p, amounts, key) {
  // The first amount in a basket made in one step, the others by changing its line.
  const { cart } = await call("/store/carts", { token: who.token, key, body: { region_id: region.id, items: [{ variant_id: p.variant, quantity: amounts[0] }] } })
  const prices = [cart.items[0].unit_price]
  for (const quantity of amounts.slice(1)) prices.push((await call(`/store/carts/${cart.id}/line-items/${cart.items[0].id}`, { token: who.token, key, body: { quantity } })).cart.items[0].unit_price)
  return prices
}
for (const [name, who, p, expected] of [
  ["the trader", trader, plain, "1-9: 90, 10-49: 80, 50-: 70"],
  ["another customer", neighbour, plain, "1-19: 100, 20-: 95"],
  ["a guest", guest, plain, "1-19: 100, 20-: 95"],
  ["the trader, during a sale", trader, onSale, "1-9: 85, 10-49: 80, 50-: 70"],
  ["a guest, during a sale", guest, onSale, "1-: 85"],
]) {
  const { status, data, text } = await shown(who, p.id)
  const steps = data.products?.[0]?.variants[0].prices ?? []
  check(status === 200 && data.currency_code === "ghs" && words(steps) === expected, `${name} sees ${words(steps)} (${status})`)
  const prices = await charged(who, p, AMOUNTS)
  const promised = AMOUNTS.map((n) => steps.find((s) => n >= s.min_quantity && n <= (s.max_quantity ?? Infinity))?.amount)
  check(prices.join() === promised.join(), `and the basket charges it at ${AMOUNTS.join(", ")} pieces: ${prices.join(", ")}`)
  check(!/cusgroup_|plist_|price_|Secret|secret|Installers|Rivals/.test(text.replaceAll('"prices"', "")), "with no group, list or note in the answer")
}

// Each shop for itself.
let answer = await shown(trader, `${plain.id},${onSale.id},${elsewhere.id},prod_nobody`)
check(answer.data.products.map((p) => p.id).join() === [plain.id, onSale.id].join(), "another shop's product is left out, the same as one that doesn't exist")
answer = await shown(trader, `${plain.id},${onSale.id}`, other)
check(answer.data.products.length === 1 && words(answer.data.products[0].variants[0].prices) === "1-9: 90, 10-49: 80, 50-: 70", "with another shop's key: nothing of this shop's product, and not this shop's sale")
check((await charged(trader, onSale, [1, 10], other)).join() === "90,80", "and that shop's basket charges the same")
await staff(`/admin/products/${elsewhere.id}`, { status: "draft" })
check((await shown(trader, elsewhere.id, other)).data.products.length === 0, "a product taken back to a draft is not shown")
for (const [why, query] of [["no product", `region_id=${region.id}`], ["21 products", `region_id=${region.id}&ids=${Array.from({ length: 21 }, (_, i) => `prod_${i}`)}`], ["no region", `ids=${plain.id}`], ["an unknown region", `region_id=reg_nobody&ids=${plain.id}`]]) {
  check((await ask(`/store/quantity-prices?${query}`)).status === 400, `${why}: 400`)
}
check((await ask(`/store/quantity-prices?region_id=${region.id}&ids=${plain.id}`, { key: "pk_wrong" })).status === 400, "a wrong key gets nothing")

// Groups by name.
const groups = (who) => ask("/store/customers/me/groups", { token: who.token })
answer = await groups(trader)
check(answer.text === JSON.stringify({ groups: [{ name: `Installers ${run}` }] }), `the trader reads the group's name and nothing else: ${answer.text}`)
check((await groups(neighbour)).text === '{"groups":[]}', "a customer without a group: an empty list")
check((await groups(guest)).status === 401, "a guest: 401")

// Old baskets.
const orders = []
async function ready(who, p, quantity) {
  const { cart: { id } } = await call("/store/carts", { token: who.token, body: { region_id: region.id, email: email("buyer"), items: [{ variant_id: p.variant, quantity }], shipping_address: { first_name: "Smoke", last_name: "Test", address_1: "1 Test Road", city: "Accra", country_code: "gh", phone: "0200000000" } } })
  const { shipping_options } = await call(`/store/shipping-options?cart_id=${id}`)
  await call(`/store/carts/${id}/shipping-methods`, { body: { option_id: shipping_options.find((o) => o.amount === 0).id } })
  return id
}
const cartNow = async (id) => (await call(`/store/carts/${id}?fields=id,total,updated_at,*items,*items.tax_lines,*shipping_methods`)).cart
async function startPaying(id) {
  const { payment_collection } = await call("/store/payment-collections", { body: { cart_id: id } })
  return ask(`/store/payment-collections/${payment_collection.id}/payment-sessions`, { body: { provider_id: "pp_system_default" } })
}
async function ordered(id, total, why) {
  const done = await call(`/store/carts/${id}/complete`, { body: {} })
  if (done.type === "order") orders.push(done.order.id)
  check(done.type === "order" && Number(done.order.total) === total, `${why}: ${done.type === "order" ? `an order of GHS ${done.order.total}` : `no order, ${done.error?.message}`}`)
}
async function refusedOnce(id, total, why) {
  const refused = await startPaying(id)
  check(refused.status === 400 && refused.data.code === "total_changed" && /The price of an item in this basket has changed/.test(refused.text), `${why}: refused once: ${refused.status} ${refused.data.message}`)
  check(Number((await cartNow(id)).total) === total, `the basket then shows GHS ${total}`)
  const { status, data } = await startPaying(id)
  check(status === 200 && Number(data.payment_collection.amount) === total, `and the payment starts for GHS ${data.payment_collection?.amount} (${status})`)
}

const same = await ready(trader, plain, 10)
const before = JSON.stringify(await cartNow(same))
check((await startPaying(same)).status === 200, "a basket whose prices still hold starts paying at once")
check(JSON.stringify(await cartNow(same)) === before, "and nothing in it was written again")

const old = await ready(trader, plain, 10), paying = await ready(trader, plain, 10)
check(Number((await cartNow(old)).total) === 800 && (await startPaying(paying)).status === 200, "two old baskets of GHS 800, one of them being paid")
await staff(`/admin/customer-groups/${trade}/customers`, { remove: [trader.id] })
check(words((await shown(trader, plain.id)).data.products[0].variants[0].prices) === "1-19: 100, 20-: 95", "taken out of the group, the customer sees the public price")
check((await groups(trader)).data.groups.length === 0, "and is in no group")
await ordered(paying, 800, "the basket that was being paid keeps its price")
await refusedOnce(old, 1000, "the old basket")
await ordered(old, 1000, "at the public price")
await refusedOnce(same, 1000, "a payment started earlier and started again")

const ordinary = await ready(guest, plain, 2), paidFor = await ready(guest, plain, 2)
check((await startPaying(paidFor)).status === 200, "a guest is paying GHS 200")
await priceNow(plain, [ghs(110)])
await refusedOnce(ordinary, 220, "a price that ERPNext changed meanwhile")
await ordered(ordinary, 220, "at the new price")
await ordered(paidFor, 200, "the guest who was paying keeps the price")

// A delivery choice that staff switch off while a basket is open (Medusa itself notices only after the customer has paid).
const undelivered = await ready(guest, plain, 1), half = await ready(guest, plain, 1)
const { shipping_methods: [{ shipping_option_id: choice }] } = await cartNow(undelivered)
const { promotion } = await staff("/admin/promotions", { code: `TRADE${run}`, type: "standard", status: "active", is_automatic: false, application_method: { type: "percentage", target_type: "items", allocation: "across", value: 10, currency_code: "ghs" } })
await call(`/store/carts/${undelivered}/promotions`, { body: { promo_codes: [promotion.code] } })
const offered = async (value) => staff(`/admin/shipping-options/${choice}`, { rules: (await staff(`/admin/shipping-options/${choice}?fields=*rules`)).shipping_option.rules.map(({ id, attribute, operator, value: old }) => ({ id, attribute, operator, value: attribute === "enabled_in_store" ? value : old })) })
await offered("false")
try {
  const left = await startPaying(undelivered)
  check(left.status === 400 && left.data.code === "no_delivery", `its delivery was switched off: ${left.status} ${left.data.message}`)
  check((await startPaying(undelivered)).data.code === "no_delivery", "and again, until the customer chooses another")
} finally { await offered("true") }
await call(`/store/carts/${undelivered}/shipping-methods`, { body: { option_id: choice } })
check((await startPaying(undelivered)).status === 200, "with a delivery choice the payment starts")
await staff(`/admin/promotions/${promotion.id}`, undefined, "DELETE")

// A payment that was cancelled without an order: the next one is a new payment, at today's price.
{
  const { data } = await startPaying(half)
  sql(`update payment_session set status = 'captured' where payment_collection_id = '${data.payment_collection.id}' and deleted_at is null;
    insert into payment (id, amount, raw_amount, currency_code, provider_id, payment_collection_id, payment_session_id, canceled_at)
      select 'pay_smoke_${run}', amount, raw_amount, currency_code, provider_id, payment_collection_id, id, now() from payment_session where payment_collection_id = '${data.payment_collection.id}' and deleted_at is null`)
  await priceNow(plain, [ghs(120)])
  await refusedOnce(half, 120, "a basket whose first payment was cancelled")
}

const noPrice = await ready(guest, plain, 1)
await priceNow(plain, [])
const refused = await startPaying(noPrice)
check(refused.status === 400 && refused.data.code === "no_price", `a product without a price: ${refused.data.message}`)
check(JSON.stringify((await shown(guest, plain.id)).data.products[0].variants[0].prices) === "[]", "and it shows no steps")

for (const id of orders) await staff(`/admin/orders/${id}/cancel`, {})
for (const id of lists) await staff(`/admin/price-lists/${id}`, undefined, "DELETE")
for (const id of [trade, rivals]) await staff(`/admin/customer-groups/${id}`, undefined, "DELETE")
for (const { id } of [plain, onSale, elsewhere]) await staff(`/admin/products/${id}`, undefined, "DELETE")
console.log("Trade prices: shown, charged and looked up again before paying.")
