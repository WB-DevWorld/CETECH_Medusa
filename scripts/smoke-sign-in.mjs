// A shop's signed-in customers (CM-036, docs/handover/SHOP-SIGN-IN.md) on a NON-production server.
// This script plays the shop's server: it signs notes with the shop's private key. It makes a test
// product, two people, an order for one of them and an order for a guest. Usage:
//   MEDUSA_URL=... MEDUSA_PUBLISHABLE_KEY=pk_... MEDUSA_ADMIN_EMAIL=... MEDUSA_ADMIN_PASSWORD=... \
//   SHOP_ID=ci-shop SHOP_KEY_FILE=/tmp/shop-key.pem node scripts/smoke-sign-in.mjs
// Make a pair:  node scripts/smoke-sign-in.mjs keys ci-shop /tmp/shop-key.pem
//   writes the private key to the file and prints the value for SHOP_SIGN_IN_KEYS. Ids of sales channels
//   after the file are written as the shop's own (CM-058, scripts/smoke-order-claim.mjs).
import { createPrivateKey, generateKeyPairSync, randomUUID, sign } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"

if (process.argv[2] === "keys") {
  const [, , , shop, file, ...channels] = process.argv
  if (!shop || !file) throw new Error("Usage: node scripts/smoke-sign-in.mjs keys <shop id> <private key file>")
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" })
  writeFileSync(file, privateKey.export({ type: "pkcs8", format: "pem" }), { mode: 0o600, flag: "wx" })
  console.log(JSON.stringify({ [shop]: { ...publicKey.export({ format: "jwk" }), ...(channels.length ? { channels } : {}) } }))
  process.exit(0)
}

const base = process.env.MEDUSA_URL ?? "http://localhost:9000"
const pk = process.env.MEDUSA_PUBLISHABLE_KEY
const shop = process.env.SHOP_ID
if (!pk || !shop || !process.env.SHOP_KEY_FILE) throw new Error("MEDUSA_PUBLISHABLE_KEY, SHOP_ID and SHOP_KEY_FILE are needed")
if (process.env.MEDUSA_ENV === "production") throw new Error("Refusing to run on production (MEDUSA_ENV=production): it makes test products and customers")
const shopKey = createPrivateKey(readFileSync(process.env.SHOP_KEY_FILE))
const strangerKey = generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey

async function ask(path, { method = "GET", body, token, store = path.startsWith("/store") } = {}) {
  const headers = { "content-type": "application/json" }
  if (token) headers.authorization = `Bearer ${token}`
  if (store) headers["x-publishable-api-key"] = pk
  const res = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined })
  const text = await res.text()
  let data = {}
  try { data = text ? JSON.parse(text) : {} } catch { /* not JSON */ }
  return { status: res.status, data, text }
}
async function call(path, options) {
  const { status, data, text } = await ask(path, options)
  if (status >= 300) throw new Error(`${options?.method ?? "GET"} ${path} -> ${status} ${text.slice(0, 300)}`)
  return data
}
const check = (cond, msg) => { if (!cond) throw new Error("FAILED: " + msg); console.log("ok  " + msg) }

const part = (x) => Buffer.from(JSON.stringify(x)).toString("base64url")
function note(person, { key = shopKey, late = 0, ...more } = {}) {
  const at = Math.floor(Date.now() / 1000) - late
  const text = `${part({ alg: "ES256", kid: shop, typ: "JWT" })}.${part({ iss: shop, aud: "medusa-customer", sub: person, iat: at, exp: at + 60, jti: randomUUID(), ...more })}`
  return `${text}.${sign("sha256", Buffer.from(text), { key, dsaEncoding: "ieee-p1363" }).toString("base64url")}`
}
const signIn = (person, options) => ask("/auth/customer/shop", { method: "POST", body: { note: note(person, options) } })
const claims = (token) => JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString())

const run = Date.now()
const ama = randomUUID(), kofi = randomUUID()
const email = (name) => `${name}-${run}@example.test`

