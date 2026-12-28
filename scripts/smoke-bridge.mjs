// End-to-end check of what the Commerce Bridge does at Medusa, on a NON-production server,
// with the Bridge's own key: the reads of its connection test, a product made and priced, a
// stock level made and set, an order placed in the shop, read back and fulfilled; and that the
// key is refused everything else. With BRIDGE_WEBHOOK_SECRET set, it also listens on
// WEBHOOK_PORT (default 9911) and checks the server's signed messages for that order. With
// CETECH_ORDER_WEBHOOK_SECRET set too, it checks that CETECH's own shop hears of its orders, and only of those.
// Usage:
//   MEDUSA_URL=http://localhost:9000 MEDUSA_PUBLISHABLE_KEY=pk_... BRIDGE_SECRET_KEY=sk_... \
//   MEDUSA_ADMIN_EMAIL=... MEDUSA_ADMIN_PASSWORD=... [BRIDGE_WEBHOOK_SECRET=...] node scripts/smoke-bridge.mjs
import { createHmac } from "node:crypto"
import { createServer } from "node:http"

const base = process.env.MEDUSA_URL ?? "http://localhost:9000"
const pk = process.env.MEDUSA_PUBLISHABLE_KEY
const sk = process.env.BRIDGE_SECRET_KEY
if (!pk || !sk) throw new Error("MEDUSA_PUBLISHABLE_KEY and BRIDGE_SECRET_KEY are needed")
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base) && !/staging/.test(base)) throw new Error("Run this against a local or staging server only")

const bridgeAuth = `Basic ${Buffer.from(`${sk}:`).toString("base64")}`
async function raw(path, { method = "GET", body, token, bridge = false, store = false } = {}) {
  const headers = { "content-type": "application/json" }
  if (token) headers.authorization = `Bearer ${token}`
  if (bridge) headers.authorization = bridgeAuth
  if (store) headers["x-publishable-api-key"] = pk
  const res = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined })
  const text = await res.text()
  return { status: res.status, data: text ? JSON.parse(text) : {} }
}
async function call(path, options = {}) {
  const { status, data } = await raw(path, options)
  if (status < 200 || status >= 300) throw new Error(`${options.method ?? "GET"} ${path} -> ${status} ${JSON.stringify(data).slice(0, 300)}`)
  return data
}
const check = (cond, msg) => { if (!cond) throw new Error("FAILED: " + msg); console.log("ok  " + msg) }
const asBridge = (path, options = {}) => call(path, { ...options, bridge: true })

// Signed messages, if the server sends them here.
const secret = process.env.BRIDGE_WEBHOOK_SECRET
const shopSecret = process.env.CETECH_ORDER_WEBHOOK_SECRET
const received = []
const shopReceived = []
let server
if (secret) {
  server = createServer((req, res) => {
    let body = ""
    req.on("data", (c) => (body += c))
    req.on("end", () => {
      const ts = req.headers["x-medusa-timestamp"]
      const forShop = req.url === "/shop"
      const expected = createHmac("sha256", forShop ? shopSecret ?? "" : secret).update(`${ts}.${body}`).digest("base64")
      const genuine = expected === req.headers["x-medusa-signature"] && Math.abs(Date.now() / 1000 - Number(ts)) < 300
      ;(forShop ? shopReceived : received).push({ genuine, topic: req.headers["x-medusa-topic"], event: JSON.parse(body) })
      res.writeHead(genuine ? 200 : 401).end()
    })
  }).listen(Number(process.env.WEBHOOK_PORT ?? 9911))
}

// 1. The reads of the Bridge's connection test and product sender.
const { regions } = await asBridge("/admin/regions?fields=id,currency_code&limit=50")
check(regions.some((r) => r.currency_code === "ghs"), "Bridge key reads the regions")
const { stores: [shop] } = await asBridge("/admin/stores?fields=id,name,metadata")
check(!!shop?.metadata?.channel_companies, "Bridge key reads the store's channel_companies")
const { stock_locations } = await asBridge("/admin/stock-locations?fields=id,name,metadata")
const location = stock_locations.find((l) => l.metadata?.company === "cetech" && !l.metadata?.placeholder) ?? stock_locations.find((l) => l.name === "CETECH store")
check(!!location?.metadata?.erpnext_warehouse, `Bridge key reads stock locations with their ERPNext metadata (${location?.name})`)
const { sales_channels } = await asBridge("/admin/sales-channels?fields=id,name,is_disabled")
const channel = sales_channels.find((c) => c.name === "Matlao shop")
const { shipping_profiles } = await asBridge("/admin/shipping-profiles?fields=id,name,type")
const profile = shipping_profiles.find((p) => p.type === "default")
check(!!channel && !!profile, "Bridge key reads sales channels and shipping profiles")

