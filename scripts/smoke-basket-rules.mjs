// End-to-end check on a NON-production server: smallest amounts and steps, the last look before a payment,
// and the condition and warranty kept on the order line. Usage as scripts/smoke-checkout.mjs.
const base = process.env.MEDUSA_URL ?? "http://localhost:9000"
const pk = process.env.MEDUSA_PUBLISHABLE_KEY
if (!pk) throw new Error("MEDUSA_PUBLISHABLE_KEY is needed")
if (process.env.MEDUSA_ENV === "production") throw new Error("Refusing to run on production (MEDUSA_ENV=production): it makes test products")
if (/matlao\.com/.test(base) && !/staging/.test(base)) throw new Error("Refusing to run against production")

let token
async function ask(path, body) {
  const method = body ? "POST" : "GET"
  const headers = { "content-type": "application/json" }
  if (path.startsWith("/store")) headers["x-publishable-api-key"] = pk
  else if (token) headers.authorization = `Bearer ${token}`
  const res = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined })
  return { status: res.status, ...(await res.json().catch(() => ({}))) }
}
async function call(...args) {
  const answer = await ask(...args)
  if (answer.status >= 400) throw new Error(`${args[0]} -> ${answer.status} ${answer.message}`)
  return answer
}
const check = (cond, msg) => { if (!cond) throw new Error("FAILED: " + msg); console.log("ok  " + msg) }
const refused = (answer, code, msg) => check(answer.status === 400 && answer.code === code, `${msg}: ${answer.status} ${answer.code} "${answer.message}"`)

;({ token } = await call("/auth/user/emailpass", { email: process.env.MEDUSA_ADMIN_EMAIL, password: process.env.MEDUSA_ADMIN_PASSWORD }))
const { stock_locations: [location] } = await call("/admin/stock-locations?name=Consolidated%20Businesses%20store")
const { sales_channels: [channel] } = await call("/admin/sales-channels?name=Matlao%20shop")
const { shipping_profiles: [profile] } = await call("/admin/shipping-profiles?type=default")
const { regions: [region] } = await call("/store/regions")

const fact = (code, name, value) => ({ code, name, value, unit: null })
let made = 0
async function product(title, metadata, variantMetadata) {
  const handle = `smoke-rules-${Date.now()}-${++made}`
  const { product } = await call("/admin/products", {
    title, handle, status: "published", options: [{ title: "Size", values: ["One"] }],
    variants: [{ title: "One", sku: handle, options: { Size: "One" }, manage_inventory: true, prices: [{ currency_code: "ghs", amount: 10 }], metadata: variantMetadata }],
    shipping_profile_id: profile.id, sales_channels: [{ id: channel.id }], metadata: { smoke_test: true, company: "cb", ...metadata },
  })
  const { variants: [{ inventory_items: [{ inventory_item_id }] }] } = await call(`/admin/products/${product.id}/variants?fields=id,inventory_items.inventory_item_id`)
  await call(`/admin/inventory-items/${inventory_item_id}/location-levels`, { location_id: location.id, stocked_quantity: 100 })
  return { id: product.id, variant: product.variants[0].id }
}
const newCart = async (items) => ask("/store/carts", { region_id: region.id, sales_channel_id: channel.id, ...(items ? { items } : {}) })

const tile = await product("Smoke test tile (not for sale)", {}, { cetech_order_rule: { min: 10, step: 5 } })
const drill = await product("Smoke test used drill (not for sale)",
  { cetech_specifications: [fact("power", "Power", 500), fact("condition", "Condition", "New"), fact("warranty", "Warranty", "2 years")], cetech_returns: "only_unopened" },
  { cetech_specifications: [fact("condition", "Condition", "Used"), fact("known_faults", "Faults and repairs", "Scratched case")] })

