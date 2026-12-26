// Walks one product through its life at Medusa, on a local server only: made by the Bridge in three
// selling units that share one stock, published by a person, sold out, received, sold at quantity
// prices in two shops by two companies, changed afterwards, packed, and taken out of one shop.
// Usage:
//   MEDUSA_URL=http://localhost:9000 BRIDGE_SECRET_KEY=sk_... MEDUSA_ADMIN_EMAIL=... \
//   MEDUSA_ADMIN_PASSWORD=... node scripts/smoke-lifecycle.mjs
// Both shops must sell from Consolidated Businesses' store (COMPANY_CODE=cb ACTION=only, channel-company.ts).
const base = process.env.MEDUSA_URL ?? "http://localhost:9000"
const keys = {}
const sk = process.env.BRIDGE_SECRET_KEY
if (process.env.MEDUSA_ENV === "production") throw new Error("Refusing to run on production (MEDUSA_ENV=production): it makes a test product and an order")
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) throw new Error("Run this against a local server only")
if (!sk) throw new Error("BRIDGE_SECRET_KEY is needed")

let staff
async function raw(path, body, who = "bridge", method = body ? "POST" : "GET") {
  const headers = { "content-type": "application/json" }
  if (who === "bridge") headers.authorization = `Basic ${Buffer.from(`${sk}:`).toString("base64")}`
  else if (who !== "staff") headers["x-publishable-api-key"] = keys[who]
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
const check = (cond, msg) => { if (!cond) throw new Error("FAILED: " + msg); console.log("ok  " + msg) }

staff = (await call("/auth/user/emailpass", { email: process.env.MEDUSA_ADMIN_EMAIL, password: process.env.MEDUSA_ADMIN_PASSWORD }, "staff")).token
const { sales_channels } = await call("/admin/sales-channels?limit=100")
const matlao = sales_channels.find((c) => c.name === "Matlao shop").id
const cetech = sales_channels.find((c) => c.name === "CETECH Next.js shop").id
const { api_keys } = await call("/admin/api-keys?type=publishable&limit=100&fields=id,token,*sales_channels", undefined, "staff")
for (const [who, channel] of [["matlao", matlao], ["cetech", cetech]]) keys[who] = api_keys.find((k) => k.sales_channels.length === 1 && k.sales_channels[0].id === channel).token
const { stock_locations } = await call("/admin/stock-locations?fields=id,metadata&limit=100")
const store = stock_locations.find((l) => l.metadata?.company === "cb").id
const { shipping_profiles } = await call("/admin/shipping-profiles")
const region = (await call("/store/regions", undefined, "matlao")).regions.find((r) => r.currency_code === "ghs")

const stamp = Date.now()
const ghs = (amount, steps = {}) => ({ currency_code: "ghs", amount, ...steps })
const cetech_sellers = {
  [matlao]: { ghs: { company: "cb", company_name: "Consolidated Businesses", sku: `CB-${stamp}` } },
  [cetech]: { ghs: { company: "cetech", company_name: "CETECH", sku: `CT-${stamp}` } },
}
const words = (title, locale) => ({ [locale]: { title, search_words: ["toothbrush"] } })
let product
try {
  // Made by the Bridge, published by a person.
  ;({ product } = await call("/admin/products?fields=id,*variants,*variants.inventory_items", {
    title: "Smoke toothbrush (not for sale)", handle: `smoke-life-${stamp}`, external_id: `PIM-LIFE-${stamp}`, status: "draft",
    options: [{ title: "Pack size", values: ["Piece", "Pack of 6", "Carton of 72"] }],
    variants: [{ title: "Piece", sku: `LIFE-${stamp}-1`, options: { "Pack size": "Piece" }, manage_inventory: true, metadata: { cetech_sellers },
      prices: [ghs(10), ghs(9, { min_quantity: 6, max_quantity: 12 }), ghs(8.5, { min_quantity: 13, max_quantity: 20 }), ghs(8, { min_quantity: 21, max_quantity: null })] }],
    shipping_profile_id: shipping_profiles.find((p) => p.type === "default").id, sales_channels: [{ id: matlao }, { id: cetech }],
    metadata: { company: "cb", smoke_test: true, cetech_sellers, cetech_words_by_channel: { [matlao]: words("Matlao brush", "en-GH"), [cetech]: words("Brosse", "fr-TG") } },
  }))
  const item = product.variants[0].inventory_items[0].inventory_item_id
  for (const [title, units, price] of [["Pack of 6", 6, 54], ["Carton of 72", 72, 576]]) {
    await call(`/admin/products/${product.id}/variants`, { title, sku: `LIFE-${stamp}-${units}`, options: { "Pack size": title }, manage_inventory: true, prices: [ghs(price)], inventory_items: [{ inventory_item_id: item, required_quantity: units }], metadata: { cetech_units_in_pack: units, cetech_sellers } })
  }
  await call(`/admin/inventory-items/${item}/location-levels`, { location_id: store, stocked_quantity: 0 })
  const path = `/store/products/${product.id}?region_id=${region.id}&fields=*variants,*variants.calculated_price,+variants.inventory_quantity,+metadata,+variants.metadata`
  check((await raw(path, undefined, "matlao")).status === 404, "shoppers don't see a draft")
  check((await raw(`/admin/products/${product.id}`, { status: "published" })).status === 403, "the Bridge's key can't publish it")
  await call(`/admin/products/${product.id}`, { status: "published" }, "staff")

  // Sold out, then received.
  const page = async (who) => (await call(path, undefined, who)).product
  const stock = (p) => Object.fromEntries(p.variants.map((v) => [v.title, v.inventory_quantity]))
  let seen = await page("matlao")
  const id = Object.fromEntries(seen.variants.map((v) => [v.title, v.id]))
  const { cart: basket } = await call("/store/carts", { region_id: region.id }, "matlao")
  const add = (cart, title, quantity, who) => raw(`/store/carts/${cart}/line-items`, { variant_id: id[title], quantity }, who)
  check(stock(seen).Piece === 0 && (await add(basket.id, "Piece", 1, "matlao")).status === 400, "sold out: shown as 0, and refused in a basket")
  await call(`/admin/inventory-items/${item}/location-levels/${store}`, { stocked_quantity: 150 })
  seen = await page("matlao")
  check(stock(seen).Piece === 150 && stock(seen)["Pack of 6"] === 25 && stock(seen)["Carton of 72"] === 2, "150 pieces received show as 150 pieces, 25 packs or 2 cartons")

  // Each shop reads its own words and seller, in a product, a list and a variant.
  for (const [who, own, other, title] of [["matlao", matlao, cetech, "Matlao brush"], ["cetech", cetech, matlao, "Brosse"]]) {
    const one = JSON.stringify(await page(who))
    const list = JSON.stringify(await call(`/store/products?id=${product.id}&fields=+metadata,+variants.metadata`, undefined, who))
    const variant = JSON.stringify(await call(`/store/product-variants/${id.Piece}?fields=+metadata,+product.metadata`, undefined, who))
    check([one, list].every((t) => t.includes(title)) && [one, list, variant].every((t) => t.includes(own) && !t.includes(other)), `${who} reads its own words and seller, and nothing of the other shop`)
  }
  check(JSON.stringify(await call(`/admin/products/${product.id}?fields=id,metadata`)).includes("Matlao brush"), "the Bridge's key still reads every shop's words")

  // Quantity prices; above the last step its price stays.
  for (const [quantity, price] of [[5, 10], [6, 9], [13, 8.5], [21, 8], [40, 8]]) {
    const { cart } = await call("/store/carts", { region_id: region.id, items: [{ variant_id: id.Piece, quantity }] }, "matlao")
    check(cart.items[0].unit_price === price, `${quantity} pieces cost GHS ${price} each`)
  }

  // A guest buys a carton and two pieces in the CETECH shop.
  let { cart } = await call("/store/carts", { region_id: region.id, email: "life@example.test", shipping_address: { first_name: "Life", last_name: "Smoke", address_1: "1 Test Road", city: "Accra", country_code: "gh", phone: "0200000000" } }, "cetech")
  for (const [title, quantity] of [["Carton of 72", 1], ["Piece", 2]]) check((await add(cart.id, title, quantity, "cetech")).status === 200, `${title} x ${quantity} goes in the basket`)
  const { shipping_options } = await call(`/store/shipping-options?cart_id=${cart.id}`, undefined, "cetech")
  await call(`/store/carts/${cart.id}/shipping-methods`, { option_id: shipping_options.find((o) => o.amount === 0).id }, "cetech")
  const { payment_collection } = await call("/store/payment-collections", { cart_id: cart.id }, "cetech")
  await call(`/store/payment-collections/${payment_collection.id}/payment-sessions`, { provider_id: "pp_system_default" }, "cetech")
  const done = await call(`/store/carts/${cart.id}/complete`, undefined, "cetech", "POST")
  check(done.type === "order", "a guest's order is placed")
  const { order } = await call(`/admin/orders/${done.order.id}?fields=id,email,sales_channel_id,total,*items,*shipping_address,*shipping_methods,*payment_collections.payments`)
  check(order.sales_channel_id === cetech && order.email && order.shipping_address?.phone && order.shipping_methods.length === 1 && order.payment_collections[0].payments.length === 1, "the Bridge reads the shop, contact, address, delivery choice and payment")
  check(order.items.length === 2 && order.items.every((i) => i.metadata?.cetech_seller?.company === "cetech" && i.metadata.cetech_seller.sku === `CT-${stamp}` && i.variant_sku.startsWith(`LIFE-${stamp}-`)), "each line names the selling company, its own SKU and the shared one")

  // Packed: the stock is counted in pieces.
  await call(`/admin/orders/${order.id}/fulfillments`, { items: order.items.map((i) => ({ id: i.id, quantity: Number(i.quantity) })), location_id: store })
  const { inventory_item } = await call(`/admin/inventory-items/${item}?fields=id,*location_levels`)
  check(inventory_item.location_levels[0].stocked_quantity === 76 && inventory_item.location_levels[0].reserved_quantity === 0, "a carton and two pieces take 74 pieces off the stock")

  // Changed afterwards, then taken out of one shop.
  await call(`/admin/products/${product.id}`, { title: "Smoke toothbrush, soft", metadata: { cetech_words_by_channel: { [matlao]: words("Soft brush", "en-GH") } } })
  await call(`/admin/products/${product.id}/variants/${id.Piece}`, { prices: [ghs(11)] })
  for (const who of ["matlao", "cetech"]) {
    const now = await page(who)
    check(now.title === "Smoke toothbrush, soft" && now.variants.find((v) => v.id === id.Piece).calculated_price.calculated_amount === 11 && !!now.metadata.cetech_sellers, `a later change of words and price shows in ${who}, the rest stays`)
  }
  await call(`/admin/products/${product.id}`, { sales_channels: [{ id: matlao }] })
  check((await raw(path, undefined, "cetech")).status === 404 && (await raw(path, undefined, "matlao")).status === 200, "taken out of the CETECH shop, it stays in Matlao's")
} finally {
  if (product) await raw(`/admin/products/${product.id}`, undefined, "staff", "DELETE")
}
console.log("The product's life passed")
