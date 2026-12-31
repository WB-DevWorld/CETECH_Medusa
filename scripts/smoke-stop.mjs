// What happens to orders in the making when Medusa stops (CM-055, issue 93). It starts its own server on port
// 9004, because it stops it. On a NON-production database with the manual payment provider: it makes a
// test product and orders. Usage, beside a running server with the same database:
//   MEDUSA_URL=http://localhost:9000 MEDUSA_PUBLISHABLE_KEY=pk_... \
//   MEDUSA_ADMIN_EMAIL=... MEDUSA_ADMIN_PASSWORD=... node scripts/smoke-stop.mjs
// It plays Paystack, so both servers need NODE_OPTIONS="--require ./scripts/fake-paystack.cjs", and it needs
// psql and redis (DATABASE_URL, REDIS_URL): it holds the database at the moment in which the program is killed.
import { execFileSync, spawn } from "node:child_process"
import { createHmac } from "node:crypto"
import { createServer, request } from "node:http"
import { connect } from "node:net"

const base = process.env.MEDUSA_URL ?? "http://localhost:9000"
const port = "9004"
const own = `http://localhost:${port}`
const { MEDUSA_PUBLISHABLE_KEY: pk, DATABASE_URL, REDIS_URL, PAYSTACK_SECRET_KEY } = process.env
if (process.env.MEDUSA_ENV === "production") throw new Error("Refusing to run on production (MEDUSA_ENV=production): it stops a server and makes test orders")
if (!pk || !DATABASE_URL || !REDIS_URL || !PAYSTACK_SECRET_KEY) throw new Error("MEDUSA_PUBLISHABLE_KEY, DATABASE_URL, REDIS_URL and PAYSTACK_SECRET_KEY are needed")
if (!/^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(base)) throw new Error("Refusing to run: MEDUSA_URL must be this computer")
/** compose waits this long before it kills the program: stop_grace_period in ops/. */
const GRACE = 45_000

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const check = (cond, msg) => { if (!cond) throw new Error("FAILED: " + msg); console.log("ok  " + msg) }
const sql = (query) => execFileSync("psql", [DATABASE_URL, "-v", "ON_ERROR_STOP=1", "-qAtc", query], { encoding: "utf8", env: { ...process.env, PGOPTIONS: "-c client_min_messages=warning" } }).trim()

// ---- The pretend Paystack: one payment ----
let tx
const paystack = createServer(async (req, res) => {
  let body = ""
  for await (const part of req) body += part
  if (req.url === "/transaction/initialize") {
    const { amount, currency, metadata } = JSON.parse(body)
    tx = { id: 9301, reference: `stop${Date.now()}`, status: "success", domain: "test", amount, currency, metadata: JSON.parse(metadata) }
    body = { ...tx, access_code: "code", authorization_url: "https://checkout.paystack.com/stop" }
  } else body = req.url.startsWith("/transaction/verify/") ? tx : []
  res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ status: true, message: "ok", data: body, meta: { pageCount: 1 } }))
}).listen(9922, "127.0.0.1")

let token
async function call(path, body, server = base) {
  const headers = { "content-type": "application/json", ...(path.startsWith("/store") ? { "x-publishable-api-key": pk } : token ? { authorization: `Bearer ${token}` } : {}) }
  const res = await fetch(server + path, { method: body ? "POST" : "GET", headers, body: body && JSON.stringify(body) })
  const text = await res.text()
  if (!res.ok) throw new Error(`${path} -> ${res.status} ${text.slice(0, 300)}`)
  return JSON.parse(text)
}

