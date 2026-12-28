// CI and local work only: the whole buying journey in both shops, from the Bridge's product to delivery, return
// and refund, and the moments where two things happen at once or Paystack doesn't answer (CM-068).
// Plays Paystack (scripts/fake-paystack.cjs sends the server's calls here), the Commerce Bridge and CETECH's
// own shop. The server must run with BRIDGE_WEBHOOK_URL=http://localhost:9911/hook and
// CETECH_ORDER_WEBHOOK_URL=http://localhost:9911/shop. All checks run; the end says which ones failed.
//   MATLAO_KEY=pk_... CETECH_KEY=pk_... BRIDGE_SECRET_KEY=sk_... PAYSTACK_SECRET_KEY=sk_test_... \
//   MEDUSA_ADMIN_EMAIL=... MEDUSA_ADMIN_PASSWORD=... node scripts/smoke-journey.mjs
import { createHmac, randomUUID } from "node:crypto"
import { createServer } from "node:http"

const env = process.env, base = env.MEDUSA_URL ?? "http://localhost:9000"
if (env.MEDUSA_ENV === "production" || !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) throw new Error("Refusing to run: this check is for a server on this machine only")
for (const name of ["MATLAO_KEY", "CETECH_KEY", "BRIDGE_SECRET_KEY", "PAYSTACK_SECRET_KEY"]) if (!env[name]) throw new Error(`${name} is needed`)

const failed = []
const check = (cond, msg) => { if (!cond) failed.push(msg); console.log(`${cond ? "ok " : "FAILED "} ${msg}`) }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const until = async (test, ms = 8000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(150)) if (await test()) return true; return false }
const bodyOf = async (req) => { const parts = []; for await (const part of req) parts.push(part); return Buffer.concat(parts).toString() }

// ---- The pretend Paystack ----
const stamp = Date.now(), txs = new Map(), refunds = []
let paystackRefunds = "answers" // or "refuses", or "lost": made, but the answer never arrives
const paystack = createServer(async (req, res) => {
  const answer = (data, code = 200, message = "ok") => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify({ status: code < 400, message, data, meta: { pageCount: 1 } })) }
  const url = new URL(req.url, "http://paystack"), path = url.pathname, last = path.split("/").pop()
  if (path === "/transaction/initialize") {
    const body = JSON.parse(await bodyOf(req))
    const tx = { id: stamp + txs.size, reference: `ref${randomUUID().slice(0, 8)}`, status: "abandoned", domain: "test", amount: body.amount, currency: body.currency, metadata: JSON.parse(body.metadata) }
    txs.set(tx.reference, tx)
    return answer({ reference: tx.reference, access_code: "code", authorization_url: `https://checkout.paystack.com/${tx.reference}` })
  }
  if (path.startsWith("/transaction/verify/")) return answer(txs.get(last), txs.has(last) ? 200 : 404)
  if (/^\/transaction\/\d+$/.test(path)) return answer([...txs.values()].find((t) => String(t.id) === last))
  if (path === "/refund" && req.method === "GET") return answer(refunds.filter((r) => String(r.transaction) === url.searchParams.get("transaction")))
  if (path === "/refund") {
    const { transaction, amount } = JSON.parse(await bodyOf(req))
    if (paystackRefunds === "refuses") return answer(null, 400, "Your balance is not enough to fulfil this request")
    const refund = { id: stamp + 500_000 + refunds.length, transaction, amount, status: "pending", domain: "test" }
    refunds.push(refund)
    return paystackRefunds === "lost" ? req.socket.destroy() : answer(refund)
  }
  answer([])
})
const sentBack = (tx) => refunds.filter((r) => r.transaction === tx.id).map((r) => r.amount / 100)

// ---- The pretend Bridge and shop ----
const heard = []
const receiver = createServer(async (req, res) => { heard.push({ at: req.url, ...JSON.parse(await bodyOf(req)) }); res.end("{}") })
const topics = (order, at) => heard.filter((m) => m.at === at && m.order?.id === order.id).map((m) => m.topic)

