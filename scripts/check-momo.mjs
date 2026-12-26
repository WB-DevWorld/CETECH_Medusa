// Checks manual MoMo (CM-033) on staging, from the shopper's side, as Matlao sees it: part B, steps 1 to 6,
// of docs/handover/STAGING-TEST-DELIVERY-AND-MOMO.md. It places one real order on the shop it is pointed at,
// so it refuses any address without "staging", "localhost" or "127.0.0.1" in it. No money moves: MoMo is
// paid by the shopper's own phone, and this sends nothing. Usage:
//   MEDUSA_URL=https://... MEDUSA_PUBLISHABLE_KEY=<Matlao API key> [PROOF=yes] [WAIT_EXPIRY=yes] node scripts/check-momo.mjs
// Without PROOF the order is left to run out: Medusa cancels it about 16 minutes later and frees its stock.
// WAIT_EXPIRY=yes waits for that and checks it (step 11). PROOF=yes sends a test screenshot with a new
// transaction ID (step 6), so staff can then Confirm or Reject it under MoMo payments in the admin.
import { pathToFileURL } from "node:url"
import { plain } from "./check-live.mjs"

export const PROVIDER = "pp_momo_momo"
export const TEST_NUMBER = "0200000000"
const HOLD = 15 * 60
/** A 1x1 PNG, the smallest picture the proof check accepts. */
export const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="

/** Where the order may be placed: never on production. */
export function allowedBase(base) {
  try {
    const host = new URL(base).hostname
    return /staging/.test(host) || host === "localhost" || host === "127.0.0.1"
  } catch { return false }
}

/** What is wrong with a fresh order's waiting screen; an empty list means it is right. */
export function freshProblems(momo, total) {
  const problems = []
  if (momo?.status !== "awaiting_payment") problems.push(`status is ${momo?.status}, not awaiting_payment`)
  if (!(momo?.seconds_left > HOLD - 120 && momo?.seconds_left <= HOLD)) problems.push(`${momo?.seconds_left} seconds left, not about ${HOLD}`)
  if (momo?.can_extend !== false) problems.push("an extension is offered at once; it should wait for 5 minutes or fewer")
  if (momo?.extended !== false) problems.push("shown as extended already")
  if (Number(momo?.amount) !== Number(total)) problems.push(`amount ${momo?.amount}, not the order's ${total}`)
  if (!momo?.account?.name || !momo?.account?.number) problems.push("no account to pay is shown")
  if (!momo?.message) problems.push("no message for the waiting screen")
  return problems
}

/** The promise after proof: "within 1 hour" in checking time, else "by 9:30 am" and a day. */
export const promiseOk = (message) => /within 1 hour/.test(message ?? "") || /by 9:30 am/.test(message ?? "")