;({ token } = await call("/auth/user/emailpass", { email: process.env.MEDUSA_ADMIN_EMAIL, password: process.env.MEDUSA_ADMIN_PASSWORD }))
const { stock_locations: [location] } = await call("/admin/stock-locations?name=Consolidated%20Businesses%20store")
const { sales_channels: [channel] } = await call("/admin/sales-channels?name=Matlao%20shop")
const { shipping_profiles: [profile] } = await call("/admin/shipping-profiles?type=default")
const { regions: [region] } = await call("/store/regions")
const run = Date.now()
const { product } = await call("/admin/products", {
  title: "Smoke test, server stop (not for sale)", handle: `smoke-stop-${run}`, status: "published",
  options: [{ title: "Size", values: ["One"] }],
  variants: [{ title: "One", sku: `smoke-stop-${run}`, options: { Size: "One" }, manage_inventory: true, prices: [{ currency_code: "ghs", amount: 100 }] }],
  shipping_profile_id: profile.id, sales_channels: [{ id: channel.id }], metadata: { smoke_test: true, company: "cb" },
})
const { variants: [stocked] } = await call(`/admin/products/${product.id}/variants?fields=id,inventory_items.inventory_item_id`)
const item = stocked.inventory_items[0].inventory_item_id
await call(`/admin/inventory-items/${item}/location-levels`, { location_id: location.id, stocked_quantity: 1000 })

/** Asks for the order of a basket. `received` is settled when the server says that it has the request (Node's
 *  "100 Continue"), `answer` when the customer has the answer. A request that a stopping server has not read
 *  yet is dropped and makes no order; that is another case than an order in the making. */
function complete(cart) {
  let got
  const received = new Promise((resolve) => { got = resolve })
  const answer = new Promise((resolve, reject) => {
    const req = request(`${own}/store/carts/${cart.id}/complete`, { method: "POST", agent: false, headers: { "content-type": "application/json", "x-publishable-api-key": pk, expect: "100-continue" } }, async (res) => {
      try {
        let text = ""
        for await (const part of res) text += part
        if (res.statusCode !== 200) throw new Error(`${res.statusCode} ${text.slice(0, 300)}`)
        resolve(JSON.parse(text))
      } catch (e) { reject(e) }
    })
    req.on("continue", () => { got(); req.end("{}") })
    req.on("error", (e) => { got(); reject(e) })
    req.flushHeaders()
  })
  return { received, answer }
}

let buyers = 0
/** A basket of one piece whose payment has started, each with its own customer. */
async function basket(provider = "pp_system_default", code) {
  const email = `stop-${run}-${++buyers}@example.test`
  const { cart } = await call("/store/carts", { region_id: region.id, sales_channel_id: channel.id })
  await call(`/store/carts/${cart.id}/line-items`, { variant_id: product.variants[0].id, quantity: 1 })
  await call(`/store/carts/${cart.id}`, { email, shipping_address: { first_name: "Smoke", last_name: "Test", address_1: "1 Test Road", city: "Accra", country_code: "gh", phone: "0200000000" } })
  const { shipping_options } = await call(`/store/shipping-options?cart_id=${cart.id}`)
  await call(`/store/carts/${cart.id}/shipping-methods`, { option_id: shipping_options.find((o) => /^Pick up at the Consolidated Businesses/.test(o.name)).id })
  if (code) {
    await call(`/store/carts/${cart.id}/promotions`, { promo_codes: [code] })
    return { id: cart.id, email }
  }
  const { payment_collection } = await call("/store/payment-collections", { cart_id: cart.id })
  await call(`/store/payment-collections/${payment_collection.id}/payment-sessions`, { provider_id: provider, data: { email } })
  return { id: cart.id, email, collection: payment_collection.id }
}
const baskets = async (n) => { const made = []; for (let i = 0; i < n; i++) made.push(await basket()); return made }
const ordersOf = async ({ email }) => (await call(`/admin/orders?q=${encodeURIComponent(email)}&fields=id,display_id,status,payment_status,total&limit=20`)).orders
const reserved = async () => (await call(`/admin/reservations?inventory_item_id=${item}&limit=1000&fields=id,quantity`)).reservations.reduce((sum, r) => sum + r.quantity, 0)

/** The server as the containers start it: the same command, so a signal takes the same way. */
async function start() {
  const server = spawn("node_modules/.bin/medusa", ["start"], { env: { ...process.env, PORT: port }, stdio: ["ignore", "pipe", "pipe"] })
  let log = ""
  for (const out of [server.stdout, server.stderr]) out.on("data", (part) => { log = (log + part).slice(-20_000) })
  const ended = new Promise((resolve) => server.on("exit", (code, signal) => resolve({ code, signal, at: Date.now() })))
  for (let i = 0; i < 120; i++) {
    if (await fetch(`${own}/health`).then((r) => r.ok, () => false)) return { server, ended, log: () => log }
    await wait(500)
  }
  server.kill("SIGKILL")
  throw new Error(`FAILED: the server on ${port} did not start\n${log}`)
}

