// End-to-end check of CETECH's Medusa shop (M-117) on a NON-production server:
// a test product with 10 units at the Consolidated Businesses store, a basket of 3, pickup, the manual
// payment provider, then the order and the stock it reserved. Usage:
//   MEDUSA_URL=http://localhost:9000 MEDUSA_PUBLISHABLE_KEY=pk_... \
//   MEDUSA_ADMIN_EMAIL=... MEDUSA_ADMIN_PASSWORD=... node scripts/smoke-checkout.mjs
const base = process.env.MEDUSA_URL ?? "http://localhost:9000"
const pk = process.env.MEDUSA_PUBLISHABLE_KEY
if (!pk) throw new Error("MEDUSA_PUBLISHABLE_KEY is needed")
if (process.env.MEDUSA_ENV === "production") throw new Error("Refusing to run on production (MEDUSA_ENV=production): it makes test products")
if (/matlao\.com/.test(base) && !/staging/.test(base)) throw new Error("Refusing to run against production")

async function call(path, { method = "GET", body, token, store = false } = {}) {
  const headers = { "content-type": "application/json" }
  if (token) headers.authorization = `Bearer ${token}`
  if (store) headers["x-publishable-api-key"] = pk
  const res = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined })
  const text = await res.text()
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${text.slice(0, 300)}`)
  return text ? JSON.parse(text) : {}
}
const check = (cond, msg) => { if (!cond) throw new Error("FAILED: " + msg); console.log("ok  " + msg) }

const { token } = await call("/auth/user/emailpass", { method: "POST", body: { email: process.env.MEDUSA_ADMIN_EMAIL, password: process.env.MEDUSA_ADMIN_PASSWORD } })
// Staff sign in by password (above); customers have no sign-in here (authMethodsPerActor in medusa-config.ts).
for (const path of ["/auth/customer/emailpass/register", "/auth/customer/emailpass"]) {
  const res = await fetch(base + path, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })
  check(res.status === 400 && /not allowed to use the auth provider/.test(await res.text()), `customers are refused at ${path}`)
}
// CM-028: the Matlao shop sells from the Consolidated Businesses store only (CI takes CETECH out of it first,
// as on staging). The product also has stock at the CETECH store, which the Matlao cart must not use.
const { stock_locations: [location] } = await call("/admin/stock-locations?name=Consolidated%20Businesses%20store", { token })
const { stock_locations: [cetechLocation] } = await call("/admin/stock-locations?name=CETECH%20store", { token })
const { sales_channels: [channel] } = await call("/admin/sales-channels?name=Matlao%20shop", { token })
const { shipping_profiles: [profile] } = await call("/admin/shipping-profiles?type=default", { token })
const region = (await call("/store/regions", { store: true })).regions.find((r) => r.currency_code === "ghs")
check(region?.currency_code === "ghs", "Ghana region in cedis")

const handle = `smoke-${Date.now()}`
const { product } = await call("/admin/products", { method: "POST", token, body: {
  title: "Smoke test drill (not for sale)", handle, status: "published",
  options: [{ title: "Size", values: ["One"] }],
  variants: [{ title: "One", sku: handle, options: { Size: "One" }, manage_inventory: true, prices: [{ currency_code: "ghs", amount: 100 }] }],
  shipping_profile_id: profile.id, sales_channels: [{ id: channel.id }], metadata: { smoke_test: true, company: "cb" },
} })
const variant = product.variants[0]
const { variants: [withInv] } = await call(`/admin/products/${product.id}/variants?fields=id,inventory_items.inventory_item_id`, { token })
const inventoryItemId = withInv.inventory_items[0].inventory_item_id
await call(`/admin/inventory-items/${inventoryItemId}/location-levels`, { method: "POST", token, body: { location_id: location.id, stocked_quantity: 10 } })
await call(`/admin/inventory-items/${inventoryItemId}/location-levels`, { method: "POST", token, body: { location_id: cetechLocation.id, stocked_quantity: 10 } })

// Matlao sends the goods' owner and source on each line (CM-025); they must reach the order.
const owner = { owner: "kingsales", owner_name: "KingSales", matlao_source: "cetech" }
// CM-048: a public holiday without deliveries, five to six days from now (not on a Sunday).
const ahead = (days) => new Date(Date.now() + days * 864e5)
const holiday = { date: (ahead(5).getUTCDay() === 0 ? ahead(6) : ahead(5)).toISOString().slice(0, 10), name: "Smoke test holiday" }
// It is taken away again at once, also when a check fails, so a shop on this server never shows it for long.
const setHoliday = (deliveries) => call("/admin/delivery-holidays", { method: "POST", token, body: { company: "cb", ...holiday, deliveries } })
const removeHoliday = () => call(`/admin/delivery-holidays?company=cb&date=${holiday.date}`, { method: "DELETE", token })
const closedOf = (choice) => JSON.stringify(choice?.metadata?.cetech_delivery?.closed)
let { cart } = await call("/store/carts", { method: "POST", store: true, body: { region_id: region.id, sales_channel_id: channel.id } })
;({ cart } = await call(`/store/carts/${cart.id}/line-items`, { method: "POST", store: true, body: { variant_id: variant.id, quantity: 3, metadata: owner } }))
;({ cart } = await call(`/store/carts/${cart.id}`, { method: "POST", store: true, body: { email: "smoke@example.test", shipping_address: { first_name: "Smoke", last_name: "Test", address_1: "1 Test Road", city: "Accra", country_code: "gh", phone: "0200000000" } } }))
check(Number(cart.total) === 300, `basket total GHS ${cart.total} (tax-inclusive 3 x 100)`)
// Until staff have saved a first holiday nobody knows the days without delivery, so no day is promised.
const lists = await call("/admin/delivery-holidays", { token })
if (lists.companies.find((c) => c.company === "cb")?.listed !== true) {
  const { shipping_options: unlisted } = await call(`/store/shipping-options?cart_id=${cart.id}`, { store: true })
  const said = unlisted.find((o) => /^Next-day delivery in Greater Accra from Consolidated/.test(o.name)).metadata.cetech_delivery
  check(said.order_by === "17:00" && !("closed" in said) && !("day_if_paid_now" in said), `without a holiday list, next-day names no day: ${JSON.stringify(said)}`)
}
await removeHoliday()
await setHoliday(null)
let shipping_options
try { ({ shipping_options } = await call(`/store/shipping-options?cart_id=${cart.id}`, { store: true })) } finally { await removeHoliday() }
const names = shipping_options.map((o) => `${o.name} ${o.amount}`)
check(shipping_options.length >= 2, `delivery and pickup offered before payment: ${names.join(", ")}`)
check(!shipping_options.some((o) => /CETECH/.test(o.name)), "no CETECH delivery or pickup in the Matlao shop")
// MX-007: delivery is charged at GHS 30 and lands in the total; then the shopper switches to pickup.
const delivery = shipping_options.find((o) => o.amount === 30 && /^Delivery from Consolidated Businesses/.test(o.name))
check(!!delivery, `Consolidated Businesses delivery offered at GHS 30: ${names.join(", ")}`)
;({ cart } = await call(`/store/carts/${cart.id}/shipping-methods`, { method: "POST", store: true, body: { option_id: delivery.id } }))
check(Number(cart.shipping_total) === 30 && Number(cart.total) === 330, `with delivery: shipping GHS ${cart.shipping_total}, total GHS ${cart.total} (300 + 30)`)
const pickup = shipping_options.find((o) => o.amount === 0 && /^Pick up at the Consolidated Businesses/.test(o.name))
// The owner's delivery services (23 Dec): next day GHS 50 and same day GHS 80 in Greater Accra, and the
// GHS 30 leg to an Accra bus station, beside the GHS 30 Delivery, each from the basket's company.
const accra = shipping_options.find((o) => /^Next-day delivery in Greater Accra from Consolidated Businesses/.test(o.name))
const station = shipping_options.find((o) => /^Outside Greater Accra, by bus from Consolidated Businesses/.test(o.name))
check(station?.amount === 30, `bus station delivery offered at GHS 30: ${names.join(", ")}`)
check(!shipping_options.some((o) => /^Greater Accra delivery from/.test(o.name)), "no GHS 25 Greater Accra option (withdrawn by the owner, 23 Dec)")
check(accra?.amount === 50, `next-day delivery offered at GHS 50: ${names.join(", ")}`)
// CM-060: same-day is offered only while it can arrive today. The hours are written on the choice itself, so
// that this check gives the same result at every hour; afterwards the choice is as it was.
const { shipping_options: [sameDay] } = await call("/admin/shipping-options?limit=100&fields=id,metadata,type.code", { token }).then(({ shipping_options: all }) => ({ shipping_options: all.filter((o) => o.type?.code === "cb-delivery-same-day") }))
// Medusa merges metadata and drops a field sent as "", so leaving the field out would keep the test hours.
const sameDayHours = (hours) => call(`/admin/shipping-options/${sameDay.id}`, { method: "POST", token, body: { metadata: { ...sameDay.metadata, cetech_delivery: hours } } })
const offeredNow = async (cartId) => (await call(`/store/shipping-options?cart_id=${cartId}`, { store: true })).shipping_options
const open = { order_by: "23:59", free_before: "23:59", closed_weekdays: [] }
const over = { order_by: "00:00", free_before: "00:00", closed_weekdays: [] }
const todayInGhana = () => new Date().toISOString().slice(0, 10)
const facts = (choice) => choice?.metadata?.cetech_delivery ?? {}
try {
  await sameDayHours(open)
  const during = (await offeredNow(cart.id)).find((o) => o.id === sameDay.id)
  check(during?.amount === 80 && facts(during).day_if_paid_now === todayInGhana(), `before its hour, same-day is offered at GHS 80 and arrives today: ${facts(during).day_if_paid_now}`)
  await sameDayHours(over)
  const late = await offeredNow(cart.id)
  check(!late.some((o) => o.id === sameDay.id) && late.some((o) => o.id === accra.id) && late.length === shipping_options.filter((o) => o.id !== sameDay.id).length, `after its hour, same-day is gone and every other choice stays: ${late.map((o) => o.name).join(", ")}`)
} finally {
  await sameDayHours(sameDay.metadata?.cetech_delivery ?? "")
}
check(facts(accra).order_by === "17:00" && facts(accra).counted_from === "payment" && facts(accra).timezone === "Africa/Accra" && JSON.stringify(facts(accra).closed_weekdays) === '["sunday"]', `next-day says its hour and days: ${JSON.stringify(facts(accra))}`)
check(facts(accra).day_if_paid_now > todayInGhana(), `next-day says the day it arrives: ${facts(accra).day_if_paid_now}`)
check(facts(station).order_by === undefined && facts(pickup).order_by === undefined, "bus and pickup say no hour")
check(closedOf(accra) === JSON.stringify([holiday]), `a holiday nobody has chosen for yet is closed on next-day delivery: ${closedOf(accra)}`)
check(closedOf(station) === undefined && closedOf(pickup) === undefined, "bus and pickup promise no day, so they carry no closed days")
await setHoliday(true)
let openAgain
try { openAgain = (await call(`/store/shipping-options?cart_id=${cart.id}`, { store: true })).shipping_options.find((o) => o.id === accra.id) } finally { await removeHoliday() }
check(closedOf(openAgain) === "[]", `with deliveries that day the list is empty: ${closedOf(openAgain)}`)
;({ cart } = await call(`/store/carts/${cart.id}/shipping-methods`, { method: "POST", store: true, body: { option_id: pickup.id } }))
check(Number(cart.shipping_total) === 0 && Number(cart.total) === 300 && cart.shipping_methods.length === 1, `switched to pickup: one shipping method, shipping GHS ${cart.shipping_total}, total GHS ${cart.total}`)
const { payment_collection } = await call("/store/payment-collections", { method: "POST", store: true, body: { cart_id: cart.id } })
await call(`/store/payment-collections/${payment_collection.id}/payment-sessions`, { method: "POST", store: true, body: { provider_id: "pp_system_default" } })
const done = await call(`/store/carts/${cart.id}/complete`, { method: "POST", store: true })
check(done.type === "order", `cart became order ${done.order?.display_id}`)
const { order: withLines } = await call(`/admin/orders/${done.order.id}?fields=id,sales_channel_id,items.metadata`, { token })
const kept = withLines.items[0]?.metadata ?? {}
check(kept.owner === owner.owner && kept.owner_name === owner.owner_name && kept.matlao_source === owner.matlao_source, `line owner tags kept on the order: ${JSON.stringify(kept)}`)
check(withLines.sales_channel_id === channel.id, "order carries the Matlao sales channel")

const { inventory_item } = await call(`/admin/inventory-items/${inventoryItemId}?fields=location_levels.*`, { token })
const level = inventory_item.location_levels.find((l) => l.location_id === location.id)
const cetechLevel = inventory_item.location_levels.find((l) => l.location_id === cetechLocation.id)
check(cetechLevel.reserved_quantity === 0, `CETECH store's stock untouched: reserved ${cetechLevel.reserved_quantity}`)
check(level.stocked_quantity === 10 && level.reserved_quantity === 3 && level.available_quantity === 7, `Consolidated Businesses store: stocked ${level.stocked_quantity}, reserved ${level.reserved_quantity}, available ${level.available_quantity}`)