// 2. A product made as the Bridge makes it, a stock level, and its figure.
const sku = `bridge-smoke-${Date.now()}`
const { product } = await asBridge("/admin/products?fields=id,*variants,*variants.inventory_items", { method: "POST", body: {
  title: "Bridge smoke test item (not for sale)", handle: sku, status: "published", external_id: `PIM-${sku}`,
  options: [{ title: "Default option", values: ["Default option value"] }],
  variants: [{ title: "Default", sku, options: { "Default option": "Default option value" }, manage_inventory: true, prices: [{ currency_code: "ghs", amount: 50 }] }],
  shipping_profile_id: profile.id, sales_channels: [{ id: channel.id }], metadata: { company: "cetech", company_name: "CETECH", smoke_test: true },
} })
check(product?.id?.startsWith("prod_"), "Bridge key makes a product")
const variant = product.variants[0]
await asBridge(`/admin/products/${product.id}/variants/${variant.id}`, { method: "POST", body: { prices: [{ currency_code: "ghs", amount: 60 }] } })
await asBridge(`/admin/products/${product.id}`, { method: "POST", body: { description: "Changed by the Bridge smoke test" } })
check(true, "Bridge key changes a product and a variant's price")
const { product: read } = await asBridge(`/admin/products/${product.id}?fields=id,*variants.inventory_items`)
const itemId = read.variants[0].inventory_items[0].inventory_item_id
await asBridge(`/admin/inventory-items/${itemId}/location-levels`, { method: "POST", body: { location_id: location.id, stocked_quantity: 0 } })
await asBridge(`/admin/inventory-items/${itemId}/location-levels/${location.id}`, { method: "POST", body: { stocked_quantity: 10 } })
check(true, "Bridge key makes a stock level and sets stocked_quantity to 10")

// 3. What the Bridge may NOT do.
const refused = [
  ["DELETE", `/admin/products/${product.id}`],
  ["POST", `/admin/products/${product.id}`, { status: "draft" }],
  ["POST", `/admin/products/${product.id}`, { variants: [] }],
  ["GET", "/admin/users"],
  ["GET", "/admin/customers"],
  ["POST", "/admin/api-keys", { title: "x", type: "secret" }],
  ["POST", `/admin/products/batch`, { delete: [product.id] }],
  ["GET", "/admin/products/../users"],
]
for (const [method, path, body] of refused) {
  const { status } = await raw(path, { method, body, bridge: true })
  check(status === 403 || status === 404, `Bridge key is refused ${method} ${path} (${status})`)
}

// 4. A shop order, read and fulfilled by the Bridge.
const region = (await call("/store/regions", { store: true })).regions.find((r) => r.currency_code === "ghs")
let { cart } = await call("/store/carts", { method: "POST", store: true, body: { region_id: region.id, sales_channel_id: channel.id } })
;({ cart } = await call(`/store/carts/${cart.id}/line-items`, { method: "POST", store: true, body: { variant_id: variant.id, quantity: 3 } }))
;({ cart } = await call(`/store/carts/${cart.id}`, { method: "POST", store: true, body: { email: "bridge-smoke@example.test", shipping_address: { first_name: "Bridge", last_name: "Smoke", address_1: "1 Test Road", city: "Accra", country_code: "gh", phone: "0200000000" } } }))
const { shipping_options } = await call(`/store/shipping-options?cart_id=${cart.id}`, { store: true })
const pickup = shipping_options.find((o) => o.amount === 0 && /CETECH/.test(o.name))
;({ cart } = await call(`/store/carts/${cart.id}/shipping-methods`, { method: "POST", store: true, body: { option_id: pickup.id } }))
const { payment_collection } = await call("/store/payment-collections", { method: "POST", store: true, body: { cart_id: cart.id } })
await call(`/store/payment-collections/${payment_collection.id}/payment-sessions`, { method: "POST", store: true, body: { provider_id: "pp_system_default" } })
const done = await call(`/store/carts/${cart.id}/complete`, { method: "POST", store: true })
check(done.type === "order", `shop order ${done.order?.display_id} placed`)
const orderId = done.order.id