let staff
const keys = { matlao: env.MATLAO_KEY, cetech: env.CETECH_KEY }
async function raw(path, body, who = "staff", method = body ? "POST" : "GET") {
  const headers = { "content-type": "application/json" }
  if (who === "bridge") headers.authorization = `Basic ${Buffer.from(`${env.BRIDGE_SECRET_KEY}:`).toString("base64")}`
  else if (keys[who]) headers["x-publishable-api-key"] = keys[who]
  else if (staff) headers.authorization = `Bearer ${staff}`
  const res = await fetch(base + path, { method, headers, body: body && JSON.stringify(body) })
  const text = await res.text()
  return { status: res.status, body: text ? JSON.parse(text) : {} }
}
async function call(path, ...rest) {
  const { status, body } = await raw(path, ...rest)
  if (status >= 300) throw new Error(`${path} -> ${status} ${JSON.stringify(body).slice(0, 300)}`)
  return body
}

const products = []
let store, profile, region, channels
async function product(price, stock) {
  const sku = `JOURNEY-${stamp}-${products.length}`
  const { product: p } = await call("/admin/products?fields=id,*variants,*variants.inventory_items", {
    title: `Smoke journey ${products.length + 1} (not for sale)`, handle: sku.toLowerCase(), external_id: `PIM-${sku}`, status: "draft", options: [{ title: "Size", values: ["One"] }],
    variants: [{ title: "One", sku, options: { Size: "One" }, manage_inventory: true, prices: [{ currency_code: "ghs", amount: price }] }],
    shipping_profile_id: profile, sales_channels: channels.map((id) => ({ id })), metadata: { company: "cb", smoke_test: true },
  }, "bridge")
  products.push(p.id)
  const item = p.variants[0].inventory_items[0].inventory_item_id
  await call(`/admin/inventory-items/${item}/location-levels`, { location_id: store, stocked_quantity: stock }, "bridge")
  return { id: p.id, variant: p.variants[0].id, item, price }
}
/** Pieces on the shelf / promised to orders. */
const stock = async (p) => {
  const level = (await call(`/admin/inventory-items/${p.item}?fields=location_levels.*`)).inventory_item.location_levels.find((l) => l.location_id === store)
  return `${level.stocked_quantity}/${level.reserved_quantity}`
}

let shoppers = 0
async function basket(shop, lines, delivered = false) {
  const email = `journey-${stamp}-${++shoppers}@example.test`
  const address = { first_name: "Ama", last_name: "Test", address_1: "1 Test Road", city: "Accra", province: "Greater Accra", country_code: "gh", phone: `02${String(stamp + shoppers).slice(-8)}` }
  const { cart } = await call("/store/carts", { region_id: region, email, shipping_address: address, billing_address: address, items: lines.map(([p, quantity]) => ({ variant_id: p.variant, quantity })) }, shop)
  const { shipping_options } = await call(`/store/shipping-options?cart_id=${cart.id}`, undefined, shop)
  const option = shipping_options.find((o) => delivered ? o.amount > 0 : /^Pick up/.test(o.name))
  const { cart: ready } = await call(`/store/carts/${cart.id}/shipping-methods`, { option_id: option.id }, shop)
  return { id: cart.id, email, shop, total: ready.total, delivery: option.amount }
}
async function startPayment(b, provider_id = "pp_matlao-paystack_paystack") {
  const { payment_collection } = await call("/store/payment-collections", { cart_id: b.id }, b.shop)
  const started = await call(`/store/payment-collections/${payment_collection.id}/payment-sessions`, { provider_id, data: { email: b.email } }, b.shop)
  return txs.get(started.payment_collection.payment_sessions[0].data?.paystackTxRef)
}
const complete = (b) => raw(`/store/carts/${b.id}/complete`, undefined, b.shop, "POST")
const paystackSays = (tx) => {
  const body = JSON.stringify({ event: "charge.success", data: tx })
  return fetch(`${base}/hooks/payment/matlao-paystack_paystack`, { method: "POST", headers: { "content-type": "application/json", "x-paystack-signature": createHmac("sha512", env.PAYSTACK_SECRET_KEY).update(body).digest("hex") }, body })
}
const read = async (id) => (await call(`/admin/orders/${id}?fields=id,display_id,status,payment_status,fulfillment_status,total,cart.id,*items,*items.detail,*fulfillments,*payment_collections.payments,*payment_collections.payments.refunds`)).order
const paidBack = (order) => order.payment_collections.flatMap((c) => c.payments).flatMap((p) => p.refunds ?? []).reduce((sum, r) => sum + r.amount, 0)
const next = async (order) => (await call(`/admin/orders/${order.id}/next-step`)).next_step
async function paidOrder(shop, lines, delivered) {
  const b = await basket(shop, lines, delivered)
  const tx = await startPayment(b)
  tx.status = "success"
  const done = await complete(b)
  if (done.body.type !== "order") throw new Error(`no order: ${JSON.stringify(done.body).slice(0, 300)}`)
  return { ...await read(done.body.order.id), tx, b }
}
const pack = (order, items, note, who = "bridge") => raw(`/admin/orders/${order.id}/fulfillments?fields=id,*fulfillments`, { items, location_id: store, metadata: note && { erpnext_delivery_note: note } }, who)
const cancel = (order) => raw(`/admin/orders/${order.id}/cancel`, {})
const said = (r) => `${r.status}${r.body.message ? ` ${r.body.message}` : ""}`