// A normal stop, as a release does it, while ten orders are being made.
{
  const paying = await baskets(10)
  const { server, ended, log } = await start()
  try {
    await call(`/store/carts/${paying[0].id}`, undefined, own)
    let answered = 0
    const asking = paying.map(complete)
    const answers = asking.map(({ answer }) => answer.then((r) => { answered++; return r }, (e) => ({ type: "none", error: e })))
    await Promise.all(asking.map(({ received }) => received))
    const [open, asked] = [paying.length - answered, Date.now()]
    server.kill("SIGTERM")
    const results = await Promise.all(answers)
    const end = await Promise.race([ended, wait(GRACE).then(() => null)])
    check(open > 0, `${open} of ${paying.length} orders were still being made when the server was told to stop`)
    const lost = results.find((r) => r.type !== "order")
    check(!lost, `every customer got an answer with their order${lost ? `: ${lost.error?.cause?.code ?? lost.error?.message ?? JSON.stringify(lost).slice(0, 300)}` : ""}`)
    check(end?.code === 0, `the server stopped by itself after ${end ? ((end.at - asked) / 1000).toFixed(1) : "more than 45"} seconds${end?.code === 0 ? "" : `\n${log()}`}`)
    for (const cart of paying) {
      const orders = await ordersOf(cart)
      if (orders.length !== 1 || orders[0].payment_status === "not_paid") throw new Error(`FAILED: ${cart.email} has ${JSON.stringify(orders)}`)
    }
    check(await reserved() === paying.length, "each has one order with its payment, and one piece reserved")
  } finally { server.kill("SIGKILL") }
}

