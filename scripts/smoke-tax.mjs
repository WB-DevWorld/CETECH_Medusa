// Checks Ghana's tax lines end to end on a NON-production server (docs/handover/GHANA-TAX.md):
// test products at GHS 215.00 (tax included) for CETECH and Consolidated Businesses, baskets,
// the Bridge's POST and GET /admin/bridge/tax-lines, an order with pickup and the manual provider.
// The customer total stays 215.00 throughout. It leaves both companies set with VAT 15%, NHIL 2.5%
// and GETFund 2.5% switched on, as ERPNext has them, and deletes its products. Usage:
//   MEDUSA_URL=http://localhost:9000 MEDUSA_PUBLISHABLE_KEY=pk_... MEDUSA_ADMIN_EMAIL=... \
//   MEDUSA_ADMIN_PASSWORD=... [BRIDGE_SECRET_KEY=sk_...] node scripts/smoke-tax.mjs
// With BRIDGE_SECRET_KEY the tax lines are sent with the Bridge's own key, as the Bridge will.
const base = process.env.MEDUSA_URL ?? "http://localhost:9000"
const pk = process.env.MEDUSA_PUBLISHABLE_KEY
const sk = process.env.BRIDGE_SECRET_KEY
if (!pk) throw new Error("MEDUSA_PUBLISHABLE_KEY is needed")
if (process.env.MEDUSA_ENV === "production") throw new Error("Refusing to run on production (MEDUSA_ENV=production): it makes test products")
if (/matlao\.com/.test(base) && !/staging/.test(base)) throw new Error("Refusing to run against production")

async function raw(path, { method = "GET", body, token, auth, store = false } = {}) {
  const headers = { "content-type": "application/json" }
  if (token) headers.authorization = `Bearer ${token}`
  if (auth) headers.authorization = auth
  if (store) headers["x-publishable-api-key"] = pk
  const res = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined })
  const text = await res.text()
  return { status: res.status, body: text ? JSON.parse(text) : {} }
}
async function call(path, opts) {
  const r = await raw(path, opts)
  if (r.status >= 300) throw new Error(`${opts?.method ?? "GET"} ${path} -> ${r.status} ${JSON.stringify(r.body).slice(0, 300)}`)
  return r.body
}
const check = (cond, msg) => { if (!cond) throw new Error("FAILED: " + msg); console.log("ok  " + msg) }
const near = (a, b) => Math.abs(Number(a) - b) < 0.005
const codes = (lines) => (lines ?? []).map((l) => l.code).sort().join(",")
const THREE = "GETFUND,NHIL,VAT"
const LINES = [{ code: "VAT", name: "VAT", rate: 15 }, { code: "NHIL", name: "NHIL", rate: 2.5 }, { code: "GETFUND", name: "GETFund", rate: 2.5 }]

const { token } = await call("/auth/user/emailpass", { method: "POST", body: { email: process.env.MEDUSA_ADMIN_EMAIL, password: process.env.MEDUSA_ADMIN_PASSWORD } })
const bridge = sk ? { auth: `Basic ${Buffer.from(`${sk}:`).toString("base64")}` } : { token }
const send = (body) => raw("/admin/bridge/tax-lines", { method: "POST", body, ...bridge })
const { stock_locations } = await call("/admin/stock-locations?limit=100&fields=id,name,metadata", { token })
const { sales_channels: [channel] } = await call("/admin/sales-channels?name=Matlao%20shop", { token })
const { shipping_profiles: [profile] } = await call("/admin/shipping-profiles?type=default", { token })
const region = (await call("/store/regions", { store: true })).regions.find((r) => r.currency_code === "ghs")

