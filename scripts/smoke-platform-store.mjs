// A store of the storefront platform (CM-069) on a CI or local server: who gets the money of a sale stands in its
// sales channel, signed by the platform. This script plays the platform and Paystack. No real money or account.
//   Start the server with NODE_OPTIONS="--require ./scripts/fake-paystack.cjs", CORE_URL=http://127.0.0.1:9933,
//   CORE_QUOTE_KEY and CORE_PUBLIC_KEYS (the public half of the key below), then
//   CETECH_KEY=<CETECH's publishable key> MEDUSA_ADMIN_EMAIL=... MEDUSA_ADMIN_PASSWORD=... node scripts/smoke-platform-store.mjs
import { createPrivateKey, randomUUID, sign } from "node:crypto"
import { createServer } from "node:http"

const base = process.env.MEDUSA_URL ?? "http://localhost:9000"
const { CETECH_KEY: cetech, CORE_QUOTE_KEY: quoteKey } = process.env
if (process.env.MEDUSA_ENV === "production" || !/^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(base)) throw new Error("Refusing to run on production, or on any server that is not on this machine: it makes test orders")
if (!cetech || !quoteKey) throw new Error("CETECH_KEY and CORE_QUOTE_KEY are needed")
const check = (cond, msg) => { if (!cond) throw new Error("FAILED: " + msg); console.log("ok  " + msg) }

// ---- The pretend platform. Its key is the first example of RFC 8032, known to everybody. ----
const KEY = createPrivateKey({ key: { kty: "OKP", crv: "Ed25519", x: "11qYAYKxCrfVS_7TyWQHOg7hcvPapiMlrwIaaPcHURo", d: "nWGxne_9WmC6hEr0kuwsxERJxWl7MmkZcDusAxyuf2A" }, format: "jwk" })
const RETURN = "https://ama.example/payment/return"
let version = Date.now() * 1000
const signed = (channel, facts) => {
  const c = { store: "str_smoke", kind: "single", receiving: "ACCT_ama", percent: 250, fixed: 50, currency: "GHS", returnTo: RETURN, label: "ama-shop", version: ++version, ...facts }
  const text = JSON.stringify(["core-1", channel, c.store, c.kind, c.receiving ?? null, c.percent ?? null, c.fixed ?? null, c.currency ?? null, c.returnTo ?? null, c.label ?? null, c.version])
  return { ...c, signature: sign(null, Buffer.from(text), KEY).toString("base64url") }
}
const read = async (req) => { const parts = []; for await (const p of req) parts.push(p); return parts.length ? JSON.parse(Buffer.concat(parts).toString()) : undefined }
const asked = []
let mode = "good"
const platform = createServer(async (req, res) => {
  const body = await read(req)
  asked.push({ key: req.headers.authorization, ...body })
  if (mode === "away") return req.socket.destroy()
  if (mode === "slow") await new Promise((r) => setTimeout(r, 3000))
  res.writeHead(mode === "refuses" ? 409 : 200, { "content-type": "application/json" })
  const share = mode === "wrong" ? body.total + 1 : body.total - 1000
  res.end(JSON.stringify(mode === "refuses" ? { error: "Kofi doesn't sell at the moment" } : { reference: `core-${randomUUID()}`, shares: [{ account: "ACCT_kofi", share }], bearer: "ACCT_kofi" }))
}).listen(9933, "127.0.0.1")

// ---- The pretend Paystack ----
const txs = [], refunds = []
let refunding = true
const paystack = createServer(async (req, res) => {
  const answer = (code, data) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify({ status: code < 400, message: "ok", data, meta: { pageCount: 1 } })) }
  const url = new URL(req.url, "http://paystack"), path = url.pathname, body = await read(req)
  if (path === "/transaction/initialize") {
    const tx = { id: 700_000 + txs.length, reference: body.reference ?? `store${randomUUID().slice(0, 8)}`, status: "success", domain: "test", amount: body.amount, currency: body.currency, metadata: JSON.parse(body.metadata), asked: body }
    txs.push(tx)
    return answer(200, { reference: tx.reference, access_code: "code", authorization_url: `https://checkout.paystack.com/${tx.reference}` })
  }
  if (path.startsWith("/transaction/")) { const last = path.split("/").pop(), tx = txs.find((t) => t.reference === last || String(t.id) === last); return answer(tx ? 200 : 404, tx) }
  if (path === "/refund" && req.method === "GET") return answer(200, refunds.filter((r) => String(r.transaction) === url.searchParams.get("transaction")))
  if (path === "/refund") {
    if (!refunding) return answer(400, null)
    const refund = { id: 900 + refunds.length, status: "pending", transaction: body.transaction, amount: Number(body.amount) }
    refunds.push(refund)
    return answer(200, refund)
  }
  answer(200, [])
}).listen(9922, "127.0.0.1")