// Killed, as when a server crashes, at three moments: before an order has any link, between its two links,
// and before its payment. The database holds each basket at its moment until the program is gone.
const unhold = () => sql("drop trigger if exists smoke_stop on order_cart; drop trigger if exists smoke_stop on order_payment_collection; drop trigger if exists smoke_stop on payment; drop function if exists smoke_stop()")
{
  const [copy, half, unpaid] = [await basket(), await basket(), await basket("pp_matlao-paystack_paystack")]
  const { server, ended } = await start()
  try {
    unhold()
    sql(`create function smoke_stop() returns trigger language plpgsql as $$ begin perform pg_sleep(60); return new; end $$;
      create trigger smoke_stop before insert on order_cart for each row when (new.cart_id in ('${copy.id}', '${half.id}')) execute function smoke_stop();
      create trigger smoke_stop before insert on order_payment_collection for each row when (new.payment_collection_id = '${copy.collection}') execute function smoke_stop();
      create trigger smoke_stop before insert on payment for each row when (new.payment_collection_id = '${unpaid.collection}') execute function smoke_stop()`)
    const answers = [copy, half, unpaid].map((cart) => call(`/store/carts/${cart.id}/complete`, {}, own).catch(() => null))
    // Four rows wait: two links of the first, one of the second, the payment of the third.
    for (let i = 0; sql("select count(*) from pg_stat_activity where wait_event = 'PgSleep'") !== "4"; i++) {
      if (i === 100) throw new Error("FAILED: the three orders did not reach their moments")
      await wait(200)
    }
    server.kill("SIGKILL")
    await Promise.all([ended, ...answers])
    sql("select pg_terminate_backend(pid) from pg_stat_activity where wait_event = 'PgSleep'")
  } finally { server.kill("SIGKILL"); unhold() }
  const lonely = [copy, half, unpaid]
  for (const cart of lonely) [cart.first] = await ordersOf(cart)
  check(lonely.every((cart) => cart.first?.payment_status === "not_paid"), "killed while three orders were being made: each is there, unpaid")

  // The lock of a killed program runs out after two minutes; here it is taken away.
  const locked = await call(`/store/carts/${copy.id}/complete`, {}).then(() => "", (e) => e.message)
  check(/ -> 409 /.test(locked), `until its lock runs out nobody can complete the basket:${locked.split("->")[1]}`)
  await new Promise((resolve, reject) => {
    const { hostname, port: redisPort, password } = new URL(REDIS_URL)
    const redis = connect(Number(redisPort || 6379), hostname, () => redis.write(`${password ? `AUTH ${password}\r\n` : ""}DEL ${lonely.map((cart) => `medusa_lock:${cart.id}`).join(" ")}\r\nQUIT\r\n`))
    redis.on("error", reject).on("close", resolve).resume()
  })
  for (const cart of [copy, unpaid]) cart.answer = (await call(`/store/carts/${cart.id}/complete`, {})).order?.id
  check(copy.answer && copy.answer !== copy.first.id, "tried again: the first basket becomes a second order")
  const refused = await call(`/store/carts/${half.id}/complete`, {}).then(() => "", (e) => e.message)
  check(/Cannot create multiple links/.test(refused) && (await ordersOf(half)).length === 1, "the second is refused each time, because its first order has its payment")
  check(unpaid.answer === unpaid.first.id && (await ordersOf(unpaid))[0].payment_status === "not_paid", "and the third answers with its first order, still unpaid")

  // Two real orders without a payment: one that staff make in Admin from a draft, one that costs nothing.
  const { draft_order: draft } = await call("/admin/draft-orders", { email: `stop-${run}-staff@example.test`, region_id: region.id, sales_channel_id: channel.id, items: [{ variant_id: product.variants[0].id, quantity: 1 }], shipping_address: { country_code: "gh" } })
  await call(`/admin/draft-orders/${draft.id}/convert-to-order`, {})
  const { promotion } = await call("/admin/promotions", { code: `STOP${run}`, type: "standard", status: "active", is_automatic: false, application_method: { type: "percentage", target_type: "items", allocation: "across", value: 100, currency_code: "ghs" } })
  const gift = await basket("pp_system_default", promotion.code)
  const given = await call(`/store/carts/${gift.id}/complete`, {})
  check(given.type === "order" && Number(given.order.total) === 0, "an order that costs nothing is made")

  // The check of every ten minutes, run once. The orders are made older than its ten minutes.
  for (const table of ['"order"', "cart"]) sql(`update ${table} set created_at = created_at - interval '15 minutes' where email like 'stop-${run}-%'`)
  const found = () => execFileSync("node_modules/.bin/medusa", ["exec", "./src/scripts/lone-orders.ts"], { encoding: "utf8" }).split("\n").filter((line) => line.startsWith("- Order"))
  const lines = found()
  const second = (await ordersOf(copy)).find((order) => order.id === copy.answer).display_id
  const about = (cart, ...words) => lines.some((line) => line.includes(`#${cart.first.display_id} `) && words.every((word) => line.includes(word)))
  check(lines.length === 3, `the check finds these three and none of the other orders here:\n${lines.join("\n")}`)
  check(about(copy, "leftover", `#${second}.`) && about(half, "customer can't finish") && about(unpaid, "payment was not written down"), "and says of each what it is")

  // Paystack's own message, which it repeats until somebody answers.
  const body = JSON.stringify({ event: "charge.success", data: tx })
  const told = await fetch(`${base}/hooks/payment/matlao-paystack_paystack`, { method: "POST", headers: { "content-type": "application/json", "x-paystack-signature": createHmac("sha512", PAYSTACK_SECRET_KEY).update(body).digest("hex") }, body })
  let paid
  for (let i = 0; i < 60 && paid?.payment_status !== "captured"; i++) { await wait(500); [paid] = await ordersOf(unpaid) }
  check(told.ok && paid.payment_status === "captured", "Paystack's own message then writes the payment down")
  await call(`/admin/orders/${copy.first.id}/cancel`, {})
  check(found().length === 1, "with that, and the leftover cancelled, only the one without its basket is left")
}
paystack.close()
console.log("All stop checks passed")
