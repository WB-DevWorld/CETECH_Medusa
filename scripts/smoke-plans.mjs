// End-to-end check of Matlao's plan payments (CM-032) on a CI or local server, against a pretend
// Paystack and a pretend Matlao that run in this script. The server must be started with
// NODE_OPTIONS="--require ./scripts/fake-paystack.cjs" and the MATLAO_PLANS_* settings, after
// COMPANY_CODE=<PLANS_COMPANY, bpa if not given> medusa exec ./src/scripts/matlao-plans.ts. No real money or account is involved.
import { createHmac, randomUUID } from "node:crypto"
import { createServer } from "node:http"

const base = process.env.MEDUSA_URL ?? "http://localhost:9000"
const pk = process.env.MEDUSA_PUBLISHABLE_KEY
const secret = process.env.MATLAO_PLANS_SECRET
const paystackKey = process.env.PAYSTACK_SECRET_KEY
if (!pk || !secret || !paystackKey) throw new Error("MEDUSA_PUBLISHABLE_KEY, MATLAO_PLANS_SECRET and PAYSTACK_SECRET_KEY are needed")
if (process.env.MEDUSA_ENV === "production" || !/^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(base)) throw new Error("Refusing to run: this check is for a server on this machine only")

const check = (cond, msg) => { if (!cond) throw new Error("FAILED: " + msg); console.log("ok  " + msg) }
const bodyOf = async (req) => { const parts = []; for await (const p of req) parts.push(p); return Buffer.concat(parts).toString() }
const until = async (what, read, ok) => {
  let last
  for (let i = 0; i < 60; i++) { last = await read(); if (ok(last)) return last; await new Promise((r) => setTimeout(r, 500)) }
  throw new Error(`FAILED: ${what}: ${JSON.stringify(last)}`)
}

// ---- The pretend Paystack ----
const txs = new Map()
let refunds = 0
const paystack = createServer(async (req, res) => {
  const answer = (code, data) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify({ status: code < 400, message: "ok", data, meta: { pageCount: 1 } })) }
  const path = req.url.split("?")[0]
  if (req.headers.authorization !== `Bearer ${paystackKey}`) return answer(401, null)
  if (req.method === "POST" && path === "/transaction/initialize") {
    const b = JSON.parse(await bodyOf(req))
    if (b.email.startsWith("refused@")) { res.writeHead(400, { "content-type": "application/json" }); return res.end(JSON.stringify({ status: false, message: "Invalid Email Address Passed" })) }
    const tx = { id: txs.size + 1, reference: `ref${randomUUID().slice(0, 8)}`, status: "abandoned", amount: b.amount, currency: b.currency, email: b.email, callback_url: b.callback_url, metadata: JSON.parse(b.metadata) }
    txs.set(tx.reference, tx)
    return answer(200, { reference: tx.reference, access_code: "code", authorization_url: `https://checkout.paystack.com/${tx.reference}` })
  }
  if (path.startsWith("/transaction/verify/")) { const tx = txs.get(path.split("/").pop()); return answer(tx ? 200 : 404, tx) }
  if (req.method === "POST" && path === "/refund") { refunds++; return answer(200, { status: "pending", ...JSON.parse(await bodyOf(req)) }) }
  if (/^\/transaction\/\d+$/.test(path)) return answer(200, [...txs.values()].find((t) => String(t.id) === path.split("/").pop()))
  answer(200, [])
}).listen(9922, "127.0.0.1")

// ---- The pretend Matlao ----
const events = []
const matlao = createServer(async (req, res) => {
  const raw = await bodyOf(req)
  const signed = createHmac("sha256", secret).update(`${req.headers["x-medusa-timestamp"]}.${raw}`).digest("base64")
  events.push({ ...JSON.parse(raw), genuine: signed === req.headers["x-medusa-signature"], raw })
  res.end("{}")
}).listen(Number(new URL(process.env.MATLAO_PLANS_WEBHOOK_URL).port), "127.0.0.1")
const eventFor = (invoice, topic) => until(`${topic} message`, async () => events.find((e) => e.invoice_id === invoice && e.topic === topic), Boolean)

