// A new brand's shop, set up without a change of code (CM-051), on a CI or local server. First run
// src/scripts/new-shop.ts with ACTION=make, then start the server with the new channel in PAYSTACK_SHOPS
// and NODE_OPTIONS="--require ./scripts/fake-paystack.cjs". This script plays Paystack. No real money or account.
//   MEDUSA_URL=... SALES_CHANNEL_ID=... NEW_PUBLISHABLE_KEY=<the new shop's> MATLAO_KEY=... CETECH_KEY=... \
//   MEDUSA_ADMIN_EMAIL=... MEDUSA_ADMIN_PASSWORD=... node scripts/smoke-new-shop.mjs
// It needs the server's own settings too (PAYSTACK_*, DATABASE_URL), for the paid-without-order check at the end.
import { execFile } from "node:child_process"
import { randomUUID } from "node:crypto"
import { createServer } from "node:http"
import { promisify } from "node:util"

const base = process.env.MEDUSA_URL ?? "http://localhost:9000"
const { SALES_CHANNEL_ID: channelId, NEW_PUBLISHABLE_KEY: brand, MATLAO_KEY: matlao, CETECH_KEY: cetech, PAYSTACK_SECRET_KEY: paystackKey } = process.env
if (process.env.MEDUSA_ENV === "production" || !/^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(base)) throw new Error("Refusing to run on production, or on any server that is not on this machine: it makes test orders")
if (!channelId || !brand || !matlao || !cetech || !paystackKey) throw new Error("SALES_CHANNEL_ID, NEW_PUBLISHABLE_KEY, MATLAO_KEY, CETECH_KEY and PAYSTACK_SECRET_KEY are needed")
const listed = JSON.parse(process.env.PAYSTACK_SHOPS).find((s) => s.channel === channelId)

const check = (cond, msg) => { if (!cond) throw new Error("FAILED: " + msg); console.log("ok  " + msg) }