const { orders } = await asBridge(`/admin/orders?created_at[$gte]=${encodeURIComponent(new Date(Date.now() - 3600_000).toISOString())}&order=created_at&limit=200&fields=id,display_id,payment_status,*items`)
check(orders.some((o) => o.id === orderId), "Bridge key reads the new order in its list")
const { reservations } = await asBridge(`/admin/reservations?line_item_id[]=${done.order.items[0].id}&fields=id,line_item_id,location_id,quantity`)
check(reservations[0]?.location_id === location.id, "Bridge key reads where the order's line is held")
const { order: before } = await asBridge(`/admin/orders/${orderId}?fields=id,display_id,status,fulfillment_status,*items,*items.detail,*fulfillments`)
await asBridge(`/admin/orders/${orderId}/fulfillments`, { method: "POST", body: {
  items: before.items.map((i) => ({ id: i.id, quantity: Number(i.quantity) })), location_id: location.id, metadata: { erpnext_delivery_note: "MAT-DN-SMOKE-0001" },
} })
const { order: fulfilled } = await asBridge(`/admin/orders/${orderId}?fields=id,fulfillment_status,*fulfillments`)
check(fulfilled.fulfillment_status === "fulfilled" && fulfilled.fulfillments.some((f) => f.metadata?.erpnext_delivery_note === "MAT-DN-SMOKE-0001"), "Bridge key fulfils the order with its Delivery Note")
const parcel = fulfilled.fulfillments.find((f) => f.metadata?.erpnext_delivery_note === "MAT-DN-SMOKE-0001")
const parcelPath = `/admin/orders/${orderId}/fulfillments/${parcel.id}`
const track = "https://courier.example/track/SMOKE-1"
await asBridge(`${parcelPath}/shipments`, { method: "POST", body: {
  items: before.items.map((i) => ({ id: i.id, quantity: Number(i.quantity) })), labels: [{ tracking_number: "SMOKE-1", tracking_url: track, label_url: track }], metadata: {},
} })
const { order: shipped } = await asBridge(`/admin/orders/${orderId}?fields=id,fulfillment_status,*fulfillments,*fulfillments.labels`)
check(shipped.fulfillment_status === "shipped" && shipped.fulfillments.some((f) => f.labels?.some((l) => l.tracking_number === "SMOKE-1")), "Bridge key marks it shipped, with its tracking number")
await asBridge(`${parcelPath}/mark-as-delivered`, { method: "POST", body: {} })
const { order: delivered } = await asBridge(`/admin/orders/${orderId}?fields=id,fulfillment_status`)
check(delivered.fulfillment_status === "delivered", "Bridge key marks it delivered")
check((await raw(`${parcelPath}/cancel`, { method: "POST", body: {}, bridge: true })).status === 403, "Bridge key cannot cancel a fulfilment")
const { inventory_item } = await asBridge(`/admin/inventory-items/${itemId}?fields=id,sku,*location_levels`)
const level = inventory_item.location_levels.find((l) => l.location_id === location.id)
check(level.stocked_quantity === 7 && level.reserved_quantity === 0, `after fulfilment the hold is gone: stocked ${level.stocked_quantity}, reserved ${level.reserved_quantity}`)

// 5. A person in the dashboard is not held to the Bridge's list.
const { token } = await call("/auth/user/emailpass", { method: "POST", body: { email: process.env.MEDUSA_ADMIN_EMAIL, password: process.env.MEDUSA_ADMIN_PASSWORD } })
const users = await raw("/admin/users", { token })
check(users.status === 200, "an admin person still reads users")