async function call(path, { method = "GET", body, headers = { authorization: `Bearer ${secret}` } } = {}) {
  const res = await fetch(base + path, { method, headers: { "content-type": "application/json", ...headers }, body: body ? JSON.stringify(body) : undefined })
  const text = await res.text()
  return { status: res.status, body: text ? JSON.parse(text) : {} }
}
const plans = "/matlao/plan-payments"
const ask = (over = {}) => ({ invoice_id: randomUUID(), plan: "Plus", interval: "monthly", kind: "new", amount_minor: 8000, currency: "GHS", email: "member@example.test", name: "Smoke Member", ...over })
const start = async (body) => { const r = await call(plans, { method: "POST", body }); if (r.status !== 200) throw new Error(`start -> ${r.status} ${JSON.stringify(r.body)}`); return r.body.plan_payment }
const read = async (id) => (await call(`${plans}/${id}`)).body.plan_payment
const recheck = async (id) => (await call(`${plans}/${id}/check`, { method: "POST" })).body.plan_payment
const paystackSays = async (tx) => {
  const body = JSON.stringify({ event: "charge.success", data: tx })
  const res = await fetch(`${base}/hooks/payment/matlao-paystack_paystack`, { method: "POST", headers: { "content-type": "application/json", "x-paystack-signature": createHmac("sha512", paystackKey).update(body).digest("hex") }, body })
  check(res.status === 200, "Paystack's webhook is taken")
}