refused(await newCart([{ variant_id: tile.variant, quantity: 5 }]), "below_minimum", "a basket made with too few")
let { cart } = await newCart()
const lines = `/store/carts/${cart.id}/line-items`
refused(await ask(lines, { variant_id: tile.variant, quantity: 12 }), "wrong_step", "a line that the step doesn't divide")
;({ cart } = await call(lines, { variant_id: tile.variant, quantity: 10 }))
;({ cart } = await call(lines, { variant_id: tile.variant, quantity: 5 }))
check(cart.items[0].quantity === 15, "10 and then 5 more are one amount of 15")
const line = `${lines}/${cart.items[0].id}`
refused(await ask(line, { quantity: 5 }), "below_minimum", "lowering below the smallest amount")
;({ cart } = await call(line, { quantity: 10 }))
check(cart.items[0].quantity === 10, "lowering to the smallest amount")

;({ cart } = await call(lines, { variant_id: drill.variant, quantity: 1, metadata: { owner: "smoke", cetech_sold_as: "new, 10 years of warranty" } }))
await call(`/store/carts/${cart.id}`, { email: "smoke@example.test", shipping_address: { first_name: "Smoke", last_name: "Test", address_1: "1 Test Road", city: "Accra", country_code: "gh", phone: "0200000000" } })
const { shipping_options } = await call(`/store/shipping-options?cart_id=${cart.id}`)
await call(`/store/carts/${cart.id}/shipping-methods`, { option_id: shipping_options.find((o) => /^Pick up at the Consolidated/.test(o.name)).id })
const { payment_collection } = await call("/store/payment-collections", { cart_id: cart.id })
const pay = () => ask(`/store/payment-collections/${payment_collection.id}/payment-sessions`, { provider_id: "pp_system_default" })

await call(`/admin/products/${tile.id}`, { sales_channels: [] })
refused(await pay(), "not_in_this_shop", "paying for a product that left the shop after it was added")
await call(`/admin/products/${tile.id}`, { sales_channels: [{ id: channel.id }], status: "draft" })
refused(await pay(), "not_in_this_shop", "paying for a product that was taken back to a draft")
await call(`/admin/products/${tile.id}`, { status: "published" })
await call(`/admin/products/${tile.id}/variants/${tile.variant}`, { metadata: { cetech_order_rule: { min: 20 } } })
refused(await pay(), "below_minimum", "paying for an amount that is no longer sold")
await call(`/admin/products/${tile.id}/variants/${tile.variant}`, { metadata: { cetech_order_rule: { min: 10 } } })
await call(`/admin/products/${tile.id}`, { metadata: { cetech_countries: { not: ["gh"] } } })
refused(await pay(), "not_sold_to_country", "paying for goods that may not be sold to the buyer's country, collected")
await call(`/admin/products/${tile.id}`, { metadata: { cetech_countries: { only: ["gh"] } } })
const paying = await pay()
check(paying.status === 200, "paying once the product is sold again")

const done = await call(`/store/carts/${cart.id}/complete`, {})
check(done.type === "order", `cart became order ${done.order?.display_id}`)
// A change after the sale must not reach the order.
await call(`/admin/products/${drill.id}/variants/${drill.variant}`, { metadata: { cetech_specifications: [fact("condition", "Condition", "New")] } })
const { order } = await call(`/admin/orders/${done.order.id}?fields=id,items.*`)
const sold = order.items.find((i) => i.variant_id === drill.variant).metadata
check(JSON.stringify(sold.cetech_sold_as.map((f) => [f.code, f.value])) === JSON.stringify([["condition", "Used"], ["known_faults", "Scratched case"], ["warranty", "2 years"], ["returns", "only_unopened"]]) && sold.owner === "smoke",
  "the order line keeps the drill's condition, faults, warranty and returns mark, and not the shopper's own words")
check(!("cetech_sold_as" in (order.items.find((i) => i.variant_id === tile.variant).metadata ?? {})), "a line without such facts gets none")
// Medusa refuses to delete a product with an open order, so the two go back to drafts.
for (const { id } of [tile, drill]) await call(`/admin/products/${id}`, { status: "draft" })
console.log("Basket rules: all checks passed")