// 5b. Categories from the PIM, and trade prices for a customer group (issues 53 and 64).
const stamp = Date.now()
const { product_category: category } = await asBridge("/admin/product-categories", { method: "POST", body: { name: `Bridge smoke ${stamp}`, external_id: `PIM-CAT-${stamp}`, is_active: false, is_internal: false } })
await asBridge(`/admin/product-categories/${category.id}`, { method: "POST", body: { description: "Changed by the Bridge smoke test" } })
const { product_categories } = await asBridge(`/admin/product-categories?external_id=PIM-CAT-${stamp}&fields=id,description`)
check(product_categories.length === 1 && product_categories[0].description === "Changed by the Bridge smoke test", "Bridge key makes, changes and finds a category")
check((await raw(`/admin/product-categories/${category.id}`, { method: "POST", bridge: true, body: { is_active: true } })).status === 403, "Bridge key cannot show or hide a category")
const { customer_group: group } = await asBridge("/admin/customer-groups", { method: "POST", body: { name: `Bridge smoke ${stamp}` } })
const { customer } = await call("/admin/customers", { method: "POST", token, body: { email: `bridge-smoke-${stamp}@example.test` } })
await asBridge(`/admin/customer-groups/${group.id}/customers`, { method: "POST", body: { add: [customer.id], remove: [] } })
const listBody = (id) => ({ title: `Bridge smoke ${stamp}`, description: "Smoke test", type: "override", status: "active", rules: { "customer.groups.id": [id] } })
const { price_list: list } = await asBridge("/admin/price-lists", { method: "POST", body: listBody(group.id) })
const batch = (id, body) => raw(`/admin/price-lists/${id}/prices/batch`, { method: "POST", bridge: true, body: { create: [], update: [], delete: [], ...body } })
check((await batch(list.id, { create: [{ variant_id: variant.id, currency_code: "ghs", amount: 45 }] })).status === 200, "Bridge key makes a group, puts a customer in it, and gives it a price list with a price")
const pricesOf = async (id) => (await asBridge(`/admin/price-lists/${id}?fields=id,*prices`)).price_list.prices
const [own] = await pricesOf(list.id)
check((await batch(list.id, { update: [{ id: own.id, variant_id: variant.id, currency_code: "ghs", amount: 44 }] })).status === 200 && Number((await pricesOf(list.id))[0].amount) === 44, "Bridge key changes that price")
// A group and a list a person made stay closed to the key, and so do prices of another list.
const { customer_group: staffGroup } = await call("/admin/customer-groups", { method: "POST", token, body: { name: `Staff smoke ${stamp}` } })
const { price_list: staffList } = await call("/admin/price-lists", { method: "POST", token, body: { ...listBody(staffGroup.id), prices: [{ variant_id: variant.id, currency_code: "ghs", amount: 30 }] } })
const { price_list: staffRead } = await call(`/admin/price-lists/${staffList.id}?fields=id,*prices`, { token })
const closed = [
  await raw(`/admin/customer-groups/${staffGroup.id}/customers`, { method: "POST", bridge: true, body: { add: [customer.id] } }),
  await raw("/admin/price-lists", { method: "POST", bridge: true, body: listBody(staffGroup.id) }),
  await raw("/admin/price-lists", { method: "POST", bridge: true, body: { ...listBody(group.id), rules: {} } }),
  await raw(`/admin/price-lists/${staffList.id}`, { bridge: true }),
  await batch(staffList.id, { create: [{ variant_id: variant.id, currency_code: "ghs", amount: 1 }] }),
  await batch(list.id, { delete: [staffRead.prices[0].id] }),
]
check(closed.every((r) => r.status === 403), `groups, lists and prices the Bridge did not make are refused (${closed.map((r) => r.status).join(", ")})`)
// The Bridge matches its prices by variant.
const { price_list: named } = await asBridge(`/admin/price-lists/${list.id}?fields=id,*prices,prices.price_set.variant.id`)
const matched = named.prices[0]?.variant_id ?? named.prices[0]?.price_set?.variant?.id
check(named.prices.length === 1 && matched === variant.id, `Bridge key reads which variant a price in its list is for: ${Object.keys(named.prices[0]).filter((k) => /variant|price_set/.test(k)).join(", ")}`)
check((await batch(list.id, { delete: [own.id] })).status === 200 && (await pricesOf(list.id)).length === 0, "Bridge key takes its price off")

