// A guest's order goes into the account they make later (CM-058, docs/handover/SHOP-SIGN-IN.md), on a
// NON-production server. Plays the shop's server, two people, and the receiver of the order messages.
// Needs psql and DATABASE_URL to make an order old. The server must run with SHOP_SIGN_IN_KEYS naming the
// CETECH shop's channel, and with both order webhooks at http://localhost:9911 (/hook and /shop). Usage:
//   MEDUSA_URL=... MATLAO_KEY=pk_... CETECH_KEY=pk_... DATABASE_URL=... MEDUSA_ADMIN_EMAIL=... MEDUSA_ADMIN_PASSWORD=... \
//   SHOP_ID=ci-shop SHOP_KEY_FILE=/tmp/shop-key.pem node scripts/smoke-order-claim.mjs
import { execFileSync } from "node:child_process"
import { createPrivateKey, generateKeyPairSync, randomUUID, sign } from "node:crypto"
import { readFileSync } from "node:fs"
import { createServer } from "node:http"

const { MEDUSA_URL: base = "http://localhost:9000", MATLAO_KEY, CETECH_KEY, DATABASE_URL, SHOP_ID: shop, SHOP_KEY_FILE } = process.env
if (process.env.MEDUSA_ENV === "production") throw new Error("Refusing to run on production (MEDUSA_ENV=production): it makes test orders")
if (!MATLAO_KEY || !CETECH_KEY || !DATABASE_URL || !shop || !SHOP_KEY_FILE) throw new Error("MATLAO_KEY, CETECH_KEY, DATABASE_URL, SHOP_ID and SHOP_KEY_FILE are needed")
const shopKey = createPrivateKey(readFileSync(SHOP_KEY_FILE)), strangerKey = generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey
const sql = (q) => execFileSync("psql", [DATABASE_URL, "-Atc", q], { encoding: "utf8" }).trim()
const check = (cond, msg) => { if (!cond) throw new Error("FAILED: " + msg); console.log("ok  " + msg) }

const messages = []
const hooks = createServer(async (req, res) => {
  const parts = []
  for await (const part of req) parts.push(part)
  messages.push(JSON.parse(Buffer.concat(parts).toString()))
  res.end("{}")
}).listen(9911, "127.0.0.1")
const about = (order) => messages.filter((m) => m.order?.id === order.id)

async function ask(path, { key = CETECH_KEY, method, body, token } = {}) {
  const headers = { "content-type": "application/json", "x-publishable-api-key": key, ...(token ? { authorization: `Bearer ${token}` } : {}) }
  const res = await fetch(base + path, { method: method ?? (body ? "POST" : "GET"), headers, body: body && JSON.stringify(body) })
  const text = await res.text()
  let data = {}
  try { data = text ? JSON.parse(text) : {} } catch { /* not JSON */ }
  return { status: res.status, text, data }
}
async function call(path, options) {
  const { status, text, data } = await ask(path, options)
  if (status >= 300) throw new Error(`${path} -> ${status} ${text.slice(0, 300)}`)
  return data
}

const part = (x) => Buffer.from(JSON.stringify(x)).toString("base64url")
function note(person, body, key = shopKey) {
  const at = Math.floor(Date.now() / 1000)
  const text = `${part({ alg: "ES256", kid: shop, typ: "JWT" })}.${part({ iss: shop, sub: person, iat: at, exp: at + 60, jti: randomUUID(), ...body })}`
  return `${text}.${sign("sha256", Buffer.from(text), { key, dsaEncoding: "ieee-p1363" }).toString("base64url")}`
}
const claimNote = (person, order, more = {}, key) => note(person, { aud: "medusa-order-claim", order: order.id, ...more }, key)
const send = (signed, options) => ask("/store/order-claims", { body: { note: signed }, ...options })
const claim = (person, order, more) => send(claimNote(person, order, more))
const signIn = async (person) => (await call("/auth/customer/shop", { body: { note: note(person, { aud: "medusa-customer" }) } })).token

