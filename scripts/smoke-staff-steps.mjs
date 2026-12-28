// Checks what staff are told to do next (CM-059), on a local server only: a product in each shop from
// hidden draft to for sale, sold out and taken off, as the Bridge reads it; and orders from "check the
// payment" to "finished", for a pickup and a delivery. KEEP=yes leaves the last ones, to look at in Admin. Usage:
//   MEDUSA_URL=http://localhost:9000 BRIDGE_SECRET_KEY=sk_... MEDUSA_ADMIN_EMAIL=... \
//   MEDUSA_ADMIN_PASSWORD=... node scripts/smoke-staff-steps.mjs
const base = process.env.MEDUSA_URL ?? "http://localhost:9000"
const sk = process.env.BRIDGE_SECRET_KEY
if (process.env.MEDUSA_ENV === "production") throw new Error("Refusing to run on production (MEDUSA_ENV=production): it makes test products and orders")
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) throw new Error("Run this against a local server only")
if (!sk) throw new Error("BRIDGE_SECRET_KEY is needed")

let staff, pk
async function raw(path, body, who = "staff", method = body ? "POST" : "GET") {
  const headers = { "content-type": "application/json" }
  if (who === "bridge") headers.authorization = `Basic ${Buffer.from(`${sk}:`).toString("base64")}`
  else if (who === "shop") headers["x-publishable-api-key"] = pk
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

staff = (await call("/auth/user/emailpass", { email: process.env.MEDUSA_ADMIN_EMAIL, password: process.env.MEDUSA_ADMIN_PASSWORD })).token
const { sales_channels } = await call("/admin/sales-channels?limit=100")
const [matlao, cetech] = ["Matlao shop", "CETECH Next.js shop"].map((name) => sales_channels.find((c) => c.name === name).id)
const { api_keys } = await call("/admin/api-keys?type=publishable&limit=100&fields=id,token,*sales_channels")
pk = api_keys.find((k) => k.sales_channels.length === 1 && k.sales_channels[0].id === matlao).token
const { stock_locations } = await call("/admin/stock-locations?fields=id,metadata&limit=100")
const store = stock_locations.find((l) => l.metadata?.company === "cb").id
const { shipping_profiles: [profile] } = await call("/admin/shipping-profiles?type=default")
const region = (await call("/store/regions", undefined, "shop")).regions.find((r) => r.currency_code === "ghs").id

const stamp = Date.now(), made = []
async function product(name, prices, channels, stock) {
  const sku = `STEPS-${name}-${stamp}`
  const { product } = await call("/admin/products?fields=id,external_id,*variants,*variants.inventory_items", {
    title: `Smoke ${name} (not for sale)`, handle: sku.toLowerCase(), external_id: `PIM-${sku}`, status: "draft", options: [{ title: "Size", values: ["One"] }],
    variants: [{ title: "One", sku, options: { Size: "One" }, manage_inventory: true, prices }], shipping_profile_id: profile.id, sales_channels: channels.map((id) => ({ id })), metadata: { company: "cb", smoke_test: true },
  }, "bridge")
  made.push(product.id)
  await call(`/admin/inventory-items/${product.variants[0].inventory_items[0].inventory_item_id}/location-levels`, { location_id: store, stocked_quantity: stock })
  return { id: product.id, external: product.external_id, variant: product.variants[0].id, item: product.variants[0].inventory_items[0].inventory_item_id }
}
const cedis = [{ currency_code: "ghs", amount: 50 }]
const results = (q) => call(`/admin/bridge/shop-results?${q}`, undefined, "bridge")
const at = async (p, channel) => (await results(`product_id=${p.id}`)).products[0].shops.find((s) => s.sales_channel_id === channel)
const next = async (id) => (await call(`/admin/orders/${id}/next-step`)).next_step

try {
  // The product, as the Bridge's key reads it.
  const p = await product("brush", cedis, [matlao], 20), bare = await product("no-price", [], [matlao], 5)
  const first = await results(`external_id=${p.external},PIM-nowhere`)
  check(first.products.length === 1 && first.products[0].admin_path === `/app/products/${p.id}` && first.missing.join() === "PIM-nowhere", "found by the PIM's id; one Medusa doesn't have is named as missing")
  check(first.products[0].handle && first.products[0].shops.every((x) => x.currency === "ghs"), "with the product's address in the shops, and the currency of each answer")
  const wrongKey = await fetch(`${base}/admin/bridge/shop-results?external_id=${p.external}`, { headers: { authorization: `Basic ${Buffer.from("sk_wrong:").toString("base64")}` } })
  check(wrongKey.status === 401, `a wrong key is told apart from one that may not ask (${wrongKey.status})`)
  let shop = await at(p, matlao)
  check(shop.state === "hidden_draft" && !shop.can_be_bought && shop.next.where === "medusa", "arrived, but a hidden draft: a person publishes it")
  check((await at(p, cetech)).state === "not_in_shop", "the other shop doesn't have it")
  check((await at(bare, matlao)).next.where === "erpnext", "a draft without a price goes back to ERPNext first")
  let todo = await call("/admin/to-do")
  const listed = (list, id) => list.some((x) => x.product_id === id)
  check(listed(todo.ready_to_publish, p.id) && !listed(todo.ready_to_publish, bare.id) && listed(todo.not_ready, bare.id), "the To do page asks to publish the first, not the one without a price")
  await call(`/admin/products/${p.id}`, { status: "published" })
  await call(`/admin/products/${bare.id}`, { status: "published" })
  shop = await at(p, matlao)
  check(shop.state === "for_sale" && shop.can_be_bought && shop.variants[0].price === 50 && shop.variants[0].available === 20, "published: shoppers can buy it, 20 at GHS 50")
  check((await at(bare, matlao)).state === "cannot_be_bought", "published without a price: seen, but nobody can buy it")
  await call(`/admin/inventory-items/${p.item}/location-levels/${store}`, { stocked_quantity: 0 }, "bridge")
  check((await at(p, matlao)).state === "sold_out", "no stock left: sold out")
  await call(`/admin/inventory-items/${p.item}/location-levels/${store}`, { stocked_quantity: 20 }, "bridge")
  check((await raw("/admin/bridge/shop-results", undefined, "bridge")).status === 400 && (await raw("/admin/to-do", undefined, "bridge")).status === 403, "a question without an id is refused, and the Bridge's key can't read the To do page")

  // Orders paid by Mobile Money, as staff see them.
  const png = `data:image/png;base64,${"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="}`
  let n = 0
  async function order(pickup) {
    const email = `steps${++n}@example.test`
    const { cart } = await call("/store/carts", { region_id: region, email, shipping_address: { first_name: "Steps", last_name: "Smoke", address_1: "1 Test Road", city: "Accra", country_code: "gh", phone: `02000000${10 + n}` }, items: [{ variant_id: p.variant, quantity: 1 }] }, "shop")
    const { shipping_options } = await call(`/store/shipping-options?cart_id=${cart.id}`, undefined, "shop")
    await call(`/store/carts/${cart.id}/shipping-methods`, { option_id: shipping_options.find((o) => (o.amount === 0) === pickup).id }, "shop")
    const { payment_collection } = await call("/store/payment-collections", { cart_id: cart.id }, "shop")
    await call(`/store/payment-collections/${payment_collection.id}/payment-sessions`, { provider_id: "pp_momo_momo" }, "shop")
    const { order } = await call(`/store/carts/${cart.id}/complete`, undefined, "shop", "POST")
    return { id: order.id, email, pickup, items: order.items.map((i) => ({ id: i.id, quantity: i.quantity })) }
  }
  const prove = (o) => call(`/store/momo/${o.id}/proof`, { email: o.email, transaction_id: `STEPS${stamp}${o.email.replace(/\D/g, "")}`, screenshot: png }, "shop")
  for (const pickup of [true, false]) {
    const o = await order(pickup), kind = pickup ? "pickup" : "delivery"
    check((await next(o.id)).key === "wait_for_payment", `${kind}: wait for the customer to pay`)
    await prove(o)
    const step = await next(o.id)
    check(step.key === "check_momo" && step.link.to.startsWith("/momo?payment="), `${kind}: check the payment, with the way to it`)
    check((await call("/admin/to-do")).orders.some((x) => x.order.id === o.id), `${kind}: the To do page has it`)
    await call(`/admin/momo/${step.link.to.split("=")[1]}/confirm`, {})
    check((await next(o.id)).key === "pack" && (await call("/admin/to-do")).with_erpnext.some((x) => x.order.id === o.id), `${kind}: paid, so ERPNext has it now`)
    const { order: packed } = await call(`/admin/orders/${o.id}/fulfillments?fields=id,*fulfillments`, { items: o.items, location_id: store }, "bridge")
    const parcel = packed.fulfillments[0].id
    check((await next(o.id)).key === (pickup ? "hand_over" : "send"), `${kind}: packed, so ${pickup ? "hand it over" : "mark it as sent"}`)
    if (!pickup) {
      await call(`/admin/orders/${o.id}/fulfillments/${parcel}/shipments`, { items: o.items })
      check((await next(o.id)).key === "deliver", "delivery: sent, so mark it as delivered")
    }
    await call(`/admin/orders/${o.id}/fulfillments/${parcel}/mark-as-delivered`, {})
    check((await next(o.id)).key === "done" && !(await call("/admin/to-do")).orders.some((x) => x.order.id === o.id), `${kind}: finished, and off the To do page`)
  }
  const wrong = await order(true)
  await prove(wrong)
  await call(`/admin/momo/${(await next(wrong.id)).link.to.split("=")[1]}/reject`, { reason: "The payment did not arrive." })
  check((await next(wrong.id)).key === "stopped", "rejected: cancelled, nothing is sent")

  if (process.env.KEEP === "yes") {
    await product("comb", cedis, [matlao, cetech], 9)
    await product("mirror", [], [cetech], 3)
    for (const pickup of [true, false, true]) await prove(await order(pickup))
    await order(true)
    console.log("Left for looking at: two drafts, three payments to check, one waiting")
  }
} finally {
  if (process.env.KEEP !== "yes") for (const id of made) await raw(`/admin/products/${id}`, undefined, "staff", "DELETE")
}
console.log("Staff steps passed")
