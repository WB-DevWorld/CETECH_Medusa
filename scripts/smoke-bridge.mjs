// End-to-end check of what the Commerce Bridge does at Medusa, on a NON-production server,
// with the Bridge's own key: the reads of its connection test, a product made and priced, a
// stock level made and set, an order placed in the shop, read back and fulfilled; and that the
// key is refused everything else. With BRIDGE_WEBHOOK_SECRET set, it also listens on
// WEBHOOK_PORT (default 9911) and checks the server's signed messages for that order.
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
const received = []
let server
if (secret) {
  server = createServer((req, res) => {
    let body = ""
    req.on("data", (c) => (body += c))
    req.on("end", () => {
      const ts = req.headers["x-medusa-timestamp"]
      const expected = createHmac("sha256", secret).update(`${ts}.${body}`).digest("base64")
      const genuine = expected === req.headers["x-medusa-signature"] && Math.abs(Date.now() / 1000 - Number(ts)) < 300
      received.push({ genuine, topic: req.headers["x-medusa-topic"], event: JSON.parse(body) })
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
const { regions: [region] } = await call("/store/regions", { store: true })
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

const { orders } = await asBridge(`/admin/orders?created_at[$gte]=${encodeURIComponent(new Date(Date.now() - 3600_000).toISOString())}&order=created_at&fields=id,display_id,payment_status,*items`)
check(orders.some((o) => o.id === orderId), "Bridge key reads the new order in its list")
const { reservations } = await asBridge(`/admin/reservations?line_item_id[]=${done.order.items[0].id}&fields=id,line_item_id,location_id,quantity`)
check(reservations[0]?.location_id === location.id, "Bridge key reads where the order's line is held")
const { order: before } = await asBridge(`/admin/orders/${orderId}?fields=id,display_id,status,fulfillment_status,*items,*items.detail,*fulfillments`)
await asBridge(`/admin/orders/${orderId}/fulfillments`, { method: "POST", body: {
  items: before.items.map((i) => ({ id: i.id, quantity: Number(i.quantity) })), location_id: location.id, metadata: { erpnext_delivery_note: "MAT-DN-SMOKE-0001" },
} })
const { order: fulfilled } = await asBridge(`/admin/orders/${orderId}?fields=id,fulfillment_status,*fulfillments`)
check(fulfilled.fulfillment_status === "fulfilled" && fulfilled.fulfillments.some((f) => f.metadata?.erpnext_delivery_note === "MAT-DN-SMOKE-0001"), "Bridge key fulfils the order with its Delivery Note")
const { inventory_item } = await asBridge(`/admin/inventory-items/${itemId}?fields=id,sku,*location_levels`)
const level = inventory_item.location_levels.find((l) => l.location_id === location.id)
check(level.stocked_quantity === 7 && level.reserved_quantity === 0, `after fulfilment the hold is gone: stocked ${level.stocked_quantity}, reserved ${level.reserved_quantity}`)

// 5. A person in the dashboard is not held to the Bridge's list.
const { token } = await call("/auth/user/emailpass", { method: "POST", body: { email: process.env.MEDUSA_ADMIN_EMAIL, password: process.env.MEDUSA_ADMIN_PASSWORD } })
const users = await raw("/admin/users", { token })
check(users.status === 200, "an admin person still reads users")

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
  check(mine.every((r) => !JSON.stringify(r.event).includes("bridge-smoke@example.test")), "no customer email in the messages")
  server.close()
}

await call(`/admin/products/${product.id}`, { method: "DELETE", token })
console.log("bridge smoke passed")