const run = Date.now(), email = (name) => `claim-${name}-${run}@example.test`
const { token: admin } = await call("/auth/user/emailpass", { body: { email: process.env.MEDUSA_ADMIN_EMAIL, password: process.env.MEDUSA_ADMIN_PASSWORD } })
const { sales_channels } = await call("/admin/sales-channels?limit=100", { token: admin })
const { shipping_profiles: [profile] } = await call("/admin/shipping-profiles?type=default", { token: admin })
const region = (await call("/store/regions")).regions.find((r) => r.currency_code === "ghs")
const { product } = await call("/admin/products", { token: admin, body: {
  title: "Order claim test (not for sale)", handle: `claim-${run}`, status: "published", options: [{ title: "Size", values: ["One"] }],
  variants: [{ title: "One", options: { Size: "One" }, manage_inventory: false, prices: [{ currency_code: "ghs", amount: 100 }] }],
  shipping_profile_id: profile.id, sales_channels: sales_channels.filter((c) => ["Matlao shop", "CETECH Next.js shop"].includes(c.name)).map((c) => ({ id: c.id })), metadata: { smoke_test: true, company: "cb" },
} })
let phones = 0
const phoneOf = () => `0207${String(run + ++phones).slice(-6)}`
async function basket(typed, { key = CETECH_KEY, phone = phoneOf(), token } = {}) {
  const address = { first_name: "Claim", last_name: "Test", address_1: "1 Test Road", city: "Accra", country_code: "gh", phone }
  const { cart } = await call("/store/carts", { key, body: { region_id: region.id, email: typed, items: [{ variant_id: product.variants[0].id, quantity: 1 }] } })
  if (token) await call(`/store/carts/${cart.id}/customer`, { key, method: "POST", token })
  await call(`/store/carts/${cart.id}`, { key, body: { email: typed, shipping_address: address, billing_address: address } })
  const { shipping_options } = await call(`/store/shipping-options?cart_id=${cart.id}`, { key })
  await call(`/store/carts/${cart.id}/shipping-methods`, { key, body: { option_id: shipping_options.find((o) => o.amount === 0).id } })
  const { payment_collection } = await call("/store/payment-collections", { key, body: { cart_id: cart.id } })
  return { id: cart.id, key, pay: (provider_id) => ask(`/store/payment-collections/${payment_collection.id}/payment-sessions`, { key, body: { provider_id } }) }
}
async function order(typed, { provider = "pp_system_default", ...more } = {}) {
  const made = await basket(typed, more)
  const paying = await made.pay(provider)
  if (paying.status >= 300) throw new Error(paying.text)
  return (await call(`/store/carts/${made.id}/complete`, { key: made.key, method: "POST" })).order
}
const list = async (person) => (await call("/store/orders?limit=100", { token: await signIn(person) })).orders.map((o) => o.id)
const rowOf = ({ id }) => JSON.parse(sql(`select row_to_json(o) from "order" o where id = '${id}'`))
const seen = async ({ id }) => {
  const { order: { updated_at: _u, customer_id: _c, ...rest } } = await call(`/admin/orders/${id}?fields=id,email,version,status,total,payment_status,fulfillment_status,*items,*shipping_address,*billing_address,*shipping_methods,*payment_collections,*payment_collections.payments,metadata,customer_id,updated_at`, { token: admin })
  return JSON.stringify(rest)
}
const age = ({ id }) => sql(`update "order" set created_at = now() - interval '2 days' where id = '${id}'`)

