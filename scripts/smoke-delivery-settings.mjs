// End-to-end check of the delivery days and hours ERPNext sends (CM-064) against a running,
// NON-production server: the Bridge's POST to /admin/bridge/delivery-settings, what the shop's delivery
// choices then say, an order that keeps them, and the refusals. Afterwards the server holds nothing of it.
// Usage:
//   MEDUSA_URL=http://localhost:9000 MEDUSA_PUBLISHABLE_KEY=pk_... BRIDGE_SECRET_KEY=sk_... \
//   MEDUSA_ADMIN_EMAIL=... MEDUSA_ADMIN_PASSWORD=... node scripts/smoke-delivery-settings.mjs
const base = process.env.MEDUSA_URL ?? "http://localhost:9000"
const pk = process.env.MEDUSA_PUBLISHABLE_KEY
const sk = process.env.BRIDGE_SECRET_KEY
if (!pk || !sk) throw new Error("MEDUSA_PUBLISHABLE_KEY and BRIDGE_SECRET_KEY are needed")
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base) && !/staging/.test(base)) throw new Error("Run this against a local or staging server only")

const asBridge = `Basic ${Buffer.from(`${sk}:`).toString("base64")}`
async function raw(path, { method = "GET", body, authorization } = {}) {
  const headers = { "content-type": "application/json", "x-publishable-api-key": pk, ...(authorization ? { authorization } : {}) }
  const res = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined })
  const text = await res.text()
  return { status: res.status, data: text ? JSON.parse(text) : {} }
}
async function call(path, options) {
  const { status, data } = await raw(path, options)
  if (status >= 300) throw new Error(`${options?.method ?? "GET"} ${path} -> ${status} ${JSON.stringify(data).slice(0, 300)}`)
  return data
}
const check = (cond, msg) => { if (!cond) throw new Error("FAILED: " + msg); console.log("ok  " + msg) }

const { token } = await call("/auth/user/emailpass", { method: "POST", body: { email: process.env.MEDUSA_ADMIN_EMAIL, password: process.env.MEDUSA_ADMIN_PASSWORD } })
const authorization = `Bearer ${token}`
const { sales_channels: [channel] } = await call("/admin/sales-channels?name=Matlao%20shop", { authorization })
const { shipping_profiles: [profile] } = await call("/admin/shipping-profiles?type=default", { authorization })
const { regions: [region] } = await call("/store/regions")

const PATH = "/admin/bridge/delivery-settings"
const send = (body) => raw(PATH, { method: "POST", body, authorization: asBridge })
const day = (ahead) => new Date(Date.now() + ahead * 864e5).toISOString().slice(0, 10)
const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]
const moment = (seconds) => new Date(Date.now() + seconds * 1000).toISOString().replace(/\.\d+Z$/, "Z")
// The whole day counts as in time, so that this check gives the same result at every hour.
const set = (over = {}) => ({
  timezone: "Africa/Accra", closed_weekdays: [], closed: [], open: [],
  same_day: { order_by: "23:59", free_before: "23:59", counted_from: "payment", included: true },
  next_day: { order_by: "23:59", counted_from: "payment", included: true }, ...over,
})
const settings = (as_of, channels) => ({ version: 1, company: "cb", as_of, channels })

const handle = `smoke-delivery-settings-${Date.now()}`
const { product } = await call("/admin/products", { method: "POST", authorization, body: {
  title: "Smoke test gloves (not for sale)", handle, status: "published",
  options: [{ title: "Size", values: ["One"] }],
  variants: [{ title: "One", sku: handle, options: { Size: "One" }, manage_inventory: false, prices: [{ currency_code: "ghs", amount: 100 }] }],
  shipping_profile_id: profile.id, sales_channels: [{ id: channel.id }], metadata: { smoke_test: true, company: "cb" },
} })
const own = { company: "cb", date: day(4), name: "Smoke test: closed by the shop" }
const holiday = (method) => call(`/admin/delivery-holidays${method === "DELETE" ? `?company=cb&date=${own.date}` : ""}`, { method, authorization, body: method === "POST" ? { ...own, deliveries: false } : undefined })