// Who is let in.
for (const [why, options] of [["signed by a stranger", { key: strangerKey }], ["two minutes old", { late: 120 }], ["good for an hour", { exp: Math.floor(Date.now() / 1000) + 3600 }], ["meant for something else", { aud: "other" }]]) {
  check((await signIn(ama, options)).status === 401, `a note ${why} is refused`)
}
check((await ask("/auth/customer/shop", { method: "POST", body: {} })).status === 401, "no note is refused")
check((await ask("/auth/customer/shop")).status === 401, "a visit without a note is refused")
check((await ask("/auth/customer/shop/register", { method: "POST", body: { note: note(ama) } })).status === 401, "nobody registers here: accounts are made in AccessLobby")
check((await ask("/auth/customer/shop/callback")).status === 401, "the unused callback address refuses without a server error")
check((await ask("/auth/user/shop", { method: "POST", body: { note: note(ama) } })).status === 400, "a shop's note does not sign in staff")
check((await ask("/auth/somebody/shop", { method: "POST", body: { note: note(ama) } })).status === 401, "a shop's note signs in customers only")

// The first visit: many pages at once give one person, then the shop makes the customer.
const first = await Promise.all(Array.from({ length: 6 }, () => signIn(ama)))
check(first.every((r) => r.status === 200), `six first visits at once all work: ${first.map((r) => r.status).join(" ")}`)
check(new Set(first.map((r) => claims(r.data.token).auth_identity_id)).size === 1, "and they are one person")
const newcomer = first[0].data.token
check(!claims(newcomer).actor_id, "a newcomer has no customer record yet")
check((await ask("/store/customers/me", { token: newcomer })).status === 401, "so a newcomer sees no account")
await call("/store/customers", { method: "POST", token: newcomer, body: { email: email("ama"), first_name: "Ama" } })
const signedIn = async (person) => (await signIn(person)).data.token
const amaToken = await signedIn(ama)
check((await call("/store/customers/me", { token: amaToken })).customer.email === email("ama"), "the next sign-in is that customer")
const kofiNew = await signedIn(kofi)
const taken = await ask("/store/customers", { method: "POST", token: kofiNew, body: { email: email("ama") } })
check(taken.status >= 400 && taken.status < 500, `a second person with the same email is refused (${taken.status})`)
await call("/store/customers", { method: "POST", token: await signedIn(kofi), body: { email: email("kofi") } })
const kofiToken = await signedIn(kofi)

// Staff and customers stay apart.
const { data: { token: admin } } = await ask("/auth/user/emailpass", { method: "POST", body: { email: process.env.MEDUSA_ADMIN_EMAIL, password: process.env.MEDUSA_ADMIN_PASSWORD } })
check(!!admin, "staff still sign in by password")
check((await ask("/admin/orders", { token: amaToken })).status === 401, "a customer cannot read the admin")

// Addresses.
const place = { first_name: "Ama", last_name: "Test", address_1: "1 Test Road", city: "Accra", country_code: "gh", phone: "0200000000" }
await call("/store/customers/me/addresses", { method: "POST", token: amaToken, body: place })
const { addresses: [saved] } = await call("/store/customers/me/addresses", { token: amaToken })
check(saved?.address_1 === place.address_1, "a saved address comes back")
check((await call("/store/customers/me/addresses", { token: kofiToken })).addresses.length === 0, "another customer does not see it")
const theirs = `/store/customers/me/addresses/${saved.id}`
check((await ask(theirs, { token: kofiToken })).status === 404, "nor by its number")
await ask(theirs, { method: "POST", token: kofiToken, body: { city: "Changed" } })
await ask(theirs, { method: "DELETE", token: kofiToken })
check((await call(theirs, { token: amaToken })).address.city === "Accra", "and cannot change or delete it")