const made = []
async function product(company) {
  const handle = `smoke-tax-${company}-${Date.now()}`
  const { product } = await call("/admin/products", { method: "POST", token, body: {
    title: "Smoke test gloves (not for sale)", handle, status: "published",
    options: [{ title: "Size", values: ["One"] }],
    variants: [{ title: "One", sku: handle, options: { Size: "One" }, manage_inventory: false, prices: [{ currency_code: "ghs", amount: 215 }] }],
    shipping_profile_id: profile.id, sales_channels: [{ id: channel.id }], metadata: { smoke_test: true, company },
  } })
  made.push(product.id)
  return product
}
async function basket(prod) {
  let { cart } = await call("/store/carts", { method: "POST", store: true, body: { region_id: region.id, sales_channel_id: channel.id } })
  ;({ cart } = await call(`/store/carts/${cart.id}/line-items`, { method: "POST", store: true, body: { variant_id: prod.variants[0].id, quantity: 1 } }))
  ;({ cart } = await call(`/store/carts/${cart.id}`, { method: "POST", store: true, body: { email: "smoke@example.test", shipping_address: { first_name: "Smoke", last_name: "Test", address_1: "1 Test Road", city: "Accra", country_code: "gh", phone: "0200000000" } } }))
  return cart
}
// One more piece, then a new quantity, then two changes at once: each time the item keeps its three taxes
// (our patch to Medusa). In eight baskets, because the fault depended on the order the lines were stored in.
async function changed(prod) {
  for (let n = 0; n < 8; n++) {
    let cart = await basket(prod)
    const at = `/store/carts/${cart.id}`, more = { method: "POST", store: true, body: { variant_id: prod.variants[0].id, quantity: 1 } }
    const right = (c, when) => { if (codes(c.items[0].tax_lines) !== THREE) throw new Error(`FAILED: ${when}, the taxes are ${codes(c.items[0].tax_lines)}`) }
    right((await call(`${at}/line-items`, more)).cart, "after one more piece")
    right((await call(`${at}/line-items/${cart.items[0].id}`, { method: "POST", store: true, body: { quantity: 4 } })).cart, "after a new quantity")
    await Promise.all([call(`${at}/line-items`, more), call(at, { method: "POST", store: true, body: { email: "two@example.test" } })])
    ;({ cart } = await call(at, { store: true }))
    right(cart, "after two changes at once")
    if (!near(cart.tax_total, 215 * 5 / 6)) throw new Error(`FAILED: tax ${cart.tax_total} of ${cart.total}`)
  }
}
const split = async (cart) => (await call(`/store/carts/${cart.id}/tax-split`, { store: true })).tax_split
const show = (s) => `${s.total} = net ${s.net}${s.taxes.map((t) => ` + ${t.name} ${t.amount}`).join("")}`
async function waitForRule(company, prod) {
  // The subscriber puts a new product onto its company's lines; give it a moment.
  const { tax_lines: [held] } = await call(`/admin/bridge/tax-lines?company=${company}`, bridge)
  const want = held.enabled ? held.lines.length : 0
  for (let i = 0; i < 30; i++) {
    const c = await basket(prod)
    if ((c.items[0].tax_lines ?? []).length === want) return c
    await new Promise((r) => setTimeout(r, 1000))
  }
  throw new Error(`FAILED: ${company} product never went onto its company's tax lines`)
}