// A sale in one shop shows the same price on the product's page and in the basket, and none in another shop.
const day = (n) => new Date(Date.now() + n * 86400_000).toISOString()
const sale = (channelId, more = {}) => ({ title: `Bridge smoke sale ${stamp}`, description: "Smoke test", type: "sale", status: "active", starts_at: day(-1), ends_at: day(1), rules: { sales_channel_id: [channelId] }, ...more })
const { sales_channel: otherShop } = await call("/admin/sales-channels", { method: "POST", token, body: { name: `Bridge smoke shop ${stamp}` } })
const { api_key: otherKey } = await call("/admin/api-keys", { method: "POST", token, body: { title: `Bridge smoke ${stamp}`, type: "publishable" } })
await call(`/admin/api-keys/${otherKey.id}/sales-channels`, { method: "POST", token, body: { add: [otherShop.id] } })
await call(`/admin/products/${product.id}`, { method: "POST", token, body: { sales_channels: [{ id: channel.id }, { id: otherShop.id }] } })
const shown = async (key) => {
  const ask = async (path) => (await (await fetch(`${base}${path}`, { headers: { "x-publishable-api-key": key } })).json())
  const fields = `region_id=${region.id}&fields=id,*variants.calculated_price`
  const { products } = await ask(`/store/products?id=${product.id}&${fields}`)
  const { product: page } = await ask(`/store/products/${product.id}?${fields}`)
  return [products[0], page].map((p) => Number(p.variants[0].calculated_price.calculated_amount)).join(", ")
}
const inBasket = async () => {
  const { cart: made } = await call("/store/carts", { method: "POST", store: true, body: { region_id: region.id, sales_channel_id: channel.id, items: [{ variant_id: variant.id, quantity: 1 }] } })
  // Two ways to fill a basket: in one step, and line by line.
  const { cart: empty } = await call("/store/carts", { method: "POST", store: true, body: { region_id: region.id, sales_channel_id: channel.id } })
  const { cart: filled } = await call(`/store/carts/${empty.id}/line-items`, { method: "POST", store: true, body: { variant_id: variant.id, quantity: 1 } })
  return [made, filled].map((c) => Number(c.items[0].unit_price)).join(", ")
}
check((await shown(pk)) === "60, 60" && (await inBasket()) === "60, 60", "before the sale: 60 in the shop and in the basket")
const { price_list: elsewhere } = await asBridge("/admin/price-lists", { method: "POST", body: sale(otherShop.id) })
await batch(elsewhere.id, { create: [{ variant_id: variant.id, currency_code: "ghs", amount: 40 }] })
check((await shown(otherKey.token)) === "40, 40", "a sale in another shop shows on that shop's product pages: 40")
check((await shown(pk)) === "60, 60" && (await inBasket()) === "60, 60", "and changes nothing in this one")
const { price_list: here } = await asBridge("/admin/price-lists", { method: "POST", body: sale(channel.id) })
await batch(here.id, { create: [{ variant_id: variant.id, currency_code: "ghs", amount: 52 }] })
const [seen, charged] = [await shown(pk), await inBasket()]
check(seen === "52, 52" && charged === "52, 52", `a sale in this shop: ${seen} in the list and on the product's page, ${charged} in baskets filled in one step and line by line`)
const wide = await Promise.all([sale(channel.id, { rules: {} }), sale(channel.id, { ends_at: null })].map((body) => raw("/admin/price-lists", { method: "POST", bridge: true, body })))
check(wide.every((r) => r.status === 403), "a sale for every shop, or without an end, is refused")
await raw(`/admin/api-keys/${otherKey.id}/revoke`, { method: "POST", token })
for (const path of [`price-lists/${here.id}`, `price-lists/${elsewhere.id}`, `sales-channels/${otherShop.id}`]) await call(`/admin/${path}`, { method: "DELETE", token })
for (const path of [`price-lists/${list.id}`, `price-lists/${staffList.id}`, `customer-groups/${group.id}`, `customer-groups/${staffGroup.id}`, `customers/${customer.id}`, `product-categories/${category.id}`]) await call(`/admin/${path}`, { method: "DELETE", token })