try {
  const { body: { token } } = await call("/auth/user/emailpass", { method: "POST", headers: {}, body: { email: process.env.MEDUSA_ADMIN_EMAIL, password: process.env.MEDUSA_ADMIN_PASSWORD } })
  const admin = (path, init = {}) => call(path, { ...init, headers: { authorization: `Bearer ${token}` } })

  // Who may ask.
  for (const headers of [{}, { authorization: "Bearer wrong" }, { "x-publishable-api-key": pk }, { authorization: `Bearer ${token}` }]) {
    check((await call(plans, { method: "POST", body: ask(), headers })).status === 401, `refused without Matlao's secret (${Object.keys(headers)[0] ?? "nothing sent"})`)
  }
  const shelf = await call("/store/products?limit=100&fields=handle", { headers: { "x-publishable-api-key": pk } })
  check(shelf.status === 200 && !shelf.body.products.some((p) => p.handle.startsWith("matlao-plan")), "the shop's shelf does not show the plans")
  check((await call(plans, { method: "POST", body: ask({ plan: "Nope" }) })).status === 404, "a plan that is not set up is refused")
  check((await call(plans, { method: "POST", body: ask({ amount_minor: 1.5 }) })).status === 400, "an amount that is not whole pesewas is refused")
  const badEmail = await call(plans, { method: "POST", body: ask({ email: "refused@example.test" }) })
  check(badEmail.status === 400 && /email/.test(badEmail.body.message), `an email address that Paystack refuses is a clear 400: "${badEmail.body.message}"`)

  // A part-way upgrade: an odd amount, asked twice at once, paid, confirmed by Paystack's webhook.
  const upgrade = ask({ kind: "upgrade", amount_minor: 3317 })
  const [first, second] = await Promise.all([start(upgrade), start(upgrade)])
  check(first.payment_url && first.payment_url === second.payment_url && [...txs.values()].filter((t) => t.metadata.matlao_invoice === upgrade.invoice_id).length === 1, "asked twice at once: one Paystack page")
  check(first.status === "awaiting_payment" && first.order === null, "waiting for the member")
  check(first.payment_mode === "test", "a payment started with the test key says test")
  const tx = txs.get(first.reference)
  check(tx.amount === 3317 && tx.currency === "GHS", "Paystack is asked for exactly GHS 33.17")
  check(tx.callback_url === process.env.MATLAO_PLANS_RETURN_URL && tx.metadata.source === "matlao-plan", "the member returns to the plans page, and the payment is labelled a plan")
  check((await call(plans, { method: "POST", body: { ...upgrade, amount_minor: 3318 } })).status === 409, "the same invoice with another amount is refused")
  check((await recheck(upgrade.invoice_id)).status === "awaiting_payment", "checked before paying: still waiting")
  tx.status = "success"
  await paystackSays(tx)
  const paid = await until("the webhook makes the order", () => read(upgrade.invoice_id), (v) => v.status === "paid")
  check(paid.captured_minor === 3317 && paid.order.id && paid.payment_url === null, `paid: order ${paid.order.display_id}, 3317 pesewas`)
  check(paid.payment_mode === "test", "and still says test once paid")
  const told = await eventFor(upgrade.invoice_id, "plan.paid")
  check(told.genuine && !/example\.test|Smoke Member|3317/.test(told.raw), "Matlao is told, signed, with no personal details or amount")
  check((await start(upgrade)).order.id === paid.order.id, "asked again after paying: the same paid order")

  // What ERPNext's Bridge will read.
  const { body: { order } } = await admin(`/admin/orders/${paid.order.id}?fields=id,total,tax_total,shipping_total,sales_channel.name,items.variant_sku,items.product_id,items.requires_shipping,items.total,items.tax_lines.code`)
  check(Number(order.total) === 33.17 && Number(order.shipping_total) === 0 && order.sales_channel.name === "Matlao plans", "order: GHS 33.17, no delivery, in the Matlao plans channel")
  check(order.items.length === 1 && order.items[0].variant_sku === "MATLAO-PLAN-PLUS" && order.items[0].requires_shipping === false, "order line: SKU MATLAO-PLAN-PLUS, nothing to deliver")
  const { body: { product } } = await admin(`/admin/products/${order.items[0].product_id}?fields=id,metadata`)
  check(product.metadata.company === (process.env.PLANS_COMPANY ?? "bpa"), `the plan names its selling company: ${product.metadata.company}`)
  check(order.items[0].tax_lines.map((t) => t.code).sort().join() === "GETFUND,NHIL,VAT", "the tax inside the price is shown as VAT, NHIL and GETFund")

  // A wallet top-up goes the same way, and is never taken for a plan (CM-069).
  check((await call(plans, { method: "POST", body: ask({ plan: "Wallet" }) })).status === 400, "a top-up sent as a monthly plan is refused")
  const topUp = ask({ plan: "Wallet", interval: "once", kind: "top_up", amount_minor: 5000 })
  const topUpTx = txs.get((await start(topUp)).reference)
  topUpTx.status = "success"
  await paystackSays(topUpTx)
  const added = await until("the top-up's order", () => read(topUp.invoice_id), (v) => v.status === "paid")
  const { body: { order: topUpOrder } } = await admin(`/admin/orders/${added.order.id}?fields=id,total,items.variant_sku`)
  check(added.kind === "top_up" && Number(topUpOrder.total) === 50 && topUpOrder.items.length === 1 && topUpOrder.items[0].variant_sku === "MATLAO-PLAN-WALLET", "a wallet top-up of GHS 50 is one order with its own SKU")

  // A renewal whose webhook never arrives: Matlao's own check makes the order.
  const renewal = ask({ kind: "renewal" })
  const waiting = await start(renewal)
  txs.get(waiting.reference).status = "success"
  const [a, b] = await Promise.all([recheck(renewal.invoice_id), recheck(renewal.invoice_id)])
  const settled = await until("a lost webhook", () => recheck(renewal.invoice_id), (v) => v.status === "paid")
  check(settled.order.id !== paid.order.id && [a, b].every((v) => !v.order || v.order.id === settled.order.id), `lost webhook, checked twice at once: one new order, ${settled.order.display_id}`)

  // Another amount than asked is never a paid plan.
  const short = ask()
  const shortStart = await start(short)
  Object.assign(txs.get(shortStart.reference), { status: "success", amount: 100 })
  await paystackSays(txs.get(shortStart.reference))
  const refused = await recheck(short.invoice_id)
  check(refused.status === "refused" && refused.order === null, "a different amount is refused, and makes no order")

  // A part refund, then the rest, from Medusa Admin.
  const { body: { order: withPayment } } = await admin(`/admin/orders/${paid.order.id}?fields=payment_collections.payments.id`)
  const paymentId = withPayment.payment_collections[0].payments[0].id
  for (const [amount, status] of [[10, "partially_refunded"], [23.17, "refunded"]]) {
    const r = await admin(`/admin/payments/${paymentId}/refund`, { method: "POST", body: { amount } })
    if (r.status !== 200) throw new Error(`refund -> ${r.status} ${JSON.stringify(r.body)}`)
    check((await read(upgrade.invoice_id)).status === status, `GHS ${amount} refunded in Admin: Matlao reads "${status}"`)
  }
  check(refunds === 2 && (await eventFor(upgrade.invoice_id, "plan.refunded")).genuine, "Paystack made both refunds, and Matlao is told")
  check(!events.some((e) => e.invoice_id === short.invoice_id), "no message for the refused payment")

  // Each shop's basket keeps its own return page and label (CM-035), whatever the request says.
  const shop = async (path, body, key = pk) => { const r = await call(path, { method: "POST", body, headers: { "x-publishable-api-key": key } }); if (r.status !== 200) throw new Error(`${path} -> ${r.status} ${JSON.stringify(r.body)}`); return r.body }
  const { body: { sales_channels: [channel] } } = await admin("/admin/sales-channels?name=Matlao%20shop")
  const { body: { sales_channels: [cetech] } } = await admin("/admin/sales-channels?name=CETECH%20Next.js%20shop")
  const region = (await call("/store/regions", { headers: { "x-publishable-api-key": pk } })).body.regions.find((r) => r.currency_code === "ghs")
  const handle = `smoke-plans-${Date.now()}`
  const { body: { product: goods } } = await admin("/admin/products", { method: "POST", body: {
    title: "Smoke test goods", handle, status: "published", options: [{ title: "Size", values: ["One"] }],
    variants: [{ title: "One", sku: handle, options: { Size: "One" }, manage_inventory: false, prices: [{ currency_code: "ghs", amount: 50 }] }],
    sales_channels: [{ id: channel.id }, { id: cetech.id }], metadata: { smoke_test: true, company: "cb" },
  } })
  const basket = async (key, extra = {}) => {
    const { cart } = await shop("/store/carts", { region_id: region.id, email: "member@example.test", items: [{ variant_id: goods.variants[0].id, quantity: 1 }] }, key)
    const { payment_collection } = await shop("/store/payment-collections", { cart_id: cart.id }, key)
    const pay = () => call(`/store/payment-collections/${payment_collection.id}/payment-sessions`, { method: "POST", body: { provider_id: "pp_matlao-paystack_paystack", data: { email: "member@example.test", ...extra } }, headers: { "x-publishable-api-key": key } })
    return { cart, pay }
  }
  const pays = async (key, extra) => { const { pay } = await basket(key, extra); const r = await pay(); if (r.status !== 200) throw new Error(`payment -> ${r.status} ${JSON.stringify(r.body)}`); return [...txs.values()].pop() }
  const shopTx = await pays(pk)
  check(shopTx.amount === 5000 && shopTx.callback_url === process.env.PAYSTACK_CALLBACK_URL && shopTx.metadata.source === "matlao-shop", "a shop basket still returns to the shop page, labelled a shop payment")
  const keyOf = async (title) => (await admin(`/admin/api-keys?type=publishable&title=${encodeURIComponent(title)}`)).body.api_keys[0].token
  const cetechPk = await keyOf("CETECH Next.js API")
  const cetechReturn = process.env.PAYSTACK_CETECH_CALLBACK_URL
  const isCetech = (t) => t.callback_url === cetechReturn && t.metadata.source === "cetech-shop"
  check(cetechReturn && cetechReturn !== process.env.PAYSTACK_CALLBACK_URL && isCetech(await pays(cetechPk)), "a CETECH basket returns to CETECH's page, labelled CETECH")
  check(isCetech(await pays(cetechPk, { shop: "matlao-shop", purpose: "matlao-plan", callback_url: "https://elsewhere.example", source: "matlao-shop" })), "a CETECH basket's request cannot choose another page or label")
  const kept = await pays(pk, { shop: "cetech-shop", purpose: "matlao-plan" })
  check(kept.callback_url === process.env.PAYSTACK_CALLBACK_URL && kept.metadata.source === "matlao-shop", "nor can a Matlao basket's")
  const refusedEmail = await (await basket(pk, { email: "refused@example.test" })).pay()
  check(refusedEmail.status === 400 && /email/.test(refusedEmail.body.message), "a shop email address that Paystack refuses is a clear 400, not a server error")

  // A CETECH basket all the way: paid at Paystack, then an order in CETECH's own channel.
  const bought = await basket(cetechPk)
  const address = { first_name: "Smoke", last_name: "Test", address_1: "Test street", city: "Accra", country_code: "gh" }
  await shop(`/store/carts/${bought.cart.id}`, { shipping_address: address, billing_address: address }, cetechPk)
  const { body: { shipping_options } } = await call(`/store/shipping-options?cart_id=${bought.cart.id}`, { headers: { "x-publishable-api-key": cetechPk } })
  await shop(`/store/carts/${bought.cart.id}/shipping-methods`, { option_id: shipping_options.find((o) => o.amount === 0).id }, cetechPk)
  const started = await bought.pay()
  const boughtTx = [...txs.values()].pop()
  check(started.status === 200 && isCetech(boughtTx) && boughtTx.amount === 5000, "a CETECH basket with pickup starts its payment")
  boughtTx.status = "success"
  const done = await shop(`/store/carts/${bought.cart.id}/complete`, undefined, cetechPk)
  const { body: { order: sold } } = await admin(`/admin/orders/${done.order?.id}?fields=id,total,payment_status,sales_channel.name`)
  check(done.type === "order" && sold.sales_channel.name === "CETECH Next.js shop" && Number(sold.total) === 50 && sold.payment_status === "captured", "paid: one captured order in the CETECH channel")

  // An offer runs out while two customers are on Paystack's page (issue 78): whoever paid gets the order.
  const code = `SMOKEPAY${Date.now()}`
  const { body: { promotion } } = await admin("/admin/promotions", { method: "POST", body: {
    code, type: "standard", status: "active", is_automatic: false, limit: 1,
    application_method: { type: "percentage", target_type: "items", allocation: "across", value: 10, currency_code: "ghs" },
  } })
  const onOffer = async () => {
    const { cart, pay } = await basket(cetechPk)
    await shop(`/store/carts/${cart.id}`, { shipping_address: address, billing_address: address }, cetechPk)
    await shop(`/store/carts/${cart.id}/shipping-methods`, { option_id: shipping_options.find((o) => o.amount === 0).id }, cetechPk)
    await shop(`/store/carts/${cart.id}/promotions`, { promo_codes: [code] }, cetechPk)
    const { status } = await pay()
    const tx = [...txs.values()].pop()
    check(status === 200 && tx.amount === 4500, "a basket on offer starts its payment of GHS 45 at Paystack")
    return { id: cart.id, tx }
  }
  const [comesBack, closesPage] = [await onOffer(), await onOffer()]
  comesBack.tx.status = closesPage.tx.status = "success"
  check((await shop(`/store/carts/${comesBack.id}/complete`, undefined, cetechPk)).type === "order", "the first to pay takes the last use")
  await paystackSays(closesPage.tx)
  // Medusa makes this order at the second try and takes the first one back. A list read in that instant
  // can answer 500 (it reads the order and its lines one after the other), so then ask again.
  const orderOf = async () => (await admin(`/admin/orders?limit=5&order=-created_at&fields=id,total,payment_status,cart.id`)).body.orders?.find((o) => o.cart?.id === closesPage.id)
  const late = await until("an order for the second, by Paystack's message alone", orderOf, (o) => o?.payment_status === "captured")
  check(Number(late.total) === 45 && refunds === 2, `the second paid too and closed the page: one captured order of GHS ${late.total}, nothing refunded`)
  await admin(`/admin/promotions/${promotion.id}`, { method: "DELETE" })

  // A channel that is no known shop is refused, never sent to another shop's page.
  const { body: { sales_channel: other } } = await admin("/admin/sales-channels", { method: "POST", body: { name: `Smoke channel ${Date.now()}` } })
  const { body: { api_key: otherKey } } = await admin("/admin/api-keys", { method: "POST", body: { title: other.name, type: "publishable" } })
  await admin(`/admin/api-keys/${otherKey.id}/sales-channels`, { method: "POST", body: { add: [other.id] } })
  await admin(`/admin/products/${goods.id}`, { method: "POST", body: { sales_channels: [{ id: channel.id }, { id: cetech.id }, { id: other.id }] } })
  const before = txs.size
  const refusedShop = await (await basket(otherKey.token)).pay()
  check(refusedShop.status === 400 && /not set up for this shop/.test(refusedShop.body.message) && txs.size === before, "a channel that is no known shop is refused before Paystack is asked")
  await admin(`/admin/api-keys/${otherKey.id}/revoke`, { method: "POST", body: {} })
  await admin(`/admin/sales-channels/${other.id}`, { method: "DELETE" })
  await admin(`/admin/products/${goods.id}`, { method: "DELETE" })
  console.log("smoke plans passed")
} finally {
  paystack.close(); matlao.close(); paystack.closeAllConnections?.(); matlao.closeAllConnections?.()
}