async function call(path, { method = "GET", body, key, token } = {}) {
  const headers = { "content-type": "application/json", ...(key ? { "x-publishable-api-key": key } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) }
  const res = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined })
  const text = await res.text()
  return { status: res.status, body: text ? JSON.parse(text) : {} }
}
const good = async (path, options) => { const r = await call(path, options); if (r.status >= 300) throw new Error(`${options?.method ?? "GET"} ${path} -> ${r.status} ${JSON.stringify(r.body)}`); return r.body }
const post = (path, body = {}, who = {}) => good(path, { method: "POST", body, ...who })

const undo = []
try {
  const { token } = await post("/auth/user/emailpass", { email: process.env.MEDUSA_ADMIN_EMAIL, password: process.env.MEDUSA_ADMIN_PASSWORD })
  const admin = { token }, run = Date.now()
  const { stock_locations: [store] } = await good("/admin/stock-locations?name=Consolidated%20Businesses%20store", admin)
  const { shipping_profiles: [profile] } = await good("/admin/shipping-profiles?type=default", admin)
  const { sales_channels: [cetechShop] } = await good("/admin/sales-channels?name=CETECH%20Next.js%20shop", admin)
  const newStore = async (name) => {
    const { sales_channel } = await post("/admin/sales-channels", { name: `${name} ${run}` }, admin)
    undo.push(() => good(`/admin/sales-channels/${sales_channel.id}`, { method: "DELETE", token }))
    const { api_key } = await post("/admin/api-keys", { title: `${name} ${run}`, type: "publishable" }, admin)
    undo.push(() => post(`/admin/api-keys/${api_key.id}/revoke`, {}, admin))
    await post(`/admin/api-keys/${api_key.id}/sales-channels`, { add: [sales_channel.id] }, admin)
    await post(`/admin/stock-locations/${store.id}/sales-channels`, { add: [sales_channel.id] }, admin)
    return { id: sales_channel.id, key: api_key.token }
  }
  const [ama, other] = [await newStore("Ama's store"), await newStore("Another store")]
  const { product } = await post("/admin/products", {
    title: "Platform store test (not for sale)", handle: `smoke-platform-${run}`, status: "published", options: [{ title: "Size", values: ["One"] }],
    variants: [{ title: "One", options: { Size: "One" }, manage_inventory: false, prices: [{ currency_code: "ghs", amount: 70 }] }],
    shipping_profile_id: profile.id, sales_channels: [ama, other, cetechShop].map(({ id }) => ({ id })), metadata: { smoke_test: true, company: "cb" },
  }, admin)
  undo.push(() => good(`/admin/products/${product.id}`, { method: "DELETE", token }))
  const write = (channel, core) => post(`/admin/sales-channels/${channel}`, { metadata: { core } }, admin)

  const { regions } = await good("/store/regions", { key: ama.key })
  const region = regions.find((r) => r.currency_code === "ghs")
  const place = { first_name: "Smoke", last_name: "Test", address_1: "1 Test Road", city: "Accra", country_code: "gh", phone: "0200000000" }
  const basket = async (key) => {
    const { cart } = await post("/store/carts", { region_id: region.id, email: "store@example.test", items: [{ variant_id: product.variants[0].id, quantity: 1 }], shipping_address: place, billing_address: place }, { key })
    const free = (await good(`/store/shipping-options?cart_id=${cart.id}`, { key })).shipping_options.find((o) => o.amount === 0)
    await post(`/store/carts/${cart.id}/shipping-methods`, { option_id: free.id }, { key })
    const { payment_collection } = await post("/store/payment-collections", { cart_id: cart.id }, { key })
    return { cart: cart.id, begin: (provider_id = "pp_matlao-paystack_paystack", data = {}) => call(`/store/payment-collections/${payment_collection.id}/payment-sessions`, { method: "POST", key, body: { provider_id, data: { email: "store@example.test", ...data } } }) }
  }
  const refused = async (what, words = /can't take payments yet/, key = ama.key) => {
    const before = txs.length, r = await (await basket(key)).begin()
    check(r.status === 400 && words.test(r.body.message) && txs.length === before, `${what}: no payment begins, and Paystack isn't asked`)
  }
  const begun = async (b, data) => { const r = await b.begin(undefined, data); if (r.status !== 200) throw new Error(`payment -> ${r.status} ${JSON.stringify(r.body)}`); return r.body }

  // A store with one seller.
  const first = signed(ama.id, {})
  const { signature: _signature, ...unsigned } = first
  await write(ama.id, unsigned)
  await refused("`core` that nobody signed")
  await write(ama.id, first)
  const b = await basket(ama.key)
  const shown = JSON.stringify(await begun(b, { division: "made-up", shop: "matlao-shop", divided: false })) + JSON.stringify(await good(`/store/carts/${b.cart}?fields=*payment_collection.payment_sessions`, { key: ama.key }))
  const tx = txs.at(-1)
  check(JSON.stringify(tx.asked.split.subaccounts) === '[{"subaccount":"ACCT_ama","share":6775}]' && tx.asked.split.bearer_subaccount === "ACCT_ama" && tx.amount === 7000, "signed: of GHS 70.00 the store gets 67.75, and the platform 2.5 percent and 50 pesewas")
  check(tx.asked.callback_url === RETURN && tx.metadata.source === "store:ama-shop", "the customer returns to the store's own page, and the payment has its label, whatever the request says")
  check(!/ACCT_|"share"|"split"/.test(shown), "the customer's browser sees nothing of the division")
  check((await call(`/store/carts/${b.cart}`, { key: other.key })).status === 404, "another store's key can't open this basket")
  check(asked.length === 0, "the platform wasn't asked: such a store sells while the platform is away")

  // Its money comes back whole or in parts, and an order is cancelled only when Paystack confirms it (CM-068).
  const { order } = await post(`/store/carts/${b.cart}/complete`, {}, { key: ama.key })
  const seen = async () => (await good(`/admin/orders/${order.id}?fields=id,status,payment_status,payment_collections.payments.id`, admin)).order
  const paid = await seen()
  check(paid.payment_status === "captured", "paid: one captured order")
  await post(`/admin/payments/${paid.payment_collections[0].payments[0].id}/refund`, { amount: 20 }, admin)
  check(refunds.length === 1 && refunds[0].amount === 2000 && String(refunds[0].transaction) === String(tx.id), "a part refund of the divided payment asks Paystack for that amount, once")
  refunding = false
  const no = await call(`/admin/orders/${order.id}/cancel`, { method: "POST", token, body: {} })
  check(no.status >= 400 && (await seen()).status !== "canceled", `Paystack refuses the refund: the order isn't cancelled (${no.status})`)
  refunding = true
  await post(`/admin/orders/${order.id}/cancel`, {}, admin)
  check((await seen()).status === "canceled" && refunds.length === 2 && refunds[1].amount === 5000, "then it does: the rest is paid back, and the order is cancelled")

  // What somebody with an admin login could try.
  await write(ama.id, { ...first, receiving: "ACCT_thief" })
  await refused("an account changed by hand")
  await write(other.id, first)
  await refused("`core` copied from another store", undefined, other.key)
  const second = signed(ama.id, { receiving: "ACCT_new" })
  await write(ama.id, second)
  await write(ama.id, first)
  await refused("an older `core` written back, before the new one was ever used")
  await write(ama.id, second)
  await begun(await basket(ama.key))
  check(txs.at(-1).asked.split.subaccounts[0].subaccount === "ACCT_new", "the newest one counts again")
  await write(ama.id, signed(ama.id, { receiving: undefined, percent: undefined, fixed: undefined, currency: undefined }))
  await refused("a store without an account")
  await write(ama.id, signed(ama.id, { receiving: "main" }))
  await begun(await basket(ama.key))
  check(!txs.at(-1).asked.split && txs.at(-1).asked.callback_url === RETURN, "the platform's own store: nothing to divide, and still its own page")
  const momo = await (await basket(ama.key)).begin("pp_momo_momo")
  check(momo.status === 400 && /doesn't take manual Mobile Money/.test(momo.body.message), "manual Mobile Money, which would go to our own number, is refused")

  // A marketplace: the platform divides this basket.
  await write(ama.id, signed(ama.id, { kind: "marketplace" }))
  const m = await basket(ama.key)
  for (const [now, words] of [["away", /basket is kept/], ["slow", /basket is kept/], ["wrong", /basket is kept/], ["refuses", /Kofi doesn't sell/]]) {
    mode = now
    const before = txs.length, from = Date.now(), r = await m.begin()
    check(r.status === 400 && words.test(r.body.message) && txs.length === before && Date.now() - from < 3000, `marketplace (${now}): no payment begins (${Date.now() - from} ms)`)
  }
  mode = "good"
  await begun(m)
  const question = asked.at(-1)
  check(question.key === `Bearer ${quoteKey}` && question.channel === ama.id && question.total === 7000 && question.test === true && question.lines.length === 1 && question.lines[0].total === 70 && question.lines[0].variant === product.variants[0].id && question.deliveries.length === 1 && question.deliveries[0].profile === profile.id && !JSON.stringify(question).includes("@"), "marketplace: the platform is asked about this basket, and gets nothing about the customer")
  check(txs.at(-1).reference.startsWith("core-") && txs.at(-1).asked.split.subaccounts[0].share === 6000, "and its answer goes to Paystack")
  check((await post(`/store/carts/${m.cart}/complete`, {}, { key: ama.key })).type === "order", "paid: the order is there")

  // Our own shops.
  undo.push(() => write(cetechShop.id, ""))
  await write(cetechShop.id, signed(cetechShop.id, {}))
  await refused("a shop of ours that got a `core`, even a signed one", undefined, cetech)
  await write(cetechShop.id, "")
  await begun(await basket(cetech))
  check(!txs.at(-1).asked.split && txs.at(-1).metadata.source === "cetech-shop" && Object.keys(txs.at(-1).asked).sort().join() === "amount,callback_url,channels,currency,email,metadata", "without it, CETECH's shop asks Paystack for exactly what it always did")
  console.log("smoke platform store passed")
} finally {
  for (const step of undo.reverse()) await step().catch((e) => console.error(String(e)))
  for (const server of [platform, paystack]) { server.close(); server.closeAllConnections() }
}