{
// Medusa Admin takes no product files (CM-046): an upload is public at once. Lists still pass.
const upload = async (name, type, content, authorization = `Bearer ${token}`) => {
  const form = new FormData()
  form.append("files", new Blob([content], { type }), name)
  const res = await fetch(base + "/admin/uploads", { method: "POST", headers: { authorization }, body: form })
  return { status: res.status, data: await res.json().catch(() => ({})) }
}
for (const [name, type] of [["front.jpg", "image/jpeg"], ["invoice.pdf", "application/pdf"]]) {
  const refused = await upload(name, type, "not a real file")
  check(refused.status === 400 && /in the PIM/.test(refused.data.message), `${name} is refused in Medusa Admin, with words that say where it goes`)
}
const askAddress = (originalname, mime_type) => raw("/admin/uploads/presigned-urls", { method: "POST", token, body: { originalname, mime_type, size: 10, access: "public" } })
check((await askAddress("front.jpg", "image/jpeg")).status === 400, "an address to upload a picture to is refused too")
check((await askAddress("products.csv", "text/csv")).status === 200, "an address for a list is given")
const list = await upload("products.csv", "text/csv", "Product Title\nTest")
check(list.status === 200 && list.data.files?.length === 1, "a list still uploads")
await call(`/admin/uploads/${list.data.files[0].id}`, { method: "DELETE", token })
check((await upload("products.csv", "text/csv", "x", bridgeAuth)).status === 403, "the Bridge's key uploads nothing, not even a list")

// What the shops read about pictures arrives unchanged: the kind of a picture, and a size chart with its lines (DonLoft issue 122).
const shown = [{ url: "https://media.example.test/p1/a/size-1600.webp", kind: "size_guide", alt: "Where to measure", sizes: [] }]
const chart = "Measured on: body\nS: chest 88, waist 70\nM: chest 96, waist 78"
await asBridge(`/admin/products/${product.id}`, { method: "POST", body: { metadata: { cetech_pictures: shown, cetech_specifications: [{ code: "size_chart", value: chart }] } } })
const seen = (await call(`/store/products/${product.id}?fields=metadata`, { store: true })).product.metadata
check(JSON.stringify(seen.cetech_pictures?.[0]?.kind) === '"size_guide"' && seen.cetech_pictures[0].alt === shown[0].alt && seen.cetech_specifications?.[0]?.value === chart, "a shop reads the picture's kind and the size chart as they were sent")
}

// 6. Settings, Commerce Bridge: a person makes and revokes the Bridge's key from the dashboard.
const page = await call("/admin/bridge-access", { token })
check(page.user?.email === "commerce-bridge@bridge.invalid" && page.keys.length >= 1, `the page shows the Bridge's user and ${page.keys.length} live key(s)`)
const made = await call("/admin/bridge-access/keys", { method: "POST", token, body: {} })
check(made.token?.startsWith("sk_") && made.key?.redacted, `a person makes a new Bridge key (${made.key.redacted})`)
const newAuth = `Basic ${Buffer.from(`${made.token}:`).toString("base64")}`
const withNew = (path) => fetch(base + path, { headers: { authorization: newAuth } }).then((r) => r.status)
check((await withNew("/admin/regions")) === 200 && (await withNew("/admin/users")) === 403, "the new key works and is held to the Bridge's list")
check((await raw("/admin/regions", { bridge: true })).status === 200, "making a new key leaves the existing key working")
check((await raw("/admin/bridge-access/keys", { method: "POST", body: {}, bridge: true })).status === 403, "the Bridge's key cannot make keys")
const { api_key: other } = await call("/admin/api-keys", { method: "POST", token, body: { title: "Reports", type: "secret" } })
const otherAuth = `Basic ${Buffer.from(`${other.token}:`).toString("base64")}`
const otherTry = await fetch(base + "/admin/bridge-access/keys", { method: "POST", headers: { authorization: otherAuth, "content-type": "application/json" }, body: "{}" })
check(otherTry.status === 403, "another admin's API key cannot make the Bridge's key")
await call(`/admin/api-keys/${other.id}/revoke`, { method: "POST", token, body: {} })
check((await raw(`/admin/bridge-access/keys/${other.id}/revoke`, { method: "POST", body: {}, token })).status === 404, "the page cannot revoke a key that is not the Bridge's")
await call(`/admin/bridge-access/keys/${made.key.id}/revoke`, { method: "POST", token, body: {} })
check((await withNew("/admin/regions")) === 401, "a revoked Bridge key is refused")

