// Checks several sellers and dollars (CM-037) end to end on a NON-production server where
// src/scripts/dollars.ts has run and the company `intl` exists. It makes two test products, baskets,
// one cedi and one dollar order with the pretend payment, and deletes the products. Usage:
//   MEDUSA_URL=http://localhost:9000 MEDUSA_PUBLISHABLE_KEY=pk_... MEDUSA_ADMIN_EMAIL=... \
//   MEDUSA_ADMIN_PASSWORD=... BRIDGE_SECRET_KEY=sk_... node scripts/smoke-sellers.mjs
const base = process.env.MEDUSA_URL ?? "http://localhost:9000"
const pk = process.env.MEDUSA_PUBLISHABLE_KEY
const sk = process.env.BRIDGE_SECRET_KEY
if (process.env.MEDUSA_ENV === "production") throw new Error("Refusing to run on production (MEDUSA_ENV=production): it makes test products and orders")
if (!pk || !sk) throw new Error("MEDUSA_PUBLISHABLE_KEY and BRIDGE_SECRET_KEY are needed")
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) throw new Error("Run this against a local server only: it gives the dollar region a pretend payment method")

let token
async function raw(path, body, { bridge = false, method } = {}) {
  const headers = { "content-type": "application/json" }
  if (path.startsWith("/store")) headers["x-publishable-api-key"] = pk
  else if (bridge) headers.authorization = `Basic ${Buffer.from(`${sk}:`).toString("base64")}`
  else if (token) headers.authorization = `Bearer ${token}`
  const res = await fetch(base + path, { method: method ?? (body ? "POST" : "GET"), headers, body: body && JSON.stringify(body) })
  const text = await res.text()
  return { status: res.status, body: text ? JSON.parse(text) : {} }
}
async function call(path, body, o) {
  const r = await raw(path, body, o)
  if (r.status >= 300) throw new Error(`${path} -> ${r.status} ${JSON.stringify(r.body).slice(0, 300)}`)
  return r.body
}
const check = (cond, msg) => { if (!cond) throw new Error("FAILED: " + msg); console.log("ok  " + msg) }
const near = (a, b) => Math.abs(Number(a) - b) < 0.005
const address = (country_code) => ({ first_name: "Smoke", last_name: "Test", address_1: "1 Test Road", city: "Town", country_code, phone: "0200000000" })

token = (await call("/auth/user/emailpass", { email: process.env.MEDUSA_ADMIN_EMAIL, password: process.env.MEDUSA_ADMIN_PASSWORD })).token
const { regions } = await call("/store/regions?limit=20")
const ghs = regions.find((r) => r.currency_code === "ghs"), usd = regions.find((r) => r.currency_code === "usd")
check(ghs && usd, "a cedi and a dollar region")
check(ghs.countries.some((c) => c.iso_2 === "gh") && !usd.countries.some((c) => c.iso_2 === "gh") && usd.countries.length > 200, "Ghana is in the cedi region, every other country in the dollar one")
const { payment_providers } = await call(`/store/payment-providers?region_id=${usd.id}`)
check(payment_providers.length === 0, "the dollar region has no payment method, so nobody can pay in dollars")

// The daily rate, with the Bridge's key.
const today = new Date().toISOString().slice(0, 10), yesterday = new Date(Date.now() - 864e5).toISOString().slice(0, 10)
const rate = { from: "usd", to: "ghs", rate: "12.50", date: today, valid_until: today, source: "smoke test" }
let r = await call("/admin/bridge/exchange-rate", rate, { bridge: true })
check(r.exchange_rate.rate === "12.50", "the Bridge's key sets the daily rate")
r = await call("/admin/bridge/exchange-rate", rate, { bridge: true })
check(r.changed === false, "the same rate again changes nothing")
check((await raw("/admin/bridge/exchange-rate", { ...rate, date: yesterday }, { bridge: true })).status === 409, "yesterday's rate does not replace today's")
check((await raw("/admin/bridge/exchange-rate", { ...rate, rate: 12.5 }, { bridge: true })).status === 400, "a rate that is not text is refused")
check((await call(`/store/regions/${usd.id}`)).region.metadata.cetech_rate.date === today, "the shops can read the rate")
check((await raw(`/admin/regions/${usd.id}`, { name: "x" }, { bridge: true })).status === 403, "the Bridge's key can't change a region")

// Tax for the dollar seller: none, so it differs from cb's.
const off = await call("/admin/bridge/tax-lines", { company: "intl", enabled: false, included_in_price: true, lines: [] }, { bridge: true })
check(off.tax_lines.company === "intl", "tax lines are accepted for intl, which is in no channel's setting")