try {
  const cetech = await product("cetech")
  const cb = await product("cb")
  check(stock_locations.some((l) => l.metadata?.company === "cb"), "Consolidated Businesses' location has company cb")

  // Before the Bridge sends anything: the Ghana default, VAT, NHIL and GETFund.
  let cart = await basket(cetech)
  check(near(cart.total, 215) && codes(cart.items[0].tax_lines) === THREE, `default: basket GHS ${cart.total} with ${codes(cart.items[0].tax_lines)}`)
  let s = await split(cart)
  check(s.total === 215 && s.net === 179.16 && s.taxes.map((t) => t.amount).join(",") === "26.88,4.48,4.48", `default split: ${show(s)}`)

  // The Bridge sets both companies from ERPNext. The same body again changes nothing.
  const body = (company, enabled) => ({ company, enabled, included_in_price: true, lines: LINES, source: { erpnext_company: company === "cb" ? "Consolidated Businesses" : "CETECH Ghana", template: "smoke test" } })
  let r = await send(body("cetech", true))
  check(r.status === 200 && r.body.tax_lines.set_by_bridge && r.body.tax_lines.total_rate === 20 && r.body.tax_lines.products >= 1, `POST cetech: ${r.status}, total_rate ${r.body.tax_lines?.total_rate}, ${r.body.tax_lines?.products} products, ${r.body.tax_lines?.delivery_options} delivery options`)
  r = await send(body("cetech", true))
  check(r.status === 200 && r.body.changed === false, "the same body again: changed false")
  r = await send(body("cb", false))
  check(r.status === 200 && r.body.changed === true && r.body.tax_lines.enabled === false && r.body.tax_lines.total_rate === 0, "POST cb with enabled false: tax off, total_rate 0")

  cart = await basket(cb)
  check(near(cart.total, 215) && (cart.items[0].tax_lines ?? []).length === 0, `cb basket GHS ${cart.total}, no tax lines`)
  s = await split(cart)
  check(s.total === 215 && s.net === 215 && s.taxes.length === 0, `cb split: ${show(s)}`)
  cart = await basket(cetech)
  check(codes(cart.items[0].tax_lines) === THREE, "cetech unchanged: still VAT, NHIL and GETFund")

  // A product made while its company's tax is off goes straight onto it.
  const late = await product("cb")
  cart = await waitForRule("cb", late)
  check((cart.items[0].tax_lines ?? []).length === 0, "a cb product made while cb's tax is off carries no tax")

  // Error answers.
  r = await send({ ...body("cetech", true), included_in_price: false })
  check(r.status === 400 && /included_in_price/.test(r.body.message), `400: ${r.body.message}`)
  r = await send({ ...body("acme", true) })
  check(r.status === 400 && /channel_companies/.test(r.body.message), `400: ${r.body.message}`)
  r = await raw("/admin/bridge/tax-lines?company=acme", bridge)
  check(r.status === 404, `GET unknown company: ${r.status}`)
  if (sk) {
    r = await raw("/admin/tax-rates", { auth: bridge.auth })
    check(r.status === 403, `the Bridge's key may not read /admin/tax-rates: ${r.status}`)
  }

  // ERPNext switches cb back on; GET gives back what Medusa holds.
  r = await send(body("cb", true))
  check(r.status === 200 && r.body.tax_lines.enabled === true && r.body.tax_lines.total_rate === 20, "POST cb with enabled true: tax back on")
  const { tax_lines: held } = await call("/admin/bridge/tax-lines", bridge)
  check(held.every((h) => h.enabled && h.set_by_bridge) && held.map((h) => h.company).sort().join(",") === "cb,cetech", `GET: ${held.map((h) => `${h.company} ${h.lines.map((l) => `${l.code} ${l.rate}`).join("/")}`).join("; ")}`)

  await changed(cetech)
  check(true, "eight baskets, each changed four times: always VAT, NHIL and GETFund, and the right sum")

  // An order keeps the three lines on its item.
  cart = await basket(cetech)
  const before = await split(cart)
  const { shipping_options } = await call(`/store/shipping-options?cart_id=${cart.id}`, { store: true })
  const pickup = shipping_options.find((o) => o.amount === 0 && /CETECH/.test(o.name))
  ;({ cart } = await call(`/store/carts/${cart.id}/shipping-methods`, { method: "POST", store: true, body: { option_id: pickup.id } }))
  const { payment_collection } = await call("/store/payment-collections", { method: "POST", store: true, body: { cart_id: cart.id } })
  await call(`/store/payment-collections/${payment_collection.id}/payment-sessions`, { method: "POST", store: true, body: { provider_id: "pp_system_default" } })
  const done = await call(`/store/carts/${cart.id}/complete`, { method: "POST", store: true })
  check(done.type === "order" && near(done.order.total, 215), `order ${done.order.display_id} total GHS ${done.order.total}`)
  const { order } = await call(`/store/orders/${done.order.id}`, { store: true })
  check(codes(order.items[0].tax_lines) === THREE, `order item tax lines: ${order.items[0].tax_lines.map((l) => `${l.code} ${l.rate}% ${Number(l.total).toFixed(4)}`).join(", ")}`)
  const { tax_split: after } = await call(`/store/orders/${done.order.id}/tax-split`, { store: true })
  check(JSON.stringify(after) === JSON.stringify(before), `order split: ${show(after)}`)
  const { tax_split: perLine } = await call(`/store/orders/${done.order.id}/tax-split?lines=true`, { store: true })
  const it = perLine.items?.[0]
  check(it && it.total === 215 && it.net === 179.16 && it.taxes.length === 3 && perLine.shipping_methods?.length === 1, `per line: item ${it?.total} = ${it?.net} + ${it?.taxes.map((t) => t.amount).join(" + ")}; ${perLine.shipping_methods?.length} delivery line`)
  await call(`/admin/orders/${done.order.id}/cancel`, { method: "POST", token })
} finally {
  for (const id of made) await raw(`/admin/products/${id}`, { method: "DELETE", token })
}
console.log("tax smoke passed")