export async function checkMomo({ base, pk, proof = false, waitExpiry = false, fetchFn = fetch, log = console.log, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const call = async (path, body, { method = body ? "POST" : "GET", expect } = {}) => {
    const res = await fetchFn(base + path, {
      method, headers: { "content-type": "application/json", "x-publishable-api-key": pk },
      body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20_000),
    })
    const text = await res.text()
    if (expect) {
      if (res.status !== expect) throw new Error(`${method} ${path.split("?")[0]} answered ${res.status}, not ${expect}: ${text.slice(0, 200)}`)
      return JSON.parse(text || "{}")
    }
    if (!res.ok) throw new Error(`${method} ${path.split("?")[0]} answered ${res.status}: ${text.slice(0, 300)}`)
    return JSON.parse(text)
  }
  const ok = (line) => log(`ok  ${line}`)

  const { regions } = await call("/store/regions")
  const ghana = regions.find((r) => r.currency_code === "ghs")
  if (!ghana) throw new Error("no Ghana region in cedis: run the seed")
  const { payment_providers: providers } = await call(`/store/payment-providers?region_id=${ghana.id}`)
  if (!providers.some((p) => p.id === PROVIDER)) throw new Error(`${PROVIDER} is not offered: set MOMO_ACCOUNT_NAME and MOMO_ACCOUNT_NUMBER, Deploy, then run the seed`)
  ok("1. MoMo is offered in the Ghana region")

  const { products } = await call(`/store/products?limit=100&region_id=${ghana.id}&fields=id,*variants,+variants.inventory_quantity,*variants.calculated_price`)
  const price = (v) => Number(v.calculated_price?.calculated_amount)
  const inStock = (v) => !v.manage_inventory || v.allow_backorder || Number(v.inventory_quantity) >= 1
  const variant = products.flatMap((p) => p.variants ?? []).find((v) => price(v) > 0 && price(v) < 10_000 && inStock(v))
  if (!variant) throw new Error("nothing under GHS 10,000 is in stock, so no order can be placed")
  const email = `momo-check-${Date.now()}@example.com`
  // A phone of its own each time: one person may have only one unpaid MoMo order (CM-045).
  const phone = `0200${String(Date.now()).slice(-6)}`
  let { cart } = await call("/store/carts", { region_id: ghana.id, email, shipping_address: { first_name: "MoMo", last_name: "Check", address_1: "Staging test", city: "Accra", country_code: "gh", phone } })
  ;({ cart } = await call(`/store/carts/${cart.id}/line-items`, { variant_id: variant.id, quantity: 1 }))
  const { shipping_options: options } = await call(`/store/shipping-options?cart_id=${cart.id}`)
  const pickup = options.find((o) => o.type?.code === "cb-pickup")
  if (!pickup) throw new Error("no pickup option: run the seed")
  ;({ cart } = await call(`/store/carts/${cart.id}/shipping-methods`, { option_id: pickup.id }))
  const { payment_collection: collection } = await call("/store/payment-collections", { cart_id: cart.id })
  await call(`/store/payment-collections/${collection.id}/payment-sessions`, { provider_id: PROVIDER })
  const done = await call(`/store/carts/${cart.id}/complete`, {})
  if (done.type !== "order") throw new Error(`the cart did not become an order: ${JSON.stringify(done.error ?? done).slice(0, 200)}`)
  const order = done.order
  ok(`2. order ${order.display_id ?? order.id} placed for GHS ${order.total}, with pickup (check in the admin: authorized, not captured)`)

  const at = `/store/momo/${order.id}`
  const { momo } = await call(`${at}?email=${encodeURIComponent(email)}`)
  const problems = freshProblems(momo, order.total)
  if (problems.length) throw new Error(`3. waiting screen: ${problems.join("; ")}`)
  if (momo.account.number !== TEST_NUMBER) log(`warning  the account shown is not the test one (${TEST_NUMBER}); staging should never show the real account`)
  await call(`${at}?email=someone-else%40example.com`, null, { expect: 404 })
  ok(`3. waiting screen right: ${momo.seconds_left}s left, no extension yet, account "${momo.account.name}"; another email sees nothing`)

  const early = await call(`${at}/extend`, { email }, { expect: 409 })
  if (!/5 minutes/.test(early.message ?? "")) throw new Error(`4. early extension refused without the reason: ${early.message}`)
  ok("4. an extension before the last 5 minutes is refused, with the reason (the late one is checked by hand)")

  const txid = `STG${Date.now().toString().slice(-9)}`
  for (const [label, body] of [
    ["no screenshot", { email, transaction_id: txid }],
    ["a text file as the screenshot", { email, transaction_id: txid, screenshot: `data:text/plain;base64,${Buffer.from("not a picture").toString("base64")}` }],
    ["a transaction ID that is too short", { email, transaction_id: "12", screenshot: PNG }],
  ]) {
    const refused = await call(`${at}/proof`, body, { expect: 400 })
    if (!refused.message) throw new Error(`5. proof with ${label} refused without a message`)
  }
  ok("5. proof without a screenshot, with a text file, or with a short ID is refused, each with a message")

  if (proof) {
    const { momo: sent } = await call(`${at}/proof`, { email, transaction_id: txid, screenshot: PNG })
    if (sent.status !== "submitted") throw new Error(`6. proof sent but status is ${sent.status}`)
    if (!promiseOk(sent.message)) throw new Error(`6. the message makes no checking promise: ${sent.message}`)
    ok(`6. proof accepted with ${txid}: "${sent.message}"`)
    log(`next  staff: admin, MoMo payments, "To check": order ${order.display_id ?? order.id}. Confirm or Reject it, then read ${at}?email=<the email> to see the result.`)
    log(`      the email of this order: ${email}`)
    return { order, email, transaction_id: txid }
  }

  if (!waitExpiry) {
    log(`next  nothing was sent, so Medusa cancels order ${order.display_id ?? order.id} about 16 minutes from now and frees its stock (step 11). WAIT_EXPIRY=yes checks it.`)
    return { order, email }
  }
  for (let i = 0; i < 24; i++) {
    await sleep(60_000)
    const { momo: now } = await call(`${at}?email=${encodeURIComponent(email)}`)
    if (now.status === "expired") { ok(`11. after ${i + 1} minutes of waiting the hold ran out: expired`); return { order, email, expired: true } }
  }
  throw new Error("11. the hold did not run out within 24 minutes: is Medusa's job worker running?")
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const base = (process.env.MEDUSA_URL ?? "").replace(/\/$/, "")
  const pk = process.env.MEDUSA_PUBLISHABLE_KEY
  try {
    if (!base || !pk) throw new Error("MEDUSA_URL and MEDUSA_PUBLISHABLE_KEY are needed")
    if (!allowedBase(base)) throw new Error("this places an order, so it runs only on staging or this computer")
    await checkMomo({ base, pk, proof: process.env.PROOF === "yes", waitExpiry: process.env.WAIT_EXPIRY === "yes" })
    console.log("MoMo check passed")
  } catch (e) {
    console.error(`FAILED: ${plain(e)}`)
    process.exit(1)
  }
}
