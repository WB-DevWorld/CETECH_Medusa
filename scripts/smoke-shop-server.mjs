// End-to-end check of what a shop's own server gets, on this machine only: the signed messages about CETECH's
// orders (CM-053), and each shop's totals of a day (CM-054). It plays Paystack, the Commerce Bridge and the
// CETECH shop, so the server must be started with NODE_OPTIONS="--require ./scripts/fake-paystack.cjs" and
// the settings of .github/workflows/commerce.yml, after src/scripts/matlao-plans.ts made the plans. It needs
// psql and DATABASE_URL, to move its own orders to days long ago where there is nothing else. No real money
// or account is involved.
//   MATLAO_KEY=pk_... CETECH_KEY=pk_... MEDUSA_ADMIN_EMAIL=... MEDUSA_ADMIN_PASSWORD=... node scripts/smoke-shop-server.mjs
import { deepEqual } from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { createHmac, randomUUID } from "node:crypto"
import { createServer } from "node:http"

const base = process.env.MEDUSA_URL ?? "http://localhost:9000"
if (process.env.MEDUSA_ENV === "production" || !/^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(base)) throw new Error("Refusing to run: this check is for a server on this machine only")
const { MATLAO_KEY, CETECH_KEY, PAYSTACK_SECRET_KEY, BRIDGE_WEBHOOK_SECRET, CETECH_ORDER_WEBHOOK_SECRET } = process.env
if (!process.env.DATABASE_URL || !process.env.SHOP_TOTALS_SECRETS || !process.env.MATLAO_PLANS_SECRET) throw new Error("DATABASE_URL, SHOP_TOTALS_SECRETS and MATLAO_PLANS_SECRET are needed")
if (!MATLAO_KEY || !CETECH_KEY || !PAYSTACK_SECRET_KEY || !BRIDGE_WEBHOOK_SECRET || !CETECH_ORDER_WEBHOOK_SECRET) throw new Error("MATLAO_KEY, CETECH_KEY, PAYSTACK_SECRET_KEY, BRIDGE_WEBHOOK_SECRET and CETECH_ORDER_WEBHOOK_SECRET are needed")

const check = (cond, msg) => { if (!cond) throw new Error("FAILED: " + msg); console.log("ok  " + msg) }
const pause = (ms) => new Promise((r) => setTimeout(r, ms))
const until = async (what, read, seconds = 40) => {
  for (let i = 0; i < seconds * 4; i++) { const found = await read(); if (found) return found; await pause(250) }
  throw new Error(`FAILED: ${what} did not come. The shop has: ${atShop.map((m) => `${m.topic} ${m.order.display_id} ${m.answered}`).join(", ")}`)
}
const bodyOf = async (req) => { const parts = []; for await (const p of req) parts.push(p); return Buffer.concat(parts).toString() }

// ---- The pretend Paystack ----
const txs = new Map()
const paystack = createServer(async (req, res) => {
  const answer = (data) => { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ status: true, message: "ok", data, meta: { pageCount: 1 } })) }
  const path = req.url.split("?")[0]
  if (req.method === "POST" && path === "/transaction/initialize") {
    const b = JSON.parse(await bodyOf(req))
    const tx = { id: 9000 + txs.size, reference: `ref${randomUUID().slice(0, 8)}`, status: "abandoned", domain: "test", amount: b.amount, currency: b.currency, metadata: JSON.parse(b.metadata) }
    txs.set(tx.reference, tx)
    return answer({ reference: tx.reference, access_code: "code", authorization_url: `https://checkout.paystack.com/${tx.reference}` })
  }
  if (path.startsWith("/transaction/verify/")) return answer(txs.get(path.split("/").pop()))
  // As at Paystack, the answer to a refund is about the refund, and Medusa keeps it over the transaction.
  if (req.method === "POST" && path === "/refund") return answer({ status: "pending", ...JSON.parse(await bodyOf(req)) })
  if (/^\/transaction\/\d+$/.test(path)) return answer([...txs.values()].find((t) => String(t.id) === path.split("/").pop()))
  answer([])
}).listen(9922, "127.0.0.1")
const paystackSays = async (tx) => {
  const body = JSON.stringify({ event: "charge.success", data: tx })
  const res = await fetch(`${base}/hooks/payment/matlao-paystack_paystack`, { method: "POST", headers: { "content-type": "application/json", "x-paystack-signature": createHmac("sha512", PAYSTACK_SECRET_KEY).update(body).digest("hex") }, body })
  check(res.status === 200, "Paystack's own message is taken")
}

