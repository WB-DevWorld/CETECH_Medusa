// CI and local work only: a shopper's card is declined, then they pay on the same Paystack page (issue 98).
// Plays Paystack itself (scripts/fake-paystack.cjs sends the server's calls here), so nothing is ever paid:
//   MEDUSA_URL=http://localhost:9000 MEDUSA_PUBLISHABLE_KEY=pk_... PAYSTACK_SECRET_KEY=sk_test_... \
//   MEDUSA_ADMIN_EMAIL=... MEDUSA_ADMIN_PASSWORD=... node scripts/smoke-paystack.mjs
import { createHmac, randomUUID } from "node:crypto"
import { createServer } from "node:http"

const base = process.env.MEDUSA_URL ?? "http://localhost:9000"
const pk = process.env.MEDUSA_PUBLISHABLE_KEY
const paystackKey = process.env.PAYSTACK_SECRET_KEY
if (!pk || !paystackKey) throw new Error("MEDUSA_PUBLISHABLE_KEY and PAYSTACK_SECRET_KEY are needed")
if (process.env.MEDUSA_ENV === "production" || !/^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(base)) throw new Error("Refusing to run: this check is for a server on this machine only")

const check = (cond, msg) => { if (!cond) throw new Error("FAILED: " + msg); console.log("ok  " + msg) }

// ---- The pretend Paystack ----
const txs = new Map()
let silent = false
let refunds = 0
const paystack = createServer(async (req, res) => {
  const answer = (code, data) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify({ status: code < 400, message: "ok", data, meta: { pageCount: 1 } })) }
  const path = req.url.split("?")[0]
  if (silent) return // Paystack takes the call and never answers
  if (req.method === "POST" && path === "/transaction/initialize") {
    const parts = []
    for await (const part of req) parts.push(part)
    const body = JSON.parse(Buffer.concat(parts).toString())
    const tx = { id: Date.now() + txs.size, reference: `ref${randomUUID().slice(0, 8)}`, status: "abandoned", amount: body.amount, currency: body.currency, metadata: JSON.parse(body.metadata) }
    txs.set(tx.reference, tx)
    return answer(200, { reference: tx.reference, access_code: "code", authorization_url: `https://checkout.paystack.com/${tx.reference}` })
  }
  if (path.startsWith("/transaction/verify/")) { const tx = txs.get(path.split("/").pop()); return answer(tx ? 200 : 404, tx) }
  if (/^\/transaction\/\d+$/.test(path)) return answer(200, [...txs.values()].find((t) => String(t.id) === path.split("/").pop()))
  if (path === "/refund" && req.method === "GET") return answer(200, []) // none made that Medusa doesn't know (CM-068)
  if (path === "/refund") { refunds++; return req.socket.destroy() } // the connection breaks after the refund reached Paystack
  answer(200, [])
})
await new Promise((resolve, reject) => paystack.once("error", reject).listen(9922, "127.0.0.1", resolve))
// A Commerce Bridge that takes every call and never answers, where this server sends its order messages (CM-066).
let heldByBridge = 0
const deafBridge = process.env.BRIDGE_WEBHOOK_URL?.startsWith("http://localhost:9911/") ? createServer(() => { heldByBridge++ }) : null
if (deafBridge) await new Promise((resolve, reject) => deafBridge.once("error", reject).listen(9911, resolve))

async function call(path, { method = "GET", body, token, key = pk } = {}) {
  const res = await fetch(base + path, { method, headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : { "x-publishable-api-key": key }) }, body: body ? JSON.stringify(body) : undefined })
  const text = await res.text()
  return { status: res.status, body: text ? JSON.parse(text) : {} }
}
const must = async (path, init) => { const r = await call(path, init); if (r.status !== 200) throw new Error(`${path} -> ${r.status} ${JSON.stringify(r.body).slice(0, 300)}`); return r.body }
const complete = (cart) => call(`/store/carts/${cart}/complete`, { method: "POST" })
const paystackSays = async (tx) => {
  const body = JSON.stringify({ event: "charge.success", data: tx })
  const res = await fetch(`${base}/hooks/payment/matlao-paystack_paystack`, { method: "POST", headers: { "content-type": "application/json", "x-paystack-signature": createHmac("sha512", paystackKey).update(body).digest("hex") }, body })
  check(res.status === 200, "Paystack's message is taken")
}