// Orders: one by Ama with another email typed at checkout, one by a guest with Ama's email.
const { sales_channels: [channel] } = await call("/admin/sales-channels?name=Matlao%20shop", { token: admin })
const { shipping_profiles: [profile] } = await call("/admin/shipping-profiles?type=default", { token: admin })
const { regions: [region] } = await call("/store/regions")
const { product } = await call("/admin/products", { method: "POST", token: admin, body: {
  title: "Sign-in test drill (not for sale)", handle: `sign-in-${run}`, status: "published", options: [{ title: "Size", values: ["One"] }],
  variants: [{ title: "One", options: { Size: "One" }, manage_inventory: false, prices: [{ currency_code: "ghs", amount: 100 }] }],
  shipping_profile_id: profile.id, sales_channels: [{ id: channel.id }], metadata: { smoke_test: true, company: "cb" },
} })
async function order(typed, token) {
  const { cart } = await call("/store/carts", { method: "POST", body: { region_id: region.id, sales_channel_id: channel.id } })
  const at = `/store/carts/${cart.id}`
  await call(`${at}/line-items`, { method: "POST", body: { variant_id: product.variants[0].id, quantity: 1 } })
  if (token) await call(`${at}/customer`, { method: "POST", token })
  await call(at, { method: "POST", body: { email: typed, shipping_address: place } })
  const { shipping_options } = await call(`/store/shipping-options?cart_id=${cart.id}`)
  await call(`${at}/shipping-methods`, { method: "POST", body: { option_id: shipping_options.find((o) => o.amount === 0).id } })
  const { payment_collection } = await call("/store/payment-collections", { method: "POST", body: { cart_id: cart.id } })
  await call(`/store/payment-collections/${payment_collection.id}/payment-sessions`, { method: "POST", body: { provider_id: "pp_system_default" } })
  return (await call(`${at}/complete`, { method: "POST" })).order
}
const mine = await order(email("typed-at-checkout"), amaToken)
const guest = await order(email("ama"))
check(mine?.id && guest?.id, "a signed-in customer and a guest both order")
check(mine.email === email("typed-at-checkout"), "the order keeps the email typed at checkout")
const list = async (token) => (await call("/store/orders", { token })).orders.map((o) => o.id)
check((await list(amaToken)).join() === mine.id, "the customer's list has their order, and not a guest's order that used the same email")
check((await list(kofiToken)).length === 0, "another customer's list is empty")
check((await call(`/store/orders?id=${mine.id}`, { token: kofiToken })).orders.length === 0, "asking for somebody else's order finds nothing")
check((await ask("/store/orders")).status === 401, "a guest has no list")
for (const [whose, id] of [["another customer's", mine.id], ["a guest's", guest.id]]) {
  const move = await ask(`/store/orders/${id}/transfer/request`, { method: "POST", token: kofiToken, body: {} })
  check(move.status === 400 && !move.text.includes(email("ama")), `${whose} order can't be asked for, and nothing of it is shown (${move.status})`)
}

// A guest's order by its number and phone (issue 76). Only the shop's server may ask.
const find = (display_id, phone, { note: signed = note(ama, { aud: "medusa-order-lookup" }), key = pk } = {}) => fetch(`${base}/store/orders/lookup`, {
  method: "POST", headers: { "content-type": "application/json", "x-publishable-api-key": key }, body: JSON.stringify({ note: signed, display_id, phone }),
}).then(async (res) => ({ status: res.status, text: await res.text() }))
for (const typed of ["020 000 0000", "+233 20 000 0000", "233200000000"]) {
  const found = await find(guest.display_id, typed)
  check(found.status === 200 && found.text === JSON.stringify({ order_id: guest.id }), `the number and ${typed} give the order's id and nothing else (${found.status})`)
}
for (const [why, signed] of [["no note", undefined], ["a sign-in note", note(ama)], ["a stranger's note", note(ama, { aud: "medusa-order-lookup", key: strangerKey })]]) {
  check((await find(guest.display_id, "0200000000", { note: signed ?? "" })).status === 401, `${why} is refused, so nobody can ask from a browser`)
}
check((await signIn(ama, { aud: "medusa-order-lookup" })).status === 401, "a note for finding an order signs nobody in")
const { api_keys: shopKeys } = await call("/admin/api-keys?type=publishable&fields=token,title,sales_channels.id&limit=50", { token: admin })
const elsewhere = shopKeys.find((k) => k.sales_channels?.length && !k.sales_channels.some((c) => c.id === channel.id))
check(!!elsewhere, `another shop's key exists: ${elsewhere?.title}`)
const wrong = [await find(guest.display_id, "0200000001"), await find(2_000_000_000, "0200000000"), await find(guest.display_id, "0200000000", { key: elsewhere.token })]
check(wrong.every((r) => r.status === 404) && new Set(wrong.map((r) => r.text)).size === 1, "a wrong phone, a number that doesn't exist and another shop's order give one answer (404)")
// One wrong try is counted above. Six more at once: four are answered, two must wait.
const many = (await Promise.all(Array.from({ length: 6 }, () => find(guest.display_id, "0200000001")))).map((r) => r.status).sort().join(" ")
check(many === "404 404 404 404 429 429", `five wrong tries for one order, also when sent together: ${many}`)
check((await find(guest.display_id, "0200000000")).status === 429, "then the right phone has to wait too")
check((await find(mine.display_id, "0200000000")).status === 200, "another order can still be found")

for (const id of [mine.id, guest.id]) await call(`/admin/orders/${id}/cancel`, { method: "POST", token: admin })
await call(`/admin/products/${product.id}`, { method: "DELETE", token: admin })
console.log("Shop sign-in works.")