try {
  let { cart } = await call("/store/carts", { method: "POST", body: { region_id: region.id, sales_channel_id: channel.id, email: "smoke@example.test", items: [{ variant_id: product.variants[0].id, quantity: 1 }], shipping_address: { first_name: "Smoke", last_name: "Test", address_1: "1 Test Road", city: "Accra", country_code: "gh", phone: "0200000000" } } })
  const choices = async () => {
    const { shipping_options } = await call(`/store/shipping-options?cart_id=${cart.id}`)
    // CETECH may sell in this shop too, with the usual hours.
    const says = (name) => shipping_options.find((o) => o.name.startsWith(name) && o.name.endsWith("from Consolidated Businesses"))
    return { next: says("Next-day delivery")?.metadata.cetech_delivery, same: says("Same-day delivery")?.metadata.cetech_delivery, nextId: says("Next-day delivery")?.id }
  }
  const before = await choices()
  check(before.next.order_by === "17:00" && before.next.included === true && JSON.stringify(before.next.open) === "[]", "before ERPNext sends anything: the usual hours")

  // Only the company's own set.
  const first = moment(-120)
  let r = await send(settings(first, { "*": set() }))
  check(r.status === 200 && r.data.kept === true && r.data.as_of === first, `kept: ${JSON.stringify(r.data)}`)
  let now = await choices()
  check(now.next.order_by === "23:59" && now.next.day_if_paid_now === day(1) && now.same.day_if_paid_now === day(0), `the company's set counts in the shop: next-day ${now.next.day_if_paid_now}, same-day ${now.same.day_if_paid_now}`)

  // The shop's own set wins over it: tomorrow and the day after are closed, today is open although its weekday is not.
  await holiday("POST")
  const closed = [{ date: day(1), name: "Closed by ERPNext" }, { date: day(2), name: "Stock count" }]
  const open = [{ date: day(0), name: "We deliver" }, { date: own.date, name: "Kept open" }]
  const second = moment(-60)
  const mine = set({ closed_weekdays: [WEEKDAYS[new Date(`${day(0)}T00:00:00Z`).getUTCDay()]], closed, open })
  r = await send(settings(second, { "*": set(), [channel.id]: mine }))
  check(r.status === 200 && r.data.kept === true, "a newer one with a set for this shop is kept")
  now = await choices()
  check(now.next.day_if_paid_now === day(3), `next-day passes the two closed days: ${now.next.day_if_paid_now}`)
  check(now.same?.day_if_paid_now === day(0), "same-day is offered on a day ERPNext keeps open")
  check(JSON.stringify(now.next.closed) === JSON.stringify(closed) && JSON.stringify(now.next.open) === JSON.stringify(open), "the shop's own list does not close a day ERPNext keeps open")

  r = await send(settings(first, { "*": set() }))
  check(r.status === 200 && r.data.kept === false && r.data.as_of === second, `an older one is passed over: ${JSON.stringify(r.data)}`)
  for (const [type, body] of [
    ["invalid_form", settings(moment(0), { "*": { ...set(), closed: ["2027-01-01"] } })],
    ["unknown_version", { ...settings(moment(0), { "*": set() }), version: 2 }],
    ["unknown_company", { ...settings(moment(0), { "*": set() }), company: "acme" }],
    ["as_of_in_future", settings(moment(3600), { "*": set() })],
  ]) {
    r = await send(body)
    check(r.status === 400 && r.data.type === type, `400 ${r.data.type}: ${r.data.message}`)
  }
  check((await choices()).next.day_if_paid_now === day(3), "after refusals the last good one stays in force")
  const { delivery_settings } = await call(PATH, { authorization: asBridge })
  check(delivery_settings.find((s) => s.company === "cb")?.settings?.as_of === second, "the Bridge can read back what is held")
  r = await raw(`${PATH}?company=cb`, { method: "DELETE", authorization: asBridge })
  check(r.status === 403, `the Bridge's key may not remove it: ${r.status}`)

  // Buying goes on, and the order keeps what the customer read.
  ;({ cart } = await call(`/store/carts/${cart.id}/shipping-methods`, { method: "POST", body: { option_id: now.nextId } }))
  const { payment_collection } = await call("/store/payment-collections", { method: "POST", body: { cart_id: cart.id } })
  await call(`/store/payment-collections/${payment_collection.id}/payment-sessions`, { method: "POST", body: { provider_id: "pp_system_default" } })
  const { order } = await call(`/store/carts/${cart.id}/complete`, { method: "POST" })
  const { order: stored } = await call(`/admin/orders/${order.id}?fields=id,*shipping_methods`, { authorization })
  const onOrder = stored.shipping_methods[0].metadata.cetech_delivery
  check(onOrder.order_by === "23:59" && JSON.stringify(onOrder.closed) === JSON.stringify(closed) && JSON.stringify(onOrder.open) === JSON.stringify(open) && onOrder.day_if_paid_now === undefined, "the order is made on a closed day too, and keeps the hours and days")
  await call(`/admin/orders/${order.id}/cancel`, { method: "POST", authorization })

  await call(`${PATH}?company=cb`, { method: "DELETE", authorization })
  now = await choices()
  check(now.next.order_by === "17:00" && now.next.closed.some((d) => d.date === own.date) === (new Date(`${own.date}T00:00:00Z`).getUTCDay() !== 0), "removed by an administrator: the usual hours and the shop's own list count again")
} finally {
  await raw(`${PATH}?company=cb`, { method: "DELETE", authorization })
  await holiday("DELETE")
  await call(`/admin/products/${product.id}`, { method: "DELETE", authorization })
}
console.log("All delivery settings checks passed.")