let token, product
try {
  ;({ token } = await must("/auth/user/emailpass", { method: "POST", body: { email: process.env.MEDUSA_ADMIN_EMAIL, password: process.env.MEDUSA_ADMIN_PASSWORD } }))
  const { sales_channels: [channel] } = await must("/admin/sales-channels?name=Matlao%20shop", { token })
  const { sales_channels: cetechShop } = await must("/admin/sales-channels?name=CETECH%20Next.js%20shop", { token })
  const { shipping_profiles: [profile] } = await must("/admin/shipping-profiles?type=default", { token })
  const { regions: [region] } = await must("/store/regions")
  const handle = `smoke-paystack-${Date.now()}`
  ;({ product } = await must("/admin/products", { method: "POST", token, body: {
    title: "Smoke test, declined then paid", handle, status: "published",
    options: [{ title: "Size", values: ["One"] }],
    variants: [{ title: "One", sku: handle, options: { Size: "One" }, manage_inventory: false, prices: [{ currency_code: "ghs", amount: 100 }] }],
    shipping_profile_id: profile.id, sales_channels: [{ id: channel.id }, ...cetechShop.map(({ id }) => ({ id }))], metadata: { smoke_test: true, company: "cb" },
  } }))

  // A basket whose Paystack page is open: the basket's id and Paystack's side of the payment.
  const atPaystack = async (key = pk) => {
    const must = async (path, init) => { const r = await call(path, { ...init, key }); if (r.status !== 200) throw new Error(`${path} -> ${r.status} ${JSON.stringify(r.body).slice(0, 300)}`); return r.body }
    const { cart } = await must("/store/carts", { method: "POST", body: { region_id: region.id, items: [{ variant_id: product.variants[0].id, quantity: 1 }] } })
    await must(`/store/carts/${cart.id}`, { method: "POST", body: { email: "smoke@example.test", shipping_address: { first_name: "Smoke", last_name: "Test", address_1: "1 Test Road", city: "Accra", country_code: "gh", phone: "0200000000" } } })
    const { shipping_options } = await must(`/store/shipping-options?cart_id=${cart.id}`)
    await must(`/store/carts/${cart.id}/shipping-methods`, { method: "POST", body: { option_id: shipping_options.find((o) => /^Pick up/.test(o.name)).id } })
    const { payment_collection } = await must("/store/payment-collections", { method: "POST", body: { cart_id: cart.id } })
    const started = await must(`/store/payment-collections/${payment_collection.id}/payment-sessions`, { method: "POST", body: { provider_id: "pp_matlao-paystack_paystack", data: { email: "smoke@example.test" } } })
    return { cart: cart.id, tx: txs.get(started.payment_collection.payment_sessions[0].data.paystackTxRef) }
  }

  for (const asked of [0, 1, 2]) {
    const { cart, tx } = await atPaystack()
    tx.status = "failed"
    for (let i = 0; i < asked; i++) {
      const r = await complete(cart)
      check(r.status !== 200 || r.body.type === "cart", `declined, basket completed (${i + 1}): no order (${r.status} ${r.body.message ?? r.body.error?.message})`)
    }
    tx.status = "success"
    const r = await complete(cart)
    check(r.body.type === "order", `declined, asked ${asked} times, then paid on the same page: ${r.body.type === "order" ? `order ${r.body.order.display_id}` : `${r.status} ${r.body.message}`}`)
    check((await complete(cart)).body.order?.id === r.body.order.id, "asked again: the same order")
    const { order } = await must(`/admin/orders/${r.body.order.id}?fields=id,payment_status`, { token })
    check(order.payment_status === "captured", "the order is paid")
    // The word a shop's figures need (M18), and nothing of the payment beside it.
    const mode = await must(`/store/orders/${order.id}/payment-mode`)
    check(JSON.stringify(mode) === '{"payment_mode":"test"}', "the shop reads that it was test money")
  }

  // A refund whose answer is lost is asked once: Paystack may have made it, and a second one is real money.
  const { orders: [last] } = await must("/admin/orders?limit=1&order=-created_at&fields=id,payment_collections.payments.id", { token })
  const refund = await call(`/admin/payments/${last.payment_collections[0].payments[0].id}/refund`, { method: "POST", token, body: { amount: 10 } })
  await new Promise((r) => setTimeout(r, 2000))
  check(refund.status !== 200 && refunds === 1, `a refund whose answer is lost: asked ${refunds} time, staff see an error (${refund.status})`)

  // From here the Bridge holds a message of the orders above and doesn't answer. No payment may wait for it.
  if (deafBridge) {
    for (let i = 0; i < 80 && !heldByBridge; i++) await new Promise((r) => setTimeout(r, 500))
    check(heldByBridge > 0, "the Bridge has a message and doesn't answer")
  }

  // The same receiver plays CETECH's own shop. Eight paid orders there are sixteen messages it never answers.
  if (deafBridge && process.env.CETECH_KEY) {
    for (let i = 0; i < 8; i++) {
      const { cart, tx } = await atPaystack(process.env.CETECH_KEY)
      tx.status = "success"
      const done = await call(`/store/carts/${cart}/complete`, { method: "POST", key: process.env.CETECH_KEY })
      if (done.body.type !== "order") throw new Error(`FAILED: CETECH's shop: no order (${done.status} ${JSON.stringify(done.body).slice(0, 200)})`)
    }
    console.log("ok  eight orders paid in CETECH's shop, which doesn't answer either")
  }

  // The shopper never comes back: only Paystack's message says that the second try worked.
  const away = await atPaystack()
  away.tx.status = "failed"
  await complete(away.cart)
  away.tx.status = "success"
  await paystackSays(away.tx)
  let order = null
  const since = Date.now()
  while (!order && Date.now() - since < 10_000) {
    order = (await must(`/admin/orders?limit=5&order=-created_at&fields=id,display_id,cart.id,payment_status`, { token })).orders.find((o) => o.cart?.id === away.cart) ?? null
    if (!order) await new Promise((r) => setTimeout(r, 500))
  }
  check(order, `declined, then paid, shopper gone: Paystack's message makes order ${order?.display_id} (${Math.round((Date.now() - since) / 1000)} s)`)

  // Paystack stops answering for a while: the basket is let go in time, and the order comes when it answers again.
  const quiet = await atPaystack()
  quiet.tx.status = "success"
  silent = true
  const asked = Date.now()
  const unanswered = await complete(quiet.cart)
  const waited = Math.round((Date.now() - asked) / 1000)
  silent = false
  check(unanswered.body.type !== "order" && waited < 25, `Paystack silent: an answer after ${waited} seconds, no order (${unanswered.status})`)
  check((await complete(quiet.cart)).body.type === "order", "Paystack answers again: the paid basket becomes an order")

  // A payment of another amount stays refused, also after a declined try.
  const wrong = await atPaystack()
  wrong.tx.status = "failed"
  await complete(wrong.cart)
  Object.assign(wrong.tx, { status: "success", amount: wrong.tx.amount - 1 })
  for (let i = 0; i < 2; i++) check((await complete(wrong.cart)).body.type !== "order", "one pesewa short: refused, no order")
  console.log("smoke paystack passed")
} finally {
  if (product) await call(`/admin/products/${product.id}`, { method: "DELETE", token })
  paystack.close()
  deafBridge?.close()
  deafBridge?.closeAllConnections()
  paystack.closeAllConnections()
}