async function toDeliveryAndBack(shop) {
  const drill = await product(100, 20), tape = await product(10, 20)
  const unseen = await raw(`/store/products/${drill.id}`, undefined, shop)
  for (const p of [drill, tape]) await call(`/admin/products/${p.id}`, { status: "published" })
  check(unseen.status === 404 && (await raw(`/store/products/${drill.id}`, undefined, shop)).status === 200, "the Bridge's product is hidden until a person publishes it")
  let order = await paidOrder(shop, [[drill, 3], [tape, 2]], true)
  check(order.total === 320 + order.b.delivery && order.tx.amount === order.total * 100 && order.payment_status === "captured", `paid GHS ${order.total} with GHS ${order.b.delivery} delivery, the same at Paystack`)
  check(await stock(drill) === "20/3" && await stock(tape) === "20/2", "its pieces are promised to it")
  check((await next(order)).key === "pack", "staff read: pack it in ERPNext")
  const [drills, tapes] = [100, 10].map((price) => order.items.find((i) => i.unit_price === price).id)
  const [first, second] = [[{ id: drills, quantity: 2 }], [{ id: drills, quantity: 1 }, { id: tapes, quantity: 2 }]]
  check((await pack(order, [{ id: drills, quantity: 4 }])).status === 400 && await stock(drill) === "20/3", "more than was ordered can't be packed")
  const parcels = []
  for (const [i, items] of [first, second].entries()) {
    const packed = await pack(order, items, `DN-${stamp}-${shop}-${i}`)
    const parcel = packed.body.order?.fulfillments.find((f) => !parcels.includes(f.id))?.id
    parcels.push(parcel)
    if (!i) check(/must be canceled/.test((await cancel(order)).body.message), "an order with a parcel on its way can't be cancelled")
    await call(`/admin/orders/${order.id}/fulfillments/${parcel}/shipments`, { items, labels: [{ tracking_number: `T${i}`, tracking_url: "https://track.example/1", label_url: "#" }] }, "bridge")
    check((await next(order)).key === (i ? "deliver" : "pack"), `parcel ${i + 1} is sent; staff read what comes next`)
    await call(`/admin/orders/${order.id}/fulfillments/${parcel}/mark-as-delivered`, {}, "bridge")
    check((await next(order)).key === (i ? "done" : "pack"), `parcel ${i + 1} is delivered`)
  }
  const again = await pack(order, second, `DN-${stamp}-${shop}-1`)
  check(again.status === 200 && again.body.order.fulfillments.length === 2, `the Bridge asks again for a parcel that is there: the order as it is, no error (${said(again)})`)
  check(await stock(drill) === "17/0" && await stock(tape) === "18/0", "the delivered pieces have left the stock")

  const { return: back } = await call("/admin/returns", { order_id: order.id, location_id: store })
  const pieces = { items: [{ id: drills, quantity: 1 }] }
  for (const [step, body] of [["request-items", pieces], ["request", {}], ["receive", {}], ["receive-items", pieces], ["receive/confirm", {}]]) await call(`/admin/returns/${back.id}/${step}`, body)
  check(await stock(drill) === "18/0", "a returned piece is back in the stock")
  const payment = order.payment_collections.flatMap((c) => c.payments)[0].id
  check((await raw(`/admin/payments/${payment}/refund`, { amount: 9999 })).status === 400 && !sentBack(order.tx).length, "more than was paid can't be paid back, and Paystack isn't asked")
  await call(`/admin/payments/${payment}/refund`, { amount: 100, note: "returned" })
  order = { ...order, ...await read(order.id) }
  check(paidBack(order) === 100 && sentBack(order.tx).join() === "100" && order.payment_status === "partially_refunded", "GHS 100 is paid back, once")
  await until(() => topics(order, "/hook").includes("payment.refunded"))
  const bridge = ["order.placed", "order.fulfillment_created", "payment.refunded"]
  check(bridge.every((t) => topics(order, "/hook").includes(t)), `the Bridge heard it all: ${[...new Set(topics(order, "/hook"))].join(", ")}`)
  check(topics(order, "/shop").length === 0 || shop === "cetech", "only CETECH's shop gets its own messages")
}

