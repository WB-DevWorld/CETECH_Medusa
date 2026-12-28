// End-to-end check of "delivery paid to the rider" (CM-040) on a NON-production server, after
// ACTION=on src/scripts/rider-delivery.ts. It makes a test product and orders with the simulated payment. Usage:
//   MEDUSA_URL=http://localhost:9000 MATLAO_KEY=pk_... CETECH_KEY=pk_... MEDUSA_ADMIN_EMAIL=... MEDUSA_ADMIN_PASSWORD=... node scripts/smoke-rider.mjs
const base = process.env.MEDUSA_URL ?? "http://localhost:9000"
const { MATLAO_KEY, CETECH_KEY } = process.env
if (!MATLAO_KEY || !CETECH_KEY) throw new Error("MATLAO_KEY and CETECH_KEY are needed")
if (!/^https?:\/\/(localhost|127\.0\.0\.1)[:/]|staging/.test(base + "/")) throw new Error("Refusing to run outside a local or staging server: it makes test orders")

async function call(path, { body, token, key } = {}) {
  const headers = { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}), ...(key ? { "x-publishable-api-key": key } : {}) }
  const res = await fetch(base + path, { method: body ? "POST" : "GET", headers, body: body && JSON.stringify(body), signal: AbortSignal.timeout(20_000) })
  const text = await res.text()
  if (!res.ok) throw Object.assign(new Error(`${path.split("?")[0]} -> ${res.status} ${text.slice(0, 300)}`), { status: res.status })
  return JSON.parse(text)
}
const check = (cond, msg) => { if (!cond) throw new Error("FAILED: " + msg); console.log("ok  " + msg) }
const RIDER = "cb-delivery-rider"

const { token } = await call("/auth/user/emailpass", { body: { email: process.env.MEDUSA_ADMIN_EMAIL, password: process.env.MEDUSA_ADMIN_PASSWORD } })
const { stock_locations: [location] } = await call("/admin/stock-locations?name=Consolidated%20Businesses%20store", { token })
const { sales_channels } = await call("/admin/sales-channels?limit=100", { token })
const { shipping_profiles: [profile] } = await call("/admin/shipping-profiles?type=default", { token })
const { regions: [region] } = await call("/store/regions", { key: CETECH_KEY })
const channels = sales_channels.filter((c) => ["Matlao shop", "CETECH Next.js shop"].includes(c.name))
const sku = `rider-${Date.now()}`
const { product } = await call("/admin/products", { token, body: {
  title: "Rider test drill (not for sale)", handle: sku, status: "published", options: [{ title: "Size", values: ["One"] }],
  variants: [{ title: "One", sku, options: { Size: "One" }, manage_inventory: true, prices: [{ currency_code: "ghs", amount: 6000 }] }],
  shipping_profile_id: profile.id, sales_channels: channels.map((c) => ({ id: c.id })), metadata: { smoke_test: true, company: "cb" },
} })
const { variants: [v] } = await call(`/admin/products/${product.id}/variants?fields=id,inventory_items.inventory_item_id`, { token })
await call(`/admin/inventory-items/${v.inventory_items[0].inventory_item_id}/location-levels`, { token, body: { location_id: location.id, stocked_quantity: 10 } })

const address = (province) => ({ first_name: "Smoke", last_name: "Test", address_1: "1 Test Road", city: "Accra", country_code: "gh", phone: "0200000000", ...(province ? { province } : {}) })
const basket = async (key, province, quantity = 1) =>
  (await call("/store/carts", { key, body: { region_id: region.id, email: "smoke@example.test", items: [{ variant_id: v.id, quantity }], shipping_address: address(province) } })).cart
const choices = async (key, cart) => {
  const { shipping_options } = await call(`/store/shipping-options?cart_id=${cart.id}`, { key })
  return Object.fromEntries(shipping_options.map((o) => [o.type.code, o]))
}
const words = (o) => Object.entries(o).map(([k, x]) => `${k} ${x.amount}`).sort().join(", ")