const { sales_channels: [shop] } = await call("/admin/sales-channels?name=Matlao%20shop")
const { stock_locations } = await call("/admin/stock-locations?limit=100&fields=id,metadata")
const place = stock_locations.find((l) => l.metadata?.company === "cb")
const { shipping_profiles: [profile] } = await call("/admin/shipping-profiles?type=default")
const cb = { company: "cb", company_name: "Consolidated Businesses" }, intl = { company: "intl", company_name: "Intl Buyers Company" }
const made = []
async function product(name, metadata) {
  const sku = `smoke-sellers-${name}-${Date.now()}`
  const { product } = await call("/admin/products?fields=id,*variants,*variants.inventory_items", {
    title: `Smoke ${name} (not for sale)`, handle: sku, status: "published", options: [{ title: "Size", values: ["One"] }],
    variants: [{ title: "One", sku, options: { Size: "One" }, manage_inventory: true, metadata, prices: [{ currency_code: "ghs", amount: 120 }, { currency_code: "usd", amount: 12 }] }],
    shipping_profile_id: profile.id, sales_channels: [{ id: shop.id }], metadata: { company: "cb", smoke_test: true },
  })
  made.push(product.id)
  await call(`/admin/inventory-items/${product.variants[0].inventory_items[0].inventory_item_id}/location-levels`, { location_id: place.id, stocked_quantity: 10 })
  return product.variants[0].id
}
const cart = async (region, country, items) => (await call("/store/carts", { region_id: region.id, email: "smoke@example.test", shipping_address: address(country), ...(items ? { items } : {}) })).cart
const add = (id, variant_id, metadata) => raw(`/store/carts/${id}/line-items`, { variant_id, quantity: 1, metadata })
const read = async (id) => (await call(`/store/carts/${id}?fields=*items,*items.tax_lines,*shipping_address,*shipping_methods`)).cart
const seller = (line) => line.metadata?.cetech_seller?.company
try {
  const both = await product("both", { cetech_sellers: { [shop.id]: { ghs: cb, usd: intl } } })
  const cediOnly = await product("cedi-only", { cetech_sellers: { [shop.id]: { ghs: cb } } })
  const plain = await product("plain", {})

  // Cedis: cb sells, whatever the storefront claims.
  let c = await cart(ghs, "gh")
  await call(`/store/carts/${c.id}/line-items`, { variant_id: both, quantity: 1, metadata: { cetech_seller: { company: "fake" }, owner: "kingsales" } })
  c = await read(c.id)
  check(seller(c.items[0]) === "cb" && c.items[0].metadata.owner === "kingsales", "cedi basket: the server writes cb over a false seller and keeps the other tags")
  check(near(c.tax_total, 20), "cedi basket: cb's tax")
  await call(`/store/carts/${c.id}/line-items/${c.items[0].id}`, { quantity: 1, metadata: { cetech_seller: { company: "fake" } } })
  check(seller((await read(c.id)).items[0]) === "cb", "changing the line can't change its seller")

  // No field: nothing is written, today's behaviour.
  let p = await cart(ghs, "gh", [{ variant_id: plain, quantity: 1 }])
  p = await read(p.id)
  check(seller(p.items[0]) === undefined && near(p.tax_total, 20), "a product without cetech_sellers is left as before")

  await call(`/store/carts/${p.id}/line-items/${p.items[0].id}`, { quantity: 1, metadata: { cetech_seller: { company: "fake" }, owner: "kingsales" } })
  p = await read(p.id)
  check(seller(p.items[0]) === undefined && p.items[0].metadata.owner === "kingsales", "a false seller on such a product is taken off")

  // Intl Buyers Company's own product: in Ghana it sells in cedis, abroad in dollars, with its own tax.
  const imported = await product("imported", { cetech_sellers: { [shop.id]: { ghs: intl, usd: intl } } })
  const importedProduct = made.at(-1)
  const local = await read((await cart(ghs, "gh", [{ variant_id: imported, quantity: 1 }])).id)
  check(local.currency_code === "ghs" && near(local.total, 120) && seller(local.items[0]) === "intl" && near(local.tax_total, 0), "a cedi basket in Ghana can be sold by intl, with intl's tax")

  // Dollars, with an address abroad.
  let d = await cart(usd, "us", [{ variant_id: both, quantity: 1 }])
  d = await read(d.id)
  check(d.currency_code === "usd" && near(d.total, 12) && seller(d.items[0]) === "intl", "dollar basket: 12 dollars, sold by intl")
  let no = await add(d.id, cediOnly)
  check(no.status === 400 && /^Not sold in this shop/.test(no.body.message), "a product nobody sells in dollars is refused, though it has a dollar price")
  no = await raw("/store/carts", { region_id: usd.id, items: [{ variant_id: cediOnly, quantity: 1 }] })
  check(no.status === 400 && /^Not sold in this shop/.test(no.body.message), "and refused when the basket is made with it")
  check((await raw(`/store/carts/${d.id}`, { shipping_address: address("gh") })).status === 400, "Medusa's own address change refuses Ghana in a dollar basket")
  await call(`/store/carts/${d.id}/delivery-address`, address("gb"))
  await call(`/store/carts/${d.id}/delivery-address`, address("us"))
  no = await raw(`/store/carts/${d.id}/delivery-address`, address("gh"))
  check(no.status === 400 && /^Dollars are for customers outside Ghana/.test(no.body.message), "our address step refuses Ghana for a dollar basket")
  d = await read(d.id)
  check(d.shipping_address.country_code === "us" && seller(d.items[0]) === "intl" && near(d.total, 12), "it takes any other country, and keeps price and seller")
  for (const [shipping, billing, what] of [["gh", "us", "delivery"], ["us", "gh", "billing"]]) {
    const { cart: g } = await call("/store/carts", { region_id: usd.id, shipping_address: address(shipping), billing_address: address(billing), items: [{ variant_id: both, quantity: 1 }] })
    const { payment_collection } = await call("/store/payment-collections", { cart_id: g.id })
    no = await raw(`/store/payment-collections/${payment_collection.id}/payment-sessions`, { provider_id: "pp_system_default" })
    check(no.status === 400 && /^Dollars are for customers outside Ghana/.test(no.body.message), `no dollar payment with a ${what} address in Ghana`)
  }
  check((await raw(`/store/carts/${d.id}/delivery-address`, { country_code: "zz" })).status === 400, "an unknown country is refused")

  // A cedi basket sent abroad pays no Ghana tax, and its Ghana delivery choice is taken off.
  const { shipping_options } = await call(`/store/shipping-options?cart_id=${c.id}`)
  await call(`/store/carts/${c.id}/shipping-methods`, { option_id: shipping_options.find((o) => o.type.code === "cb-pickup").id })
  await call(`/store/carts/${c.id}/delivery-address`, address("us"))
  let away = await read(c.id)
  check(near(away.total, 120) && near(away.tax_total, 0) && away.shipping_methods.length === 0, "a cedi basket to another country: same price, no Ghana tax, no Ghana delivery choice")
  const choices = async (id) => (await call(`/store/shipping-options?cart_id=${id}`)).shipping_options.map((o) => o.type.code)
  check((await choices(c.id)).length === 0, "delivery choices read after the address step follow the new country: none abroad today")
  check((await raw(`/store/carts/${c.id}/complete`, {})).status >= 400, "so a cedi basket for another country can't become an order")
  await call(`/store/carts/${c.id}/delivery-address`, address("gh"))
  check(near((await read(c.id)).tax_total, 20), "back to Ghana: the tax is back")
  check((await choices(c.id)).includes("cb-pickup"), "and so are the delivery choices")

  // Changing the basket to dollars changes the seller (the shop is told to start a new basket instead).
  await call(`/store/carts/${p.id}/line-items/${p.items[0].id}`, null, { method: "DELETE" })
  await add(p.id, both)
  await call(`/store/carts/${p.id}`, { region_id: usd.id })
  check(seller((await read(p.id)).items[0]) === "intl", "a basket moved to dollars moves to the dollar seller")

  // The Bridge changes the sellers while a basket is open: checked again when the payment starts.
  const moving = await product("moving", { cetech_sellers: { [shop.id]: { ghs: cb } } })
  const m = await cart(ghs, "gh", [{ variant_id: moving, quantity: 1 }])
  const { shipping_options: offered } = await call(`/store/shipping-options?cart_id=${m.id}`)
  await call(`/store/carts/${m.id}/shipping-methods`, { option_id: offered.find((o) => o.type.code === "cb-pickup").id })
  const { products: [holder] } = await call(`/admin/products?id=${made.at(-1)}&fields=id,variants.id`)
  const sellers = (value) => call(`/admin/products/${holder.id}/variants/${moving}`, { metadata: { cetech_sellers: value } })
  const { payment_collection: pay } = await call("/store/payment-collections", { cart_id: m.id })
  const start = () => raw(`/store/payment-collections/${pay.id}/payment-sessions`, { provider_id: "pp_system_default" })
  await sellers({ [shop.id]: { ghs: { company: "cetech", company_name: "CETECH Ghana" } } })
  no = await start()
  check(no.status === 400 && /^The seller of an item/.test(no.body.message) && seller((await read(m.id)).items[0]) === "cetech", "a seller changed since: the payment waits once and the basket gets the new seller")
  check((await start()).status === 200, "the next try starts the payment")
  await sellers({ [shop.id]: { usd: intl } })
  no = await start()
  check(no.status === 400 && /^Not sold in this shop/.test(no.body.message), "an item nobody sells here any more can't be paid for")
  await sellers({})
  no = await start()
  check(no.status === 400 && /^The seller of an item/.test(no.body.message) && seller((await read(m.id)).items[0]) === undefined, "an empty cetech_sellers means switched off: the line loses its seller")
  check((await start()).status === 200, "and it is sold as before")

  // The Bridge sends a new price while a basket is open, such as intl's cedi price at the new day's rate.
  // The payment is refused once and shows the new total; the next try starts, and the order costs just that.
  const repriced = async (region, country, { was, now, other }) => {
    const currency_code = region.currency_code, stays = currency_code === "ghs" ? "usd" : "ghs"
    const price = (amount) => call(`/admin/products/${importedProduct}/variants/${imported}`, { prices: [{ currency_code, amount }, { currency_code: stays, amount: other }] }, { bridge: true })
    const { id } = await cart(region, country, [{ variant_id: imported, quantity: 2 }])
    const { shipping_options: options } = await call(`/store/shipping-options?cart_id=${id}`)
    await call(`/store/carts/${id}/shipping-methods`, { option_id: options.find((o) => o.type.code === "cb-pickup").id })
    const { payment_collection } = await call("/store/payment-collections", { cart_id: id })
    const begin = () => raw(`/store/payment-collections/${payment_collection.id}/payment-sessions`, { provider_id: "pp_system_default" })
    check(near((await read(id)).total, 2 * was), `${currency_code}: the basket holds the old price`)
    await price(now)
    try {
      const refused = await begin()
      check(refused.status === 400 && refused.body.code === "total_changed", `${currency_code}: a new price since: the payment is refused once, with total_changed`)
      const seen = await read(id)
      check(near(seen.total, 2 * now) && seller(seen.items[0]) === "intl", `${currency_code}: the basket shows the new total, still sold by intl`)
      check((await begin()).status === 200, `${currency_code}: the next try starts the payment`)
      const done = await call(`/store/carts/${id}/complete`, {})
      check(done.type === "order" && near(done.order.total, 2 * now) && done.order.currency_code === currency_code && seller(done.order.items[0]) === "intl", `${currency_code}: the order costs the new total`)
    } finally {
      await price(was)
    }
  }
  await repriced(ghs, "gh", { was: 120, now: 126, other: 12 })

  // Orders. The dollar region gets the pretend payment and a dollar delivery choice for this test only.
  const order = async (id) => {
    const { shipping_options: options } = await call(`/store/shipping-options?cart_id=${id}`)
    await call(`/store/carts/${id}/shipping-methods`, { option_id: options.find((o) => o.type.code === "cb-pickup").id })
    const { payment_collection } = await call("/store/payment-collections", { cart_id: id })
    await call(`/store/payment-collections/${payment_collection.id}/payment-sessions`, { provider_id: "pp_system_default" })
    const done = await call(`/store/carts/${id}/complete`, {})
    if (done.type !== "order") throw new Error(JSON.stringify(done).slice(0, 300))
    return done.order
  }
  const cedi = await order(c.id)
  check(cedi.currency_code === "ghs" && seller(cedi.items[0]) === "cb", "the cedi order's line names cb")
  const { shipping_options: all } = await call("/admin/shipping-options?limit=100&fields=id,*type,*prices,service_zone.id,service_zone.name,service_zone.fulfillment_set_id")
  const pickup = all.find((o) => o.type.code === "cb-pickup")
  const zone = pickup.service_zone
  const serve = (...countries) => call(`/admin/fulfillment-sets/${zone.fulfillment_set_id}/service-zones/${zone.id}`, { name: zone.name, geo_zones: countries.map((country_code) => ({ type: "country", country_code })) })
  await call(`/admin/regions/${usd.id}`, { payment_providers: ["pp_system_default"] })
  await serve("gh", "us")
  await call(`/admin/shipping-options/${pickup.id}`, { prices: [...pickup.prices.map((x) => ({ id: x.id, amount: x.amount })), { currency_code: "usd", amount: 0 }] })
  try {
    await repriced(usd, "us", { was: 12, now: 13, other: 120 })
    const dollars = await order(d.id)
    check(dollars.currency_code === "usd" && near(dollars.total, 12) && seller(dollars.items[0]) === "intl", "the dollar order's line names intl")
    check((await raw(`/store/carts/${d.id}/delivery-address`, address("gb"))).status === 400, "an order's address can't be changed through its basket")
  } finally {
    await serve("gh")
    await call(`/admin/shipping-options/${pickup.id}`, { prices: pickup.prices.map((x) => ({ id: x.id, amount: x.amount })) })
    await call(`/admin/regions/${usd.id}`, { payment_providers: [] })
  }
} finally {
  for (const id of made) await raw(`/admin/products/${id}`, null, { method: "DELETE" })
}
console.log("Sellers and dollars: all checks passed")