// 7. Signed messages for that order.
if (server) {
  for (let i = 0; i < 30 && !["order.placed", "order.fulfillment_created"].every((t) => received.some((r) => r.topic === t && r.event.order.id === orderId)); i++) {
    await new Promise((r) => setTimeout(r, 1000))
  }
  const mine = received.filter((r) => r.event.order?.id === orderId)
  check(mine.length > 0 && mine.every((r) => r.genuine), `signed messages for the order: ${mine.map((r) => r.topic).join(", ")}`)
  check(mine.some((r) => r.topic === "order.placed") && mine.some((r) => r.topic === "order.fulfillment_created"), "order.placed and order.fulfillment_created arrived")
  check(mine.every((r) => r.event.order.payment_status && r.event.order.fulfillment_status), `each message says the payment and delivery status (${mine[0].event.order.payment_status}, ${mine.at(-1).event.order.fulfillment_status})`)
  check(mine.every((r) => !JSON.stringify(r.event).includes("bridge-smoke@example.test")), "no customer email in the messages")
  if (shopSecret) {
    check(!shopReceived.some((r) => r.event.order?.id === orderId), "the CETECH shop hears nothing of a Matlao order")
    const cetech = sales_channels.find((c) => c.name === "CETECH Next.js shop")
    await asBridge(`/admin/products/${product.id}`, { method: "POST", body: { sales_channels: [{ id: channel.id }, { id: cetech.id }] } })
    for (const other of stock_locations.filter((l) => l.id !== location.id)) await asBridge(`/admin/inventory-items/${itemId}/location-levels`, { method: "POST", body: { location_id: other.id, stocked_quantity: 5 } })
    const { api_keys } = await call("/admin/api-keys?type=publishable&fields=id,token,revoked_at,*sales_channels&limit=100", { token })
    const shopKey = api_keys.find((k) => !k.revoked_at && k.sales_channels.some((c) => c.id === cetech.id))
    const atShop = async (path, body) => {
      const res = await fetch(base + path, { method: body ? "POST" : "GET", headers: { "content-type": "application/json", "x-publishable-api-key": shopKey.token }, body: body && JSON.stringify(body) })
      const data = await res.json()
      if (!res.ok) throw new Error(`${path} -> ${res.status} ${JSON.stringify(data).slice(0, 300)}`)
      return data
    }
    const { cart: basket } = await atShop("/store/carts", { region_id: region.id, sales_channel_id: cetech.id, email: "bridge-smoke@example.test", shipping_address: { first_name: "Shop", last_name: "Smoke", address_1: "1 Test Road", city: "Accra", country_code: "gh", phone: "0200000000" } })
    await atShop(`/store/carts/${basket.id}/line-items`, { variant_id: variant.id, quantity: 1 })
    const { shipping_options: [option] } = await atShop(`/store/shipping-options?cart_id=${basket.id}`)
    await atShop(`/store/carts/${basket.id}/shipping-methods`, { option_id: option.id })
    const { payment_collection: due } = await atShop("/store/payment-collections", { cart_id: basket.id })
    await atShop(`/store/payment-collections/${due.id}/payment-sessions`, { provider_id: "pp_system_default" })
    const { order: shopOrder } = await atShop(`/store/carts/${basket.id}/complete`, {})
    const about = (list) => list.filter((r) => r.event.order?.id === shopOrder.id)
    for (let i = 0; i < 30 && !(about(shopReceived).length && about(received).length); i++) await new Promise((r) => setTimeout(r, 1000))
    check(about(shopReceived).length === 1 && about(shopReceived)[0].genuine && about(shopReceived)[0].topic === "order.placed", "the CETECH shop gets one signed order.placed for its own order")
    check(about(received).some((r) => r.genuine && r.topic === "order.placed"), "the Bridge gets its own message for that order too")
    check(!JSON.stringify(about(shopReceived)).includes("bridge-smoke@example.test"), "no customer email in the shop's message")
    await call(`/admin/orders/${shopOrder.id}/cancel`, { method: "POST", token, body: {} })
  }
  server.close()
}

await call(`/admin/products/${product.id}`, { method: "DELETE", token })
console.log("bridge smoke passed")