// ---- The pretend Paystack ----
const txs = []
const paystack = createServer(async (req, res) => {
  const answer = (code, data) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify({ status: code < 400, message: "ok", data, meta: { pageCount: 1 } })) }
  const path = req.url.split("?")[0]
  if (req.headers.authorization !== `Bearer ${paystackKey}`) return answer(401, null)
  if (path === "/transaction/initialize") {
    const parts = []
    for await (const p of req) parts.push(p)
    const b = JSON.parse(Buffer.concat(parts).toString())
    const tx = { id: txs.length + 1, reference: `new${randomUUID().slice(0, 8)}`, status: "abandoned", amount: b.amount, currency: b.currency, callback_url: b.callback_url, metadata: JSON.parse(b.metadata) }
    txs.push(tx)
    return answer(200, { reference: tx.reference, access_code: "code", authorization_url: `https://checkout.paystack.com/${tx.reference}` })
  }
  if (path.startsWith("/transaction/verify/")) { const tx = txs.find((t) => t.reference === path.split("/").pop()); return answer(tx ? 200 : 404, tx) }
  if (path === "/transaction") return answer(200, txs.filter((t) => t.status === "success"))
  answer(404, null)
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
  const admin = { token }
  const channelOf = async (name) => (await good(`/admin/sales-channels?name=${encodeURIComponent(name)}`, admin)).sales_channels[0].id
  const [matlaoId, cetechId] = [await channelOf("Matlao shop"), await channelOf("CETECH Next.js shop")]
  const run = Date.now()
  // A channel that nobody put in PAYSTACK_SHOPS, named like a shop that is there.
  const { sales_channel: unlisted } = await post("/admin/sales-channels", { name: listed.label }, admin)
  undo.push(() => good(`/admin/sales-channels/${unlisted.id}`, { method: "DELETE", token }))
  const { api_key: unlistedKey } = await post("/admin/api-keys", { title: `Unlisted ${run}`, type: "publishable" }, admin)
  await post(`/admin/api-keys/${unlistedKey.id}/sales-channels`, { add: [unlisted.id] }, admin)
  undo.push(() => post(`/admin/api-keys/${unlistedKey.id}/revoke`, {}, admin))
  const { stock_locations: [store] } = await good("/admin/stock-locations?name=Consolidated%20Businesses%20store", admin)
  await post(`/admin/stock-locations/${store.id}/sales-channels`, { add: [unlisted.id] }, admin)
  const { shipping_profiles: [profile] } = await good("/admin/shipping-profiles?type=default", admin)
  const makeProduct = async (what, channels) => {
    const { product } = await post("/admin/products", {
      title: `New shop test, ${what} (not for sale)`, handle: `smoke-new-shop-${what}-${run}`, status: "published", options: [{ title: "Size", values: ["One"] }],
      variants: [{ title: "One", options: { Size: "One" }, manage_inventory: false, prices: [{ currency_code: "ghs", amount: 70 }] }],
      shipping_profile_id: profile.id, sales_channels: channels.map((id) => ({ id })), metadata: { smoke_test: true, company: "cb" },
    }, admin)
    undo.push(() => good(`/admin/products/${product.id}`, { method: "DELETE", token }))
    return { id: product.id, variant: product.variants[0].id }
  }

  const list = async (key) => (await good("/store/products?limit=500&fields=id", { key })).products.map((p) => p.id)
  check((await list(brand)).length === 0, "the new key lists nothing until products come to its channel")
  const mine = await makeProduct("everywhere", [channelId, matlaoId, cetechId, unlisted.id])
  const theirs = await makeProduct("matlao", [matlaoId])
  const shelf = await list(brand)
  check(shelf.length === 1 && shelf[0] === mine.id && (await list(matlao)).includes(theirs.id), "then it lists its own channel's products and no other shop's")

  const { regions } = await good("/store/regions", { key: brand })
  const region = regions.find((r) => r.currency_code === "ghs")
  const place = { first_name: "Smoke", last_name: "Test", address_1: "1 Test Road", city: "Accra", country_code: "gh", phone: "0200000000" }
  const basket = async (key, variant_id = mine.variant) => {
    const { cart } = await post("/store/carts", { region_id: region.id, email: "brand@example.test", items: [{ variant_id, quantity: 1 }], shipping_address: place, billing_address: place }, { key })
    const free = (await good(`/store/shipping-options?cart_id=${cart.id}`, { key })).shipping_options.find((o) => o.amount === 0)
    await post(`/store/carts/${cart.id}/shipping-methods`, { option_id: free.id }, { key })
    return cart.id
  }
  const pay = async (key, id, data = {}) => {
    const { payment_collection } = await post("/store/payment-collections", { cart_id: id }, { key })
    return call(`/store/payment-collections/${payment_collection.id}/payment-sessions`, { method: "POST", key, body: { provider_id: "pp_matlao-paystack_paystack", data: { email: "brand@example.test", ...data } } })
  }
  const started = async (key, data) => { const r = await pay(key, await basket(key), data); if (r.status !== 200) throw new Error(`payment -> ${r.status} ${JSON.stringify(r.body)}`); return txs.at(-1) }
  const goes = (tx, to, label) => tx.callback_url === to && tx.metadata.source === label && tx.amount === 7000

  const refusedLine = await call("/store/carts", { method: "POST", key: brand, body: { region_id: region.id, items: [{ variant_id: theirs.variant, quantity: 1 }] } })
  check(refusedLine.status === 400, "another shop's product can't be put in the new shop's basket")

  // Each shop's own page and label, whatever the request says.
  check(goes(await started(brand), listed.return_url, listed.label), `the new shop's payment returns to its own page, labelled ${listed.label}`)
  check(goes(await started(brand, { shop: "matlao-shop", source: "matlao-shop", callback_url: "https://elsewhere.example" }), listed.return_url, listed.label), "its request cannot choose another page or label")
  for (const [name, key, to, label] of [["Matlao", matlao, process.env.PAYSTACK_CALLBACK_URL, "matlao-shop"], ["CETECH", cetech, process.env.PAYSTACK_CETECH_CALLBACK_URL, "cetech-shop"]]) {
    check(goes(await started(key, { shop: listed.label }), to, label), `${name}'s page and label are as before, also when its request names the new shop`)
  }
  const before = txs.length
  const no = await pay(unlistedKey.token, await basket(unlistedKey.token), { shop: listed.label })
  check(no.status === 400 && /not set up for this shop/.test(no.body.message) && txs.length === before, "a channel that is not in the setting is refused before Paystack is asked")

  // Baskets stay apart, both ways.
  const [own, other] = [await basket(brand), await basket(matlao)]
  check((await call(`/store/carts/${other}`, { key: brand })).status === 404 && (await call(`/store/carts/${own}`, { key: matlao })).status === 404, "the new key can't open another shop's basket, nor another shop's key the new one's")

  // One basket to its order: delivery from the one company, paid, in the new channel.
  const { shipping_options } = await good(`/store/shipping-options?cart_id=${own}`, { key: brand })
  check(shipping_options.length > 0 && shipping_options.every((o) => o.type.code.startsWith("cb-")), `only its own company's delivery choices (${shipping_options.length})`)
  await post(`/store/carts/${own}/shipping-methods`, { option_id: shipping_options.find((o) => o.amount === 0).id }, { key: brand })
  if ((await pay(brand, own)).status !== 200) throw new Error("the payment did not start")
  const bought = txs.at(-1)
  Object.assign(bought, { status: "success", paid_at: new Date(Date.now() - 3_600_000).toISOString() })
  const done = await post(`/store/carts/${own}/complete`, {}, { key: brand })
  const { order } = await good(`/admin/orders/${done.order?.id}?fields=id,sales_channel_id,payment_status`, admin)
  check(order.sales_channel_id === channelId && order.payment_status === "captured", "paid: one captured order in the new channel")

  // Paid an hour ago without an order: reported by the check that reads the same setting, and only then.
  const lost = await started(brand)
  Object.assign(lost, { status: "success", paid_at: bought.paid_at })
  const reconcile = async (setting) => {
    const { stdout, stderr } = await promisify(execFile)("pnpm", ["exec", "medusa", "exec", "./src/scripts/paystack-reconcile.ts"], { env: { ...process.env, PAYSTACK_SHOPS: setting, NODE_OPTIONS: `--require ${process.cwd()}/scripts/fake-paystack.cjs` } })
    return stdout + stderr
  }
  const said = await reconcile(process.env.PAYSTACK_SHOPS)
  check(said.includes(`${lost.reference} (${listed.label}): GHS 70.00`) && !said.includes(bought.reference), "the paid-without-order check reports the new shop's lost payment by its label, and not the paid order")
  check(!(await reconcile("")).includes(lost.reference), "without the setting it would not know the label")
  console.log("smoke new shop passed")
} finally {
  for (const step of undo.reverse()) await step().catch((e) => console.error(String(e)))
  paystack.close(); paystack.closeAllConnections()
}