// Cancellation releases the hold (scenario 7 of the architecture doc), then clean up.
await call(`/admin/orders/${done.order.id}/cancel`, { method: "POST", token })
const after = (await call(`/admin/inventory-items/${inventoryItemId}?fields=location_levels.*`, { token })).inventory_item.location_levels.find((l) => l.location_id === location.id)
check(after.reserved_quantity === 0 && after.available_quantity === 10, `after cancelling: reserved ${after.reserved_quantity}, available ${after.available_quantity}`)
// CM-026: a product outside the cart's channel is refused, even with stock at a location of that channel.
const outsideHandle = `smoke-outside-${Date.now()}`
const { product: outside } = await call("/admin/products", { method: "POST", token, body: {
  title: "Smoke test, not in the Matlao shop", handle: outsideHandle, status: "published",
  options: [{ title: "Size", values: ["One"] }],
  variants: [{ title: "One", sku: outsideHandle, options: { Size: "One" }, manage_inventory: true, prices: [{ currency_code: "ghs", amount: 100 }] }],
  shipping_profile_id: profile.id, sales_channels: [], metadata: { smoke_test: true, company: "cetech" },
} })
const { variants: [outsideInv] } = await call(`/admin/products/${outside.id}/variants?fields=id,inventory_items.inventory_item_id`, { token })
await call(`/admin/inventory-items/${outsideInv.inventory_items[0].inventory_item_id}/location-levels`, { method: "POST", token, body: { location_id: location.id, stocked_quantity: 10 } })
const { cart: second } = await call("/store/carts", { method: "POST", store: true, body: { region_id: region.id, sales_channel_id: channel.id } })
let refused = ""
try { await call(`/store/carts/${second.id}/line-items`, { method: "POST", store: true, body: { variant_id: outside.variants[0].id, quantity: 1 } }) } catch (e) { refused = String(e.message) }
check(/Not sold in this shop/.test(refused), `product outside the Matlao channel refused: ${refused.slice(0, 120) || "it was added"}`)
// The same in one step: a basket made together with its lines, as from a bag saved earlier.
let refusedWhole = ""
try { await call("/store/carts", { method: "POST", store: true, body: { region_id: region.id, sales_channel_id: channel.id, items: [{ variant_id: outside.variants[0].id, quantity: 1 }] } }) } catch (e) { refusedWhole = String(e.message) }
check(/Not sold in this shop/.test(refusedWhole), `and refused in a basket made with it: ${refusedWhole.slice(0, 120) || "the basket was made"}`)
check(!/variant_/.test(refused) && /Smoke test, not in the Matlao shop/.test(refused), `the refusal names the product, not its id (MX-006): ${refused.slice(0, 160)}`)
await call(`/admin/products/${outside.id}`, { method: "DELETE", token })