try {
  const ama = randomUUID(), kofi = randomUUID(), newcomer = randomUUID()
  for (const [person, name] of [[ama, "ama"], [kofi, "kofi"]]) await call("/store/customers", { token: await signIn(person), body: { email: email(name), first_name: name } })
  await signIn(newcomer)

  // Who may ask.
  const typed = email("typed") // the guest typed another address than the account has
  const guest = await order(typed)
  for (const [why, signed] of [["no note", undefined], ["a sign-in note", note(ama, { aud: "medusa-customer", order: guest.id })], ["a stranger's note", claimNote(ama, guest, {}, strangerKey)], ["a note without an order", claimNote(ama, {})]]) {
    check((await send(signed)).status === 401, `${why} is refused`)
  }
  check((await ask("/store/order-claims", { token: await signIn(ama), body: { order_id: guest.id } })).status === 401, "a customer's own token is not enough")
  check((await ask("/auth/customer/shop", { body: { note: claimNote(ama, guest) } })).status === 401, "a note for an order signs nobody in")
  const [none, noneUnknown] = [await claim(newcomer, guest), await claim(newcomer, { id: "order_NOBODYHASTHISONE" })]
  check(none.status === 409 && none.text === noneUnknown.text, "a person without a customer record is told so, the same for any order")

  // The order moves, and only its customer changes.
  const [before, row] = [await seen(guest), rowOf(guest)]
  check((await list(ama)).length === 0, "the account is empty before")
  const signed = claimNote(ama, guest)
  const taken = await send(signed)
  check(taken.status === 200 && taken.text === JSON.stringify({ order_id: guest.id }), "the shop's word minutes after the order: it is in the account")
  check((await send(signed)).text === taken.text && (await claim(ama, guest)).text === taken.text, "the same note again, and a new one, get the same answer")
  check((await list(ama)).join() === guest.id, "the customer's list has it, once")
  check(await seen(guest) === before, "email, prices, lines, payment, addresses and version are as they were")
  const changed = Object.entries(rowOf(guest)).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(row[k])).map(([k]) => k).sort().join()
  check(changed === "customer_id,updated_at", `in the order's own row only these changed: ${changed}`)
  const history = sql(`select c.description, a.details->>'old', a.details->>'new' from order_change c join order_change_action a on a.order_change_id = c.id where c.order_id = '${guest.id}' and c.change_type = 'update_order'`)
  check(history === `Put into the customer's account by the shop ${shop}|${row.customer_id}|${rowOf(guest).customer_id}`, "the order's history has one line with both customers")

  // Everything else gets one refusal.
  const old = await order(typed), oldKofi = await order(email("typed-kofi")), matlao = await order(email("ama"), { key: MATLAO_KEY })
  const kofis = await order(email("kofi"), { token: await signIn(kofi) })
  age(old); age(oldKofi)
  const refusals = {
    "taken by somebody else": await claim(kofi, guest),
    "an order that doesn't exist": await claim(ama, { id: "order_NOBODYHASTHISONE" }),
    "made signed in by another customer": await claim(ama, kofis),
    "another shop's order": await claim(ama, matlao, { email: email("ama") }),
    "another shop's order, with that shop's key": await send(claimNote(ama, matlao, { email: email("ama") }), { key: MATLAO_KEY }),
    "two days old, without a confirmed email": await claim(ama, old),
    "two days old, with another email": await claim(ama, old, { email: email("ama") }),
  }
  for (const [why, r] of Object.entries(refusals)) check(r.status === 404, `${why}: refused`)
  check(new Set(Object.values(refusals).map((r) => r.text)).size === 1, "all of them in the same words")
  check((await claim(ama, old, { email: typed.toUpperCase() })).status === 200, "two days old, with the order's own email as confirmed: taken")
  check((await claim(ama, old)).status === 200, "and asking again needs no email")

  // Two people at once.
  for (let round = 1; round <= 5; round++) {
    const both = await order(email(`race-${round}`))
    const people = [ama, kofi, ama, kofi, ama, kofi]
    const answers = await Promise.all(people.map((person) => claim(person, both)))
    const owners = [ama, kofi].filter((_, i) => answers[i].status === 200)
    const lists = [(await list(ama)).includes(both.id), (await list(kofi)).includes(both.id)]
    const lines = sql(`select count(*) from order_change where order_id = '${both.id}'`)
    check(owners.length === 1 && answers.every((a, i) => a.status === (people[i] === owners[0] ? 200 : 404)) && lists.filter(Boolean).length === 1 && lines === "1", `six at once for two people, round ${round}: one person has it (${answers.map((a) => a.status).join(" ")})`)
  }

  // An unpaid Mobile Money order: the limit goes by email and phone, so the account doesn't get round it (CM-045).
  const phone = phoneOf()
  const waiting = await order(email("momo"), { provider: "pp_momo_momo", phone })
  await new Promise((r) => setTimeout(r, 3000))
  const heard = about(waiting).length
  check(heard > 0 && (await claim(ama, waiting)).status === 200, "an unpaid Mobile Money order can be taken")
  const second = await (await basket(email("other"), { phone, token: await signIn(ama) })).pay("pp_momo_momo")
  check(second.status === 400 && /already have a Mobile Money order/.test(second.text), "signed in, the same phone still can't start a second one")
  const third = await (await basket(email("momo"))).pay("pp_momo_momo")
  check(third.status === 400, "nor can a guest with the same email")
  check((await ask(`/store/momo/${waiting.id}?email=${encodeURIComponent(email("momo"))}`)).status === 200, "the waiting screen still opens with the order's email")
  await new Promise((r) => setTimeout(r, 4000))
  check(about(waiting).length === heard, "taking an order sends no message to the shop or the Bridge")
  await call(`/admin/orders/${waiting.id}/cancel`, { method: "POST", token: admin })
  for (let i = 0; i < 40 && !about(waiting).some((m) => m.topic === "order.canceled"); i++) await new Promise((r) => setTimeout(r, 500))
  check(about(waiting).some((m) => m.topic === "order.canceled"), "cancelling it afterwards works, and is told")
  check(!JSON.stringify(about(waiting)).includes("cus_"), "no message names a customer")
  check((await list(ama)).includes(waiting.id), "a cancelled order stays in the account")

  // Staff cancel an order at the moment it is taken: both happen, neither undoes the other.
  const crossed = await order(email("crossed"))
  const [took, stopped] = await Promise.all([claim(ama, crossed), ask(`/admin/orders/${crossed.id}/cancel`, { method: "POST", token: admin })])
  const end = rowOf(crossed)
  check(took.status === 200 && stopped.status === 200 && end.status === "canceled" && end.customer_id === rowOf(guest).customer_id, "taken and cancelled at the same moment: both hold")

  for (const { id } of [guest, old, oldKofi, matlao, kofis]) await call(`/admin/orders/${id}/cancel`, { method: "POST", token: admin })
  await call(`/admin/products/${product.id}`, { method: "DELETE", token: admin })
  console.log("Putting a guest's order into an account works.")
} finally {
  hooks.close()
}