const matlao = await choices(MATLAO_KEY, await basket(MATLAO_KEY))
check(!matlao[RIDER] && Object.keys(matlao).length >= 4, `Matlao, which sends no region, keeps its own list: ${words(matlao)}`)
const elsewhere = await choices(CETECH_KEY, await basket(CETECH_KEY, "Ashanti"))
check(!elsewhere[RIDER] && elsewhere["cb-delivery-station"], `CETECH shop, Ashanti: no rider choice: ${words(elsewhere)}`)

let cart = await basket(CETECH_KEY, "Greater Accra")
let list = await choices(CETECH_KEY, cart)
check(list[RIDER]?.amount === 0 && !list[RIDER].insufficient_inventory, `CETECH shop, Greater Accra: both kinds: ${words(list)}`)
// Same-day is left out while it can't arrive today (CM-060).
check(list["cb-delivery-next-day"]?.amount === 50 && (list["cb-delivery-same-day"]?.amount ?? 80) === 80, "the agreed fees are unchanged")
const pick = async (id, code) => (await call(`/store/carts/${id}/shipping-methods`, { key: CETECH_KEY, body: { option_id: list[code].id } })).cart
cart = await pick(cart.id, "cb-delivery-next-day")
check(Number(cart.total) === 6050, `agreed fee: total ${cart.total}`)
cart = await pick(cart.id, RIDER)
check(Number(cart.total) === 6000 && Number(cart.shipping_total) === 0 && cart.shipping_methods.length === 1, `paid to the rider: total ${cart.total}, delivery ${cart.shipping_total}, one method`)
const { tax_split } = await call(`/store/carts/${cart.id}/tax-split`, { key: CETECH_KEY })
check(tax_split.total === 6000, `tax split still adds up: ${tax_split.net} + ${tax_split.taxes.map((t) => t.amount).join(" + ")} = ${tax_split.total}`)

// The address moves out of Greater Accra after the choice was made.
let moved = await basket(CETECH_KEY, "Greater Accra")
moved = await pick(moved.id, RIDER)
moved = (await call(`/store/carts/${moved.id}`, { key: CETECH_KEY, body: { shipping_address: address("Ashanti") } })).cart
console.log(`    after moving to Ashanti the basket holds: ${moved.shipping_methods.map((m) => m.name).join() || "no delivery"}`)
check(!(await choices(CETECH_KEY, moved))[RIDER], "after moving to Ashanti the rider choice is no longer listed")
const again = await call(`/store/carts/${moved.id}/shipping-methods`, { key: CETECH_KEY, body: { option_id: list[RIDER].id } }).then(() => "accepted", (e) => `refused (${e.status})`)
check(again.startsWith("refused"), `choosing it again for Ashanti is ${again}`)

const { payment_collection } = await call("/store/payment-collections", { key: CETECH_KEY, body: { cart_id: cart.id } })
await call(`/store/payment-collections/${payment_collection.id}/payment-sessions`, { key: CETECH_KEY, body: { provider_id: "pp_system_default" } })
const done = await call(`/store/carts/${cart.id}/complete`, { key: CETECH_KEY, body: {} })
check(done.type === "order" && Number(done.order.total) === 6000, `order ${done.order?.display_id} for ${done.order?.total}`)
const { order } = await call(`/admin/orders/${done.order.id}?fields=id,total,sales_channel_id,*items,*shipping_methods`, { token })
const method = order.shipping_methods[0]
check(order.shipping_methods.length === 1 && Number(method.amount) === 0 && /paid to the rider/.test(method.name), `staff and the Bridge read: "${method.name}", amount ${method.amount}`)
const { shipping_option } = await call(`/admin/shipping-options/${method.shipping_option_id}?fields=id,metadata,type.code,service_zone.fulfillment_set.location.id`, { token })
check(shipping_option.type.code === RIDER && shipping_option.service_zone.fulfillment_set.location.id === location.id, `its code is ${shipping_option.type.code}, sent from ${location.name}`)
await call(`/admin/orders/${order.id}/fulfillments`, { token, body: { location_id: location.id, items: order.items.map((i) => ({ id: i.id, quantity: i.quantity })) } })
const { order: sent } = await call(`/admin/orders/${order.id}?fields=id,fulfillment_status`, { token })
check(sent.fulfillment_status === "fulfilled", "the order is sent like any other")
await call(`/admin/products/${product.id}`, { token, body: { status: "draft" } })
console.log("rider delivery check passed")