async function cancelPaid(shop) {
  const p = await product(100, 50)
  await call(`/admin/products/${p.id}`, { status: "published" })
  for (const how of ["answers", "refuses", "lost"]) {
    let order = await paidOrder(shop, [[p, 2]])
    paystackRefunds = how
    const first = await cancel(order)
    paystackRefunds = "answers"
    order = { ...order, ...await read(order.id) }
    if (how !== "answers") {
      check(first.status === 400 && /not cancelled/.test(first.body.message), `${how}: staff are told that it is not cancelled (${said(first)})`)
      check(order.status === "pending" && order.payment_status === "captured" && await stock(p) === "50/2", `${how}: the order stays as it was (${order.status}, ${order.payment_status}, stock ${await stock(p)})`)
      check((await next(order)).key === "pack", `${how}: and so does its next step`)
      await sleep(1500)
      check(!topics(order, "/hook").includes("order.canceled") && !topics(order, "/shop").includes("order.canceled"), `${how}: nobody hears that it was cancelled`)
      const second = await cancel(order)
      check(second.status === 200, `${how}: cancelled again when Paystack answers (${said(second)})`)
      order = { ...order, ...await read(order.id) }
    }
    check(order.status === "canceled" && paidBack(order) === 200 && sentBack(order.tx).join() === "200", `${how}: cancelled, and GHS 200 is paid back once (Medusa ${paidBack(order)}, Paystack ${sentBack(order.tx).join("+")})`)
    check(await stock(p) === "50/0", `${how}: its pieces are free again (${await stock(p)})`)
    check((await next(order)).who === "nobody", `${how}: nothing is left to do`)
    check(await until(() => topics(order, "/hook").includes("order.canceled")), `${how}: the Bridge hears it`)
  }
  // A part whose answer is lost, then the same part again, then another of the same amount that is meant.
  let order = await paidOrder(shop, [[p, 2]])
  const payment = order.payment_collections.flatMap((c) => c.payments)[0].id
  const refund = () => raw(`/admin/payments/${payment}/refund`, { amount: 50 })
  paystackRefunds = "lost"
  const lost = await refund()
  paystackRefunds = "answers"
  const again = await refund()
  check(lost.status >= 400 && again.status === 200 && sentBack(order.tx).join() === "50", "a part refund whose answer was lost, asked again: paid back once")
  const both = await Promise.all([refund(), refund()])
  order = { ...order, ...await read(order.id) }
  check(paidBack(order) === sentBack(order.tx).reduce((a, b) => a + b, 0), `two more of GHS 50 at the same moment: Medusa and Paystack say the same (${both.map((r) => r.status).join(", ")}; ${paidBack(order)} and ${sentBack(order.tx).join("+")})`)
}

async function atTheSameMoment(shop) {
  const p = await product(100, 50)
  await call(`/admin/products/${p.id}`, { status: "published" })
  const once = (answers) => answers.filter((r) => r.status === 200).length === 1
  let order = await paidOrder(shop, [[p, 2]])
  let answers = await Promise.all([cancel(order), cancel(order)])
  check(once(answers) && await stock(p) === "50/0" && sentBack(order.tx).join() === "200", `cancelled twice: once, and no piece stays promised (${await stock(p)}; ${answers.map(said).join(" | ")})`)
  order = await paidOrder(shop, [[p, 2]])
  const all = [{ id: order.items[0].id, quantity: 2 }]
  answers = await Promise.all([pack(order, all), pack(order, all)])
  check(once(answers) && await stock(p) === "48/0", `packed twice: one parcel, and no piece stays promised (${await stock(p)}; ${answers.map(said).join(" | ")})`)
  order = await paidOrder(shop, [[p, 2]])
  const note = `DN-${stamp}-${shop}-same`, same = [{ id: order.items[0].id, quantity: 2 }]
  answers = await Promise.all([pack(order, same, note), pack(order, same, note)])
  check(answers.every((r) => r.status === 200 && r.body.order.fulfillments.length === 1) && await stock(p) === "46/0", `the Bridge packs one Delivery Note twice: one parcel, both answered (${await stock(p)}; ${answers.map(said).join(" | ")})`)
  order = await paidOrder(shop, [[p, 2]])
  answers = await Promise.all([pack(order, [{ id: order.items[0].id, quantity: 2 }]), cancel(order)])
  const now = await read(order.id)
  check(once(answers) && await stock(p) === (now.status === "canceled" ? "46/0" : "44/0"), `packed and cancelled: one of the two (${now.status}, ${await stock(p)})`)

  const b = await basket(shop, [[p, 1]])
  const tx = await startPayment(b)
  tx.status = "success"
  const [one, , , other] = await Promise.all([complete(b), paystackSays(tx), paystackSays(tx), complete(b)])
  await sleep(1500)
  const { orders } = await call("/admin/orders?limit=20&order=-created_at&fields=id,cart.id,payment_status")
  const mine = orders.filter((o) => o.cart?.id === b.id)
  check(mine.length === 1 && mine[0].payment_status === "captured", `the shopper comes back twice while Paystack tells us twice: ${mine.length} order, paid (${one.status}, ${other.status})`)
}