// ---- The pretend Bridge (/hook) and CETECH shop (/shop) ----
const atShop = [], atBridge = []
/** What the shop answers a message; 200 unless a check says otherwise. */
let shopAnswers = () => 200
const receiver = createServer(async (req, res) => {
  const raw = await bodyOf(req)
  const shop = req.url === "/shop"
  const stamp = req.headers["x-medusa-timestamp"]
  const signed = createHmac("sha256", shop ? CETECH_ORDER_WEBHOOK_SECRET : BRIDGE_WEBHOOK_SECRET).update(`${stamp}.${raw}`).digest("base64")
  const event = JSON.parse(raw)
  const genuine = signed === req.headers["x-medusa-signature"] && Math.abs(Date.now() / 1000 - Number(stamp)) < 300 && req.headers["x-medusa-event-id"] === event.id && req.headers["x-medusa-topic"] === event.topic
  const answered = shop ? shopAnswers(event) : 200
  ;(shop ? atShop : atBridge).push({ ...event, genuine, raw, answered, at: Date.now() })
  res.writeHead(answered).end("{}")
}).listen(9911, "127.0.0.1")
const about = (list, order, topic) => list.filter((m) => m.order.id === order.id && (!topic || m.topic === topic))
const shopHears = (order, topic) => until(`${topic} for order ${order.display_id}`, () => about(atShop, order, topic).find((m) => m.answered === 200))

async function call(path, { method, body, key, token } = {}) {
  const headers = { "content-type": "application/json", ...(key ? { "x-publishable-api-key": key } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) }
  const res = await fetch(base + path, { method: method ?? (body ? "POST" : "GET"), headers, body: body && JSON.stringify(body) })
  const text = await res.text()
  if (!res.ok) throw new Error(`${path} -> ${res.status} ${text.slice(0, 300)}`)
  return text ? JSON.parse(text) : {}
}