// MX-002: a product taken off the shop after it is in the basket still completes (the shopper may
// have paid), and the order is marked so staff check it before promising the goods.
const lateHandle = `smoke-late-${Date.now()}`
const { product: late } = await call("/admin/products", { method: "POST", token, body: {
  title: "Smoke test, withdrawn after basket", handle: lateHandle, status: "published",
  options: [{ title: "Size", values: ["One"] }],
  variants: [{ title: "One", sku: lateHandle, options: { Size: "One" }, manage_inventory: true, prices: [{ currency_code: "ghs", amount: 100 }] }],
  shipping_profile_id: profile.id, sales_channels: [{ id: channel.id }], metadata: { smoke_test: true, company: "cb" },
} })
const { variants: [lateInv] } = await call(`/admin/products/${late.id}/variants?fields=id,inventory_items.inventory_item_id`, { token })
await call(`/admin/inventory-items/${lateInv.inventory_items[0].inventory_item_id}/location-levels`, { method: "POST", token, body: { location_id: location.id, stocked_quantity: 5 } })
let { cart: third } = await call("/store/carts", { method: "POST", store: true, body: { region_id: region.id, sales_channel_id: channel.id } })
;({ cart: third } = await call(`/store/carts/${third.id}/line-items`, { method: "POST", store: true, body: { variant_id: late.variants[0].id, quantity: 1 } }))
;({ cart: third } = await call(`/store/carts/${third.id}`, { method: "POST", store: true, body: { email: "smoke@example.test", shipping_address: { first_name: "Smoke", last_name: "Test", address_1: "1 Test Road", city: "Accra", country_code: "gh", phone: "0200000000" } } }))
;({ cart: third } = await call(`/store/carts/${third.id}/shipping-methods`, { method: "POST", store: true, body: { option_id: accra.id } }))
const { payment_collection: thirdPc } = await call("/store/payment-collections", { method: "POST", store: true, body: { cart_id: third.id } })
await call(`/store/payment-collections/${thirdPc.id}/payment-sessions`, { method: "POST", store: true, body: { provider_id: "pp_system_default" } })
await call(`/admin/products/${late.id}`, { method: "POST", token, body: { sales_channels: [] } })
await setHoliday(false)
let lateDone
try { lateDone = await call(`/store/carts/${third.id}/complete`, { method: "POST", store: true }) } finally { await removeHoliday() }
check(lateDone.type === "order", `a basket whose product left the shop after payment still becomes order ${lateDone.order?.display_id}`)
// CM-048: the order keeps the closed days it was made with, also after the list changes.
const { order: promised } = await call(`/admin/orders/${lateDone.order.id}?fields=id,*shipping_methods`, { token })
check(closedOf(promised.shipping_methods[0]) === JSON.stringify([holiday]), `the order keeps its closed days: ${closedOf(promised.shipping_methods[0])}`)
let flagged = null
for (let i = 0; i < 20 && !flagged; i++) {
  const { order } = await call(`/admin/orders/${lateDone.order.id}?fields=id,metadata`, { token })
  flagged = order.metadata?.lines_not_in_shop ?? null
  if (!flagged) await new Promise((r) => setTimeout(r, 500))
}
check(Array.isArray(flagged) && flagged.length === 1 && /withdrawn after basket/.test(flagged[0].title), `order marked for staff (MX-002): ${JSON.stringify(flagged)}`)
await call(`/admin/orders/${lateDone.order.id}/cancel`, { method: "POST", token })
await call(`/admin/products/${late.id}`, { method: "DELETE", token })
// Free next-day Greater Accra delivery from GHS 10,000 of goods (published terms); the bus station leg stays GHS 30.
const bigHandle = `smoke-big-${Date.now()}`
const { product: big } = await call("/admin/products", { method: "POST", token, body: {
  title: "Smoke test, large order", handle: bigHandle, status: "published",
  options: [{ title: "Size", values: ["One"] }],
  variants: [{ title: "One", sku: bigHandle, options: { Size: "One" }, manage_inventory: false, prices: [{ currency_code: "ghs", amount: 5000 }] }],
  shipping_profile_id: profile.id, sales_channels: [{ id: channel.id }], metadata: { smoke_test: true, company: "cb" },
} })
let { cart: fourth } = await call("/store/carts", { method: "POST", store: true, body: { region_id: region.id, sales_channel_id: channel.id } })
;({ cart: fourth } = await call(`/store/carts/${fourth.id}/line-items`, { method: "POST", store: true, body: { variant_id: big.variants[0].id, quantity: 1 } }))
;({ cart: fourth } = await call(`/store/carts/${fourth.id}`, { method: "POST", store: true, body: { email: "smoke@example.test", shipping_address: { first_name: "Smoke", last_name: "Test", address_1: "1 Test Road", city: "Accra", country_code: "gh", phone: "0200000000" } } }))
const priced = async () => (await call(`/store/shipping-options?cart_id=${fourth.id}`, { store: true })).shipping_options
let opts = await priced()
check(opts.find((o) => /^Next-day delivery in Greater Accra from Consolidated/.test(o.name))?.amount === 50, `GHS 5,000 of goods: next-day delivery still GHS 50`)
;({ cart: fourth } = await call(`/store/carts/${fourth.id}/line-items/${fourth.items[0].id}`, { method: "POST", store: true, body: { quantity: 2 } }))
opts = await priced()
const free = opts.find((o) => /^Next-day delivery in Greater Accra from Consolidated/.test(o.name))
check(free?.amount === 0, `GHS 10,000 of goods: next-day delivery free: ${opts.map((o) => `${o.name} ${o.amount}`).join(", ")}`)
check(opts.find((o) => /^Outside Greater Accra, by bus from Consolidated/.test(o.name))?.amount === 30, "GHS 10,000 of goods: bus station leg still GHS 30")
try {
  // Free delivery has its own, earlier hour (CM-060).
  await sameDayHours(open)
  check((await priced()).find((o) => o.id === sameDay.id)?.amount === 0, "GHS 10,000 of goods: same-day delivery free")
  await sameDayHours({ ...open, free_before: "00:00" })
  check(!(await priced()).some((o) => o.id === sameDay.id), "free same-day is gone after its own hour, while a paid one would still go")
} finally {
  await sameDayHours(sameDay.metadata?.cetech_delivery ?? "")
}
;({ cart: fourth } = await call(`/store/carts/${fourth.id}/shipping-methods`, { method: "POST", store: true, body: { option_id: free.id } }))
check(Number(fourth.shipping_total) === 0 && Number(fourth.total) === 10000, `free delivery in the total: shipping GHS ${fourth.shipping_total}, total GHS ${fourth.total}`)
// The order keeps the hours and closed days as the shopper saw them; the day itself is counted from the payment.
const { payment_collection: fourthPayment } = await call("/store/payment-collections", { method: "POST", store: true, body: { cart_id: fourth.id } })
await call(`/store/payment-collections/${fourthPayment.id}/payment-sessions`, { method: "POST", store: true, body: { provider_id: "pp_system_default" } })
const { order: nextDayOrder } = await call(`/store/carts/${fourth.id}/complete`, { method: "POST", store: true })
const { order: stored } = await call(`/admin/orders/${nextDayOrder.id}?fields=id,*shipping_methods`, { token })
const onOrder = stored.shipping_methods[0]?.metadata?.cetech_delivery
check(onOrder?.type === "delivery-next-day" && onOrder.order_by === "17:00" && Array.isArray(onOrder.closed) && onOrder.day_if_paid_now === undefined, `the order keeps its delivery's rules: ${JSON.stringify(onOrder)}`)
await call(`/admin/orders/${nextDayOrder.id}/cancel`, { method: "POST", token })
await call(`/admin/products/${big.id}`, { method: "DELETE", token })
// Issue 63: a pack and its single piece draw on one stock. Together they never sell more than there is,
// and a basket is looked at once more when its payment starts.
const packHandle = `smoke-pack-${Date.now()}`
const { product: hinge } = await call("/admin/products", { method: "POST", token, body: {
  title: "Smoke test hinge", handle: packHandle, status: "published",
  options: [{ title: "Pack", values: ["Single", "Box of 50"] }],
  variants: [{ title: "Single", sku: packHandle, options: { Pack: "Single" }, manage_inventory: true, prices: [{ currency_code: "ghs", amount: 2 }] }],
  shipping_profile_id: profile.id, sales_channels: [{ id: channel.id }], metadata: { smoke_test: true, company: "cb" },
} })
const single = hinge.variants[0]
const { variants: [hingeInv] } = await call(`/admin/products/${hinge.id}/variants?fields=id,inventory_items.inventory_item_id`, { token })
const hingeItem = hingeInv.inventory_items[0].inventory_item_id
await call(`/admin/inventory-items/${hingeItem}/location-levels`, { method: "POST", token, body: { location_id: location.id, stocked_quantity: 120 } })
const { product: withBox } = await call(`/admin/products/${hinge.id}/variants?fields=id,*variants`, { method: "POST", token, body: {
  title: "Box of 50", sku: `${packHandle}-box`, options: { Pack: "Box of 50" }, manage_inventory: true, prices: [{ currency_code: "ghs", amount: 90 }], inventory_items: [{ inventory_item_id: hingeItem, required_quantity: 50 }],
} })
const box = withBox.variants.find((v) => v.title === "Box of 50")
const refusal = async (path, body) => { try { await call(path, { method: "POST", store: true, body }); return "" } catch (e) { return String(e.message) } }
const short = /-> 400 .*Not enough stock for your basket: .*Smoke test hinge/
let { cart: fifth } = await call("/store/carts", { method: "POST", store: true, body: { region_id: region.id, sales_channel_id: channel.id, items: [{ variant_id: box.id, quantity: 2 }] } })
const tooMany = await refusal(`/store/carts/${fifth.id}/line-items`, { variant_id: single.id, quantity: 30 })
check(short.test(tooMany), `2 boxes of 50 and 30 single pieces of 120 are refused: ${tooMany.slice(0, 220) || "they were added"}`)
;({ cart: fifth } = await call(`/store/carts/${fifth.id}/line-items`, { method: "POST", store: true, body: { variant_id: single.id, quantity: 20 } }))
check(fifth.items.length === 2, "2 boxes and 20 single pieces, exactly the 120 there are, are taken")
const singleLine = fifth.items.find((i) => i.variant_id === single.id)
check(short.test(await refusal(`/store/carts/${fifth.id}/line-items/${singleLine.id}`, { quantity: 21 })), "raising the single pieces by one is refused")
check(short.test(await refusal("/store/carts", { region_id: region.id, sales_channel_id: channel.id, items: [{ variant_id: box.id, quantity: 2 }, { variant_id: single.id, quantity: 21 }] })), "and refused in a basket made in one step")
const choosePickup = async () => {
  const { shipping_options } = await call(`/store/shipping-options?cart_id=${fifth.id}`, { store: true })
  await call(`/store/carts/${fifth.id}/shipping-methods`, { method: "POST", store: true, body: { option_id: shipping_options.find((o) => /^Pick up at the Consolidated Businesses/.test(o.name)).id } })
}
const { payment_collection: fifthPc } = await call("/store/payment-collections", { method: "POST", store: true, body: { cart_id: fifth.id } })
const pay = `/store/payment-collections/${fifthPc.id}/payment-sessions`
check(/no delivery choice/.test(await refusal(pay, { provider_id: "pp_system_default" })), "a payment without a delivery choice is refused")
await choosePickup()
check(!(await refusal(pay, { provider_id: "pp_system_default" })), "a payment starts while there is enough")
await call(`/admin/inventory-items/${hingeItem}/location-levels/${location.id}`, { method: "POST", token, body: { stocked_quantity: 119 } })
check(short.test(await refusal(pay, { provider_id: "pp_system_default" })), "one piece sold meanwhile: the payment is refused before it starts")
await call(`/store/carts/${fifth.id}/line-items/${singleLine.id}`, { method: "POST", store: true, body: { quantity: 19 } })
check(!(await refusal(pay, { provider_id: "pp_system_default" })), "with one piece less in the basket the payment starts")
await call(`/admin/products/${hinge.id}`, { method: "DELETE", token })
// CM-060, last on purpose: each order's events wait in line, three seconds each where no Bridge listens, and the
// check of the marked order (MX-002) above waits ten seconds at most.
try {
  // Chosen in time, paid after the hour: the order is made at the price the shopper saw. Changing the basket after the hour keeps the delivery.
  for (const change of [false, true]) {
    await sameDayHours(open)
    let { cart: inTime } = await call("/store/carts", { method: "POST", store: true, body: { region_id: region.id, sales_channel_id: channel.id, email: "smoke@example.test", items: [{ variant_id: variant.id, quantity: 1 }], shipping_address: { first_name: "Smoke", last_name: "Test", address_1: "1 Test Road", city: "Accra", country_code: "gh", phone: "0200000000" } } })
    ;({ cart: inTime } = await call(`/store/carts/${inTime.id}/shipping-methods`, { method: "POST", store: true, body: { option_id: sameDay.id } }))
    check(Number(inTime.total) === 180, `same-day chosen before its hour: total GHS ${inTime.total}`)
    if (!change) {
      // The payment starts before the hour too.
      const { payment_collection: early } = await call("/store/payment-collections", { method: "POST", store: true, body: { cart_id: inTime.id } })
      await call(`/store/payment-collections/${early.id}/payment-sessions`, { method: "POST", store: true, body: { provider_id: "pp_system_default" } })
    }
    await sameDayHours(over)
    if (change) {
      ;({ cart: inTime } = await call(`/store/carts/${inTime.id}/line-items`, { method: "POST", store: true, body: { variant_id: variant.id, quantity: 1, metadata: { note: "a second line" } } }))
      check(inTime.items.length === 2 && inTime.shipping_methods.length === 1 && Number(inTime.total) === 280, `a line added after the hour keeps same-day: ${inTime.items.length} lines, total GHS ${inTime.total}`)
      ;({ cart: inTime } = await call(`/store/carts/${inTime.id}/line-items/${inTime.items[0].id}`, { method: "POST", store: true, body: { quantity: 2 } }))
      check(inTime.shipping_methods.length === 1 && Number(inTime.total) === 380, `and so does a changed quantity: total GHS ${inTime.total}`)
      const { payment_collection: late } = await call("/store/payment-collections", { method: "POST", store: true, body: { cart_id: inTime.id } })
      await call(`/store/payment-collections/${late.id}/payment-sessions`, { method: "POST", store: true, body: { provider_id: "pp_system_default" } })
    }
    const placed = await call(`/store/carts/${inTime.id}/complete`, { method: "POST", store: true })
    check(placed.type === "order" && Number(placed.order.total) === (change ? 380 : 180) && Number(placed.order.shipping_total) === 80, `paid after the hour, it becomes an order of GHS ${placed.order?.total}, delivery GHS ${placed.order?.shipping_total}`)
    await call(`/admin/orders/${placed.order.id}/cancel`, { method: "POST", token })
  }
} finally {
  await sameDayHours(sameDay.metadata?.cetech_delivery ?? "")
}
await call(`/admin/products/${product.id}`, { method: "DELETE", token })
console.log("smoke checkout passed")