async function momoCancelledByStaff(shop) {
  const p = await product(100, 50)
  await call(`/admin/products/${p.id}`, { status: "published" })
  const screenshot = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), Buffer.alloc(64, 7)]).toString("base64")
  const listed = async (id, status) => (await call(`/admin/momo?status=${status}`)).momo_payments.find((r) => r.order_id === id)
  for (const stage of ["awaiting_payment", "submitted", "confirmed"]) {
    const b = await basket(shop, [[p, 1]])
    await startPayment(b, "pp_momo_momo")
    const { id } = (await complete(b)).body.order
    if (stage !== "awaiting_payment") await call(`/store/momo/${id}/proof`, { email: b.email, transaction_id: `JY${stamp}${shoppers}`, screenshot }, shop)
    if (stage === "confirmed") await call(`/admin/momo/${(await listed(id, "submitted")).id}/confirm`, {})
    const r = await cancel({ id })
    const { momo } = await call(`/store/momo/${id}?email=${b.email}`, undefined, shop)
    const wrong = /Send the amount|sent for confirmation|We are preparing/
    check(r.status === 200 && !wrong.test(momo.message) && momo.status === (stage === "confirmed" ? "confirmed" : "rejected"), `Mobile Money ${stage}, staff cancel: the customer reads "${momo.message}"`)
    check(!await listed(id, "submitted") && await stock(p) === "50/0", `Mobile Money ${stage}: nothing left to check, and its piece is free`)
  }
}

try {
  await new Promise((resolve, reject) => paystack.once("error", reject).listen(9922, "127.0.0.1", resolve))
  await new Promise((resolve, reject) => receiver.once("error", reject).listen(9911, resolve))
  staff = (await call("/auth/user/emailpass", { email: env.MEDUSA_ADMIN_EMAIL, password: env.MEDUSA_ADMIN_PASSWORD })).token
  const { sales_channels } = await call("/admin/sales-channels?limit=100")
  channels = ["Matlao shop", "CETECH Next.js shop"].map((name) => sales_channels.find((c) => c.name === name).id)
  store = (await call("/admin/stock-locations?fields=id,metadata&limit=100")).stock_locations.find((l) => l.metadata?.company === "cb").id
  profile = (await call("/admin/shipping-profiles?type=default")).shipping_profiles[0].id
  region = (await call("/store/regions", undefined, "matlao")).regions.find((r) => r.currency_code === "ghs").id
  for (const shop of ["matlao", "cetech"]) {
    for (const part of [toDeliveryAndBack, cancelPaid, atTheSameMoment, momoCancelledByStaff]) {
      console.log(`\n${shop}: ${part.name}`)
      // One part that breaks off doesn't hide what the others find.
      await part(shop).catch((error) => { paystackRefunds = "answers"; check(false, `${part.name} broke off: ${error.message}`) })
    }
  }
} finally {
  for (const id of products) await raw(`/admin/products/${id}`, undefined, "staff", "DELETE")
  for (const server of [paystack, receiver]) { server.close(); server.closeAllConnections() }
}
if (failed.length) { console.log(`\n${failed.length} FAILED:\n- ${failed.join("\n- ")}`); process.exit(1) }
console.log("smoke journey passed")