try {
  const { token } = await call("/auth/user/emailpass", { body: { email: process.env.MEDUSA_ADMIN_EMAIL, password: process.env.MEDUSA_ADMIN_PASSWORD } })
  const admin = (path, body, method) => call(path, { token, body, method })
  const { stock_locations: [location] } = await admin("/admin/stock-locations?name=Consolidated%20Businesses%20store")
  const { sales_channels } = await admin("/admin/sales-channels?limit=100")
  const { shipping_profiles: [profile] } = await admin("/admin/shipping-profiles?type=default")
  const region = (await call("/store/regions", { key: CETECH_KEY })).regions.find((r) => r.currency_code === "ghs")
  const run = Date.now(), sku = `shop-server-${run}`
  const { product } = await admin("/admin/products", {
    title: "Shop server test (not for sale)", handle: sku, status: "published", options: [{ title: "Size", values: ["One"] }],
    variants: [{ title: "One", sku, options: { Size: "One" }, manage_inventory: false, prices: [{ currency_code: "ghs", amount: 50 }] }],
    shipping_profile_id: profile.id, sales_channels: sales_channels.filter((c) => ["Matlao shop", "CETECH Next.js shop"].includes(c.name)).map((c) => ({ id: c.id })), metadata: { smoke_test: true, company: "cb" },
  })

  // Each order has its own buyer: a person may have one unpaid Mobile Money order at a time (CM-045).
  let buyers = 0
  const words = [] // personal details that no message may hold
  async function basket(key, provider, quantity = 1) {
    const n = ++buyers
    const email = `shop-server-${run}-${n}@example.test`, phone = `0201${String(run + n).slice(-6)}`
    const shipping_address = { first_name: "Akosua", last_name: "Smoke", address_1: "7 Hidden Road", city: "Accra", country_code: "gh", phone }
    words.push(email, phone, "Akosua", "Hidden Road")
    const { cart } = await call("/store/carts", { key, body: { region_id: region.id, email, items: [{ variant_id: product.variants[0].id, quantity }], shipping_address, billing_address: shipping_address } })
    const { shipping_options } = await call(`/store/shipping-options?cart_id=${cart.id}`, { key })
    await call(`/store/carts/${cart.id}/shipping-methods`, { key, body: { option_id: shipping_options.find((o) => o.amount === 0).id } })
    const { payment_collection } = await call("/store/payment-collections", { key, body: { cart_id: cart.id } })
    await call(`/store/payment-collections/${payment_collection.id}/payment-sessions`, { key, body: { provider_id: provider, data: { email } } })
    return cart.id
  }
  const orderFields = "id,display_id,status,payment_status,fulfillment_status,*items,payment_collections.payments.id"
  const read = async (id) => (await admin(`/admin/orders/${id}?fields=${orderFields}`)).order
  const complete = async (key, cart) => {
    const done = await call(`/store/carts/${cart}/complete`, { key, method: "POST" })
    if (done.type !== "order") throw new Error(`FAILED: no order: ${JSON.stringify(done).slice(0, 300)}`)
    return read(done.order.id)
  }
  const momo = async (key) => complete(key, await basket(key, "pp_momo_momo"))
  /** Paid at the pretend Paystack; `change` is what else Paystack says about it. */
  async function paystackPaid(quantity = 1, change = {}) {
    const cart = await basket(CETECH_KEY, "pp_matlao-paystack_paystack", quantity)
    const tx = Object.assign([...txs.values()].pop(), { status: "success" }, change)
    return { cart, tx }
  }
  const paymentOf = (order) => order.payment_collections[0].payments[0].id
  const capture = (order, amount) => admin(`/admin/payments/${paymentOf(order)}/capture`, amount ? { amount } : {})
  const refund = (order, amount) => admin(`/admin/payments/${paymentOf(order)}/refund`, { amount })
  const cancel = (order) => admin(`/admin/orders/${order.id}/cancel`, {})
  const linesOf = (order) => order.items.map((i) => ({ id: i.id, quantity: i.quantity }))
  async function pack(order, metadata) {
    await admin(`/admin/orders/${order.id}/fulfillments`, { location_id: location.id, items: linesOf(order), ...(metadata ? { metadata } : {}) })
    const { order: { fulfillments } } = await admin(`/admin/orders/${order.id}?fields=fulfillments.id,fulfillments.canceled_at,fulfillments.metadata`)
    return fulfillments.find((f) => !f.canceled_at)
  }
  async function send(order, labels, metadata) {
    const items = linesOf(order)
    const parcel = await pack(order, metadata)
    await admin(`/admin/orders/${order.id}/fulfillments/${parcel.id}/shipments`, { items, labels })
    return parcel.id
  }

  // 1. Paystack: the customer comes back, and Paystack's own message follows. Then a parcel and a part refund.
  const first = await paystackPaid(2)
  const a = await complete(CETECH_KEY, first.cart)
  await paystackSays(first.tx)
  const paid = await shopHears(a, "order.paid")
  check(a.payment_status === "captured" && paid.payment_id === paymentOf(a) && paid.order.payment_status === "captured", `Paystack: the shop hears that order ${a.display_id} is paid`)
  await shopHears(a, "order.placed")
  await shopHears(a, "order.placed")
  const link = "https://courier.example/track/SHOP-1"
  const parcel = await send(a, [{ tracking_number: "SHOP-1", tracking_url: link, label_url: link }, { tracking_number: "SHOP-2", tracking_url: "#", label_url: "#" }])
  const sent = await shopHears(a, "order.sent")
  check(sent.fulfillment_id === parcel && sent.tracking[0].url === link && sent.tracking[1].number === "SHOP-2" && sent.tracking[1].url === null, "sent, with the tracking link where there is one")
  await refund(a, 30)
  const back = await shopHears(a, "order.refunded")
  check(/^ref_/.test(back.refund_id) && back.order.payment_status === "partially_refunded", "a part refund, with its id")

  // 2. Paystack: the customer closed the page, so only Paystack's message makes the order. Then it is cancelled.
  const second = await paystackPaid(1, { domain: "live" })
  await paystackSays(second.tx)
  const b = await until("the order made by Paystack's message", async () => {
    const { orders } = await admin("/admin/orders?limit=5&order=-created_at&fields=id,cart.id")
    const made = orders.find((o) => o.cart?.id === second.cart)
    const order = made && await read(made.id)
    return order?.payment_collections[0]?.payments.length && order // the order is written before its payment
  })
  await shopHears(b, "order.paid")
  await cancel(b)
  const undone = await shopHears(b, "order.canceled")
  check(undone.order.status === "canceled" && undone.order.canceled_at && undone.order.payment_status === "refunded", "cancelled after paying: the message says the money went back")

  // 3. Mobile Money, taken in two parts, while the shop answers 500 to its "paid" message.
  const c = await momo(CETECH_KEY)
  await shopHears(c, "order.placed")
  await capture(c, 20)
  await pause(3000)
  check(!about(atShop, c, "order.paid").length, "a part of the money: not paid yet")
  shopAnswers = (m) => (m.topic === "order.paid" && about(atShop, c, "order.paid").length === 0 ? 500 : 200)
  await capture(c, 30)
  const refusedOnce = await until("the first try", () => about(atShop, c, "order.paid")[0])
  check(refusedOnce.answered === 500 && (await read(c.id)).payment_status === "captured", "the shop answers 500: the order is paid all the same")
  await until("the Bridge's own messages", () => about(atBridge, c, "payment.captured").length === 2)
  check(!about(atShop, c, "order.paid").some((m) => m.answered === 200), "and the Bridge has its own message before the shop is asked again")
  const taken = await shopHears(c, "order.paid")
  check(taken.id === refusedOnce.id && taken.raw === refusedOnce.raw && taken.at - refusedOnce.at > 10_000, `tried again after ${Math.round((taken.at - refusedOnce.at) / 1000)}s: the same message with the same id`)
  await pause(1500)
  check(about(atBridge, c, "payment.captured").length === 2 && about(atShop, c, "order.placed").length === 1, "nobody else is told again")

  // 4. Mobile Money that never came; the shop refuses the message at first (404).
  const d = await momo(CETECH_KEY)
  shopAnswers = (m) => (m.topic === "order.canceled" ? 404 : 200)
  await cancel(d)
  await until("the cancellation", () => about(atShop, d, "order.canceled").length)
  check((await read(d.id)).status === "canceled" && (await read(d.id)).payment_status === "canceled", "a refused message changes nothing: the order is cancelled")
  shopAnswers = () => 200

  // 5. An order the customer collects. Only a fulfilment with the Bridge's mark is ready, whoever made another.
  const f = await momo(CETECH_KEY)
  await capture(f)
  await shopHears(f, "order.paid")
  const mark = { cetech_ready_to_collect: `pickup-ready:${f.id}:TEST-1`, cetech_collect_by: "2027-01-04" }
  const undo = (parcel) => admin(`/admin/orders/${f.id}/fulfillments/${parcel.id}/cancel`, {})
  await undo(await pack(f))
  const early = await pack(f, mark)
  const ready = await shopHears(f, "order.ready_to_collect")
  check(ready.fulfillment_id === early.id && early.metadata.cetech_collect_by === "2027-01-04" && !ready.raw.includes("2027-01-04"), "ready to collect, with the fulfilment that holds the last day")
  check(about(atShop, f, "order.ready_to_collect").length === 1, "a fulfilment without the Bridge's mark says nothing")
  // Taken back while the shop could not answer: the later try finds nothing to tell.
  await undo(early)
  shopAnswers = (x) => (x.topic === "order.ready_to_collect" ? 500 : 200)
  const missed = await pack(f, mark)
  const notTaken = await until("the try that the shop did not take", () => about(atShop, f, "order.ready_to_collect")[1])
  await undo(missed)
  shopAnswers = () => 200
  const again = await pack(f, mark)
  const remade = await until("the message about the new fulfilment", () => about(atShop, f, "order.ready_to_collect").find((x) => x.fulfillment_id === again.id))
  check(new Set([ready.id, notTaken.id, remade.id]).size === 3, "taken back and made again: told again, with its own id")
  await admin(`/admin/orders/${f.id}/fulfillments/${again.id}/mark-as-delivered`, {})
  check((await read(f.id)).fulfillment_status === "delivered", "collected")

  // 6. The same life for a Matlao order: the Bridge hears all of it, the CETECH shop nothing.
  const m = await momo(MATLAO_KEY)
  await capture(m)
  await send(m, [], { cetech_ready_to_collect: "pickup-ready:TEST-2" })
  await refund(m, 10)
  const m2 = await momo(MATLAO_KEY)
  await cancel(m2)
  await until("the Bridge's messages for Matlao's orders", () => ["order.placed", "payment.captured", "payment.refunded"].every((t) => about(atBridge, m, t).length) && about(atBridge, m2, "order.canceled").length)
  await pause(18_000) // longer than the wait before a second try, so that a repeat would show
  check(!about(atShop, m).length && !about(atShop, m2).length, "the CETECH shop hears nothing of Matlao's orders")

  const told = (order) => about(atShop, order).map((x) => x.topic).sort().join(" ")
  check(told(a) === "order.paid order.placed order.refunded order.sent", `order ${a.display_id}, each once: ${told(a)}`)
  check(told(b) === "order.canceled order.paid order.placed", `order ${b.display_id}, each once: ${told(b)}`)
  check(told(c) === "order.paid order.paid order.placed", `order ${c.display_id}, paid sent twice because of the 500: ${told(c)}`)
  check(told(d) === "order.canceled order.canceled order.placed", `order ${d.display_id}, a 404 is tried again too: ${told(d)}`)
  check(told(f) === "order.paid order.placed order.ready_to_collect order.ready_to_collect order.ready_to_collect", `order ${f.display_id}, collected: never "sent", and nothing about the one taken back: ${told(f)}`)
  check(atShop.every((x) => x.genuine), "every message has the shop's own signature, id and topic")
  check(new Set(atShop.map((x) => x.id)).size === atShop.length - 2, "every message has its own id, except the two that were tried again")
  check(!words.some((w) => atShop.some((x) => x.raw.includes(w))), "no names, emails, phones or addresses in any message")

  // ---- The totals of a day (CM-054) ----
  const secrets = JSON.parse(process.env.SHOP_TOTALS_SECRETS)
  const ask = async (shop, query = "", authorization = `Bearer ${secrets[shop]}`, extra = {}) => {
    const res = await fetch(`${base}/shops/${shop}/totals${query}`, { headers: { ...(authorization ? { authorization } : {}), ...extra } })
    return { status: res.status, text: await res.text() }
  }
  const sql = (q) => execFileSync("psql", [process.env.DATABASE_URL, "-v", "ON_ERROR_STOP=1", "-qAtc", q], { encoding: "utf8" }).trim()

  // Who may ask.
  for (const [who, answer] of Object.entries({
    "no secret": await ask("cetech-shop", "", null),
    "a wrong secret": await ask("cetech-shop", "", "Bearer wrong"),
    "the other shop's secret": await ask("cetech-shop", "", `Bearer ${secrets["matlao-shop"]}`),
    "this shop's secret at the other shop": await ask("matlao-shop", "", `Bearer ${secrets["cetech-shop"]}`),
    "a shop nobody has": await ask("constructor", "", `Bearer ${secrets["cetech-shop"]}`),
    "a publishable key": await ask("cetech-shop", "", null, { "x-publishable-api-key": CETECH_KEY }),
    "a staff member's session": await ask("cetech-shop", "", `Bearer ${token}`),
  })) check(answer.status === 401 && answer.text === '{"type":"unauthorized","message":"Unauthorized"}', `${who} gets nothing`)
  for (const path of ["/admin/orders", "/matlao/plan-payments/x", "/store/orders"]) {
    const { status } = await fetch(base + path, { headers: { authorization: `Bearer ${secrets["cetech-shop"]}` } })
    check(status === 400 || status === 401, `a shop's secret opens nothing else: ${path} -> ${status}`)
  }
  for (const wrong of ["?from=2026-02-30", "?from=yesterday", "?to=2026-01-01", "?from=2026-01-02&to=2026-01-01", "?from=2026-01-01&to=2026-04-03", "?from=2026-01-01&from=2026-01-02"]) {
    check((await ask("cetech-shop", wrong)).status === 400, `${wrong} is refused`)
  }
  const today = JSON.parse((await ask("cetech-shop")).text)
  check(today.days.length === 1 && today.days[0].day === new Date().toISOString().slice(0, 10), "without days it answers today")

  // Two more orders: one in dollars, and a Matlao plan.
  const e = await complete(CETECH_KEY, (await paystackPaid()).cart)
  sql(`update payment set currency_code = 'usd' where id = '${paymentOf(e)}'`) // only its currency matters here
  const invoice = randomUUID()
  const asMatlao = (path, body) => call(path, { token: process.env.MATLAO_PLANS_SECRET, body, method: body ? "POST" : "GET" })
  await asMatlao("/matlao/plan-payments", { invoice_id: invoice, plan: "Plus", interval: "monthly", kind: "new", amount_minor: 8000, currency: "GHS", email: "member@example.test", name: null })
  Object.assign([...txs.values()].pop(), { status: "success" })
  const plan = await until("the plan's order", async () => {
    const { plan_payment } = await call(`/matlao/plan-payments/${invoice}/check`, { token: process.env.MATLAO_PLANS_SECRET, method: "POST" })
    return plan_payment.status === "paid" && read(plan_payment.order.id)
  })

  // Five days long ago, other ones at each run. An order's own moment ends the first day or starts the second.
  const start = Date.UTC(2000, 0, 3) + (Math.floor(run / 1000) % 1200) * 5 * 86_400_000
  const day = Array.from({ length: 5 }, (_, i) => new Date(start + i * 86_400_000).toISOString().slice(0, 10))
  const lastMoment = (i) => `${day[i]}T23:59:59.999Z`, midnight = (i) => `${day[i]}T00:00:00Z`
  /** Moves what happened to one order: when it was placed, each capture, the refunds, the cancellation. */
  const move = (order, { placed, captures = [], refunds, cancelled }) => {
    const payment = paymentOf(order)
    sql([
      `update "order" set created_at = '${placed}'${cancelled ? `, canceled_at = '${cancelled}'` : ""} where id = '${order.id}'`,
      ...captures.map((at, i) => `update capture set created_at = '${at}' where id = (select id from capture where payment_id = '${payment}' order by id limit 1 offset ${i})`),
      ...(captures.length ? [`update payment set captured_at = '${captures.at(-1)}' where id = '${payment}'`] : []),
      ...(refunds ? [`update refund set created_at = '${refunds}' where payment_id = '${payment}'`] : []),
    ].join("; "))
  }
  move(a, { placed: midnight(0), captures: [midnight(0)], refunds: midnight(2) }) // test, 100, 30 back
  move(b, { placed: lastMoment(0), captures: [midnight(1)], refunds: midnight(3), cancelled: midnight(3) }) // live, 50, all back
  move(c, { placed: lastMoment(0), captures: [midnight(1), lastMoment(2)] }) // Mobile Money, 20 and 30
  move(d, { placed: midnight(1), cancelled: lastMoment(1) }) // Mobile Money that never came
  move(e, { placed: midnight(1), captures: [midnight(1)] }) // test, 50 dollars
  move(m, { placed: midnight(0), captures: [midnight(0)], refunds: midnight(0) }) // Matlao, 50, 10 back
  move(m2, { placed: midnight(0), cancelled: midnight(0) }) // Matlao
  move(plan, { placed: midnight(0), captures: [midnight(0)] }) // a Matlao plan
  const line = (payment, mode, [placed, paid, cancelled], ...money) => ({ payment, mode, orders: { placed, paid, cancelled }, money: money.map(([currency, paid, refunded]) => ({ currency, paid, refunded })) })
  const same = async (shop, query, expected, words) => {
    const { status, text } = await ask(shop, query)
    if (status !== 200) throw new Error(`FAILED: ${shop} ${query} -> ${status} ${text}`)
    deepEqual(JSON.parse(text).days, expected, words)
    check(true, words)
    return text
  }
  const expected = [
    { day: day[0], lines: [line("momo", "not_marked", [1, 0, 0]), line("paystack", "live", [1, 0, 0]), line("paystack", "test", [1, 1, 0], ["GHS", 100, 0])] },
    { day: day[1], lines: [line("momo", "not_marked", [1, 0, 1], ["GHS", 20, 0]), line("paystack", "live", [0, 1, 0], ["GHS", 50, 0]), line("paystack", "test", [1, 1, 0], ["USD", 50, 0])] },
    { day: day[2], lines: [line("momo", "not_marked", [0, 1, 0], ["GHS", 30, 0]), line("paystack", "test", [0, 0, 0], ["GHS", 0, 30])] },
    { day: day[3], lines: [line("paystack", "live", [0, 0, 1], ["GHS", 0, 50])] },
    { day: day[4], lines: [] },
  ]
  const answer = await same("cetech-shop", `?from=${day[0]}&to=${day[4]}`, expected, "CETECH's five days are exactly the orders made here: placed, paid, part refunded, taken in parts, cancelled after paying")
  await same("cetech-shop", `?from=${day[1]}`, [expected[1]], "one day alone is the same as in the five")
  await same("matlao-shop", `?from=${day[0]}`, [{ day: day[0], lines: [line("momo", "not_marked", [2, 1, 1], ["GHS", 50, 10])] }], "Matlao's day has its own two orders, and not its plan's payment")
  check(!words.some((w) => answer.includes(w)) && !/order_|pay_|cus_/.test(answer), "no names, contact details or ids in the totals")

  await admin(`/admin/products/${product.id}`, undefined, "DELETE")
  console.log("smoke shop server passed")
} finally {
  for (const server of [paystack, receiver]) { server.close(); server.closeAllConnections() }
}
