import { test } from "node:test"
import assert from "node:assert/strict"
import { BUILT_IN_SHOPS, assertLaunchSettings, launchCheck, paystackShops } from "../src/lib/launch-checks.ts"
import { judgeReadiness, type Facts } from "../src/lib/launch-readiness.ts"
import { AlertLimiter, alertBody, errorText, notice, routeShape, sendAlert } from "../src/lib/alerts.ts"
// @ts-ignore: plain JavaScript run by Node in the monitor container
import { alertBody as monitorAlertBody, decide, newestAgeHours } from "../ops/monitor.mjs"

const S = "a".repeat(64)
const prod = {
  MEDUSA_ENV: "production",
  PAYSTACK_SECRET_KEY: "sk_live_abc",
  PAYSTACK_CALLBACK_URL: "https://shop.example.com/shop/return/",
  MEDUSA_BACKEND_URL: "https://medusa.example.com",
  STORE_CORS: "https://shop.example.com",
  ADMIN_CORS: "https://medusa.example.com",
  AUTH_CORS: "https://medusa.example.com,https://shop.example.com",
  JWT_SECRET: S,
  COOKIE_SECRET: "b".repeat(64),
  DATABASE_URL: "postgres://x",
  REDIS_URL: "redis://x",
  ALERT_WEBHOOK_URL: "https://ntfy.sh/topic",
  AUTH_MFA_ENCRYPTION_KEY: "c".repeat(64),
  STAFF_SECOND_STEP: "required",
}

test("good production settings pass with no warnings", () => {
  assert.deepEqual(launchCheck(prod), { production: true, problems: [], warnings: [] })
  assert.doesNotThrow(() => assertLaunchSettings(prod, () => {}))
})

test("staff's second step: a sound key, and never required without one", () => {
  const key = "c".repeat(64)
  assert.deepEqual(launchCheck({ AUTH_MFA_ENCRYPTION_KEY: key }).problems, [])
  assert.match(launchCheck({ AUTH_MFA_ENCRYPTION_KEY: "short" }).problems.join(), /at least 32/)
  assert.match(launchCheck({ AUTH_MFA_ENCRYPTION_KEY: key, JWT_SECRET: key }).problems.join(), /must differ/)
  assert.match(launchCheck({ STAFF_SECOND_STEP: "required" }).problems.join(), /needs AUTH_MFA_ENCRYPTION_KEY/)
  assert.match(launchCheck({ AUTH_MFA_ENCRYPTION_KEY: key, STAFF_SECOND_STEP: "yes" }).problems.join(), /use required/)
  assert.match(launchCheck({ ...prod, AUTH_MFA_ENCRYPTION_KEY: "", STAFF_SECOND_STEP: "" }).warnings.join(), /password alone/)
  assert.match(launchCheck({ ...prod, STAFF_SECOND_STEP: "" }).warnings.join(), /not required yet/)
})

test("a live Paystack key is refused anywhere but production", () => {
  assert.match(launchCheck({ PAYSTACK_SECRET_KEY: "sk_live_x" }).problems[0], /LIVE key/)
  assert.match(launchCheck({ MEDUSA_ENV: "staging", PAYSTACK_SECRET_KEY: "sk_live_x" }).problems[0], /LIVE key/)
  assert.deepEqual(launchCheck({ PAYSTACK_SECRET_KEY: "sk_test_x" }).problems, [])
  assert.deepEqual(launchCheck({}).problems, [])
})

test("a public key or junk is not taken as the secret key", () => {
  assert.match(launchCheck({ PAYSTACK_SECRET_KEY: "pk_test_x" }).problems[0], /not a Paystack secret key/)
})

test("staging and CI settings are untouched by the production rules", () => {
  const ci = { PAYSTACK_SECRET_KEY: "sk_test_ci_never_charges", STORE_CORS: "http://localhost:3000", MEDUSA_ALLOW_MANUAL_PAYMENT: "true", JWT_SECRET: "short" }
  assert.deepEqual(launchCheck(ci), { production: false, problems: [], warnings: [] })
})

test("production refuses a test key unless the rehearsal flag is set, then warns", () => {
  assert.match(launchCheck({ ...prod, PAYSTACK_SECRET_KEY: "sk_test_x" }).problems.join(), /test key on production/)
  const rehearsal = launchCheck({ ...prod, PAYSTACK_SECRET_KEY: "sk_test_x", PAYSTACK_ALLOW_TEST_KEY: "true" })
  assert.deepEqual(rehearsal.problems, [])
  assert.match(rehearsal.warnings[0], /TEST mode/)
  assert.match(launchCheck({ ...prod, PAYSTACK_SECRET_KEY: "" }).problems.join(), /must be set/)
})

test("production refuses http, localhost and staging addresses", () => {
  const r = launchCheck({ ...prod, STORE_CORS: "https://shop.example.com,http://localhost:3000", PAYSTACK_CALLBACK_URL: "https://staging.example.com/shop/return/", MEDUSA_BACKEND_URL: "http://medusa.example.com" })
  assert.equal(r.problems.length, 3)
  assert.match(r.problems.join("\n"), /localhost/)
  assert.match(r.problems.join("\n"), /staging/)
  assert.match(r.problems.join("\n"), /https/)
  assert.match(launchCheck({ ...prod, ADMIN_CORS: "https://api-staging.example.com" }).problems[0], /staging/)
})

test("the CETECH shop's return address may be empty, but not wrong (CM-035)", () => {
  assert.deepEqual(launchCheck({ ...prod, PAYSTACK_CETECH_CALLBACK_URL: "https://cetechbpa.com/intl/payment/return" }).problems, [])
  assert.match(launchCheck({ ...prod, PAYSTACK_CETECH_CALLBACK_URL: "https://staging.example.com/x" }).problems[0], /PAYSTACK_CETECH_CALLBACK_URL points at a staging/)
  assert.deepEqual(launchCheck({ ...prod, CETECH_ORDER_WEBHOOK_URL: "https://cetechbpa.com/intl/order-placed" }).problems, [])
  assert.match(launchCheck({ ...prod, CETECH_ORDER_WEBHOOK_URL: "http://shop.example.com/x" }).problems[0], /CETECH_ORDER_WEBHOOK_URL/)
})

test("PAYSTACK_SHOPS adds shops; a wrong value stops the start (CM-051)", () => {
  const acme = { channel: "sc_1", label: "acme-shop", return_url: "https://acme.example/return" }
  const problems = (value: unknown, env: Record<string, string> = prod) => launchCheck({ ...env, PAYSTACK_SHOPS: typeof value === "string" ? value : JSON.stringify(value) }).problems.join("\n")
  assert.equal(problems([acme, { ...acme, channel: "sc_2", label: "other-shop" }]), "")
  assert.equal(problems(" "), "")
  assert.deepEqual(paystackShops({ PAYSTACK_SHOPS: "" }), BUILT_IN_SHOPS)
  assert.deepEqual(paystackShops({ PAYSTACK_SHOPS: JSON.stringify([acme]) }).at(-1), { source: "acme-shop", name: "acme-shop", channelId: "sc_1", returnUrl: acme.return_url })
  for (const [value, want] of [
    ["[{oops", /one line of JSON/], [{ sc_1: acme }, /one line of JSON/], [[], /one line of JSON/], [[null], /channel must be/],
    [[{ ...acme, channel: "Acme" }], /shop 1: channel must be the sales channel's id/],
    [[acme, { ...acme, label: "b-shop" }], /shop 2: channel sc_1 is there twice/],
    [[acme, { ...acme, channel: "sc_2" }], /shop 2: label acme-shop is already used/],
    [[{ ...acme, label: "Acme shop" }], /label must be small letters/],
    ...["matlao-shop", "cetech-shop", "matlao-plan"].map((label) => [[{ ...acme, label }], /is already used/] as const),
    [[{ ...acme, return_url: "http://acme.example/return" }], /must use https/],
    [[{ ...acme, return_url: "http://localhost:3000/return" }], /must use https/],
    [[{ ...acme, return_url: "https://acme-staging.example/return" }], /staging/],
    [[{ ...acme, return_url: "acme.example" }], /not a full address/], [[{ ...acme, return_url: undefined }], /return_url must be/],
    [[{ ...acme, subaccount: "x" }], /has subaccount; it takes only/],
  ] as [unknown, RegExp][]) assert.match(problems(value), want)
  assert.equal(problems([{ ...acme, return_url: "http://localhost:3000/return" }], {}), "", "a local address is fine for local work")
  assert.match(problems([{ ...acme, return_url: "http://acme.example/return" }], {}), /must use https/)
})

test("production refuses weak or equal secrets, manual payment and samples", () => {
  const r = launchCheck({ ...prod, JWT_SECRET: "x", COOKIE_SECRET: "x", MEDUSA_ALLOW_MANUAL_PAYMENT: "true", MEDUSA_ALLOW_SAMPLES: "true", REDIS_URL: "" })
  assert.equal(r.problems.length, 6)
  assert.throws(() => assertLaunchSettings({ ...prod, MEDUSA_ALLOW_MANUAL_PAYMENT: "true" }, () => {}), /will not start/)
})

test("an unknown MEDUSA_ENV is refused", () => {
  assert.match(launchCheck({ MEDUSA_ENV: "prod" }).problems[0], /MEDUSA_ENV/)
})

const facts = (over: Partial<Facts> = {}): Facts => ({
  settings: launchCheck(prod),
  region: { name: "Ghana", currency: "ghs", providers: ["pp_matlao-paystack_paystack"] },
  locations: [
    { name: "CETECH store", metadata: { company: "cetech", erpnext_company: "C", erpnext_warehouse: "W", erpnext_cost_center: "CC", erpnext_tax_account: "T", erpnext_delivery_account: "D", placeholder: false } },
    { name: "Consolidated Businesses store", metadata: { company: "cb", erpnext_company: "CB", erpnext_warehouse: "W", erpnext_cost_center: "CC", placeholder: true } },
  ],
  products: [{ handle: "drill", status: "published", metadata: { company: "cetech" } }],
  matlaoKey: true,
  bridgeUser: true,
  bridgeKeys: 1,
  adminEmails: ["owner@example.com"],
  channelCompanies: true,
  ownChannelListed: [],
  ...over,
})

test("readiness: a ready production passes; a company that sells nothing may stay placeholder", () => {
  const r = judgeReadiness(facts())
  assert.equal(r.ready, true, r.problems.join("; "))
  assert.ok(r.warnings.some((w) => /Consolidated.*placeholders/.test(w)))
})

test("readiness: staff without a second step and keys of people who left are warnings", () => {
  const r = judgeReadiness(facts({ staffWithoutSecondStep: 1, keysOfFormerStaff: ["Old import"] }))
  assert.equal(r.ready, true)
  assert.match(r.warnings.join("\n"), /1 admin user\(s\) sign in with a password alone[^]*Old import/)
  assert.equal(judgeReadiness(facts({ staffWithoutSecondStep: 0, keysOfFormerStaff: [] })).passed.filter((l) => /second sign-in step|somebody who left/.test(l)).length, 2)
})

test("readiness: manual payment, samples, no products, no Bridge key, placeholder seller all block", () => {
  const r = judgeReadiness(facts({
    region: { name: "Ghana", currency: "ghs", providers: ["pp_system_default"] },
    products: [{ handle: "sample-cordless-drill-18v", status: "published", metadata: { company: "cb" } }],
    bridgeKeys: 0,
  }))
  assert.equal(r.ready, false)
  const all = r.problems.join("\n")
  for (const want of [/Paystack is not offered/, /manual/, /Sample or smoke/, /No published products/, /Bridge has no live key/]) assert.match(all, want)
  const r2 = judgeReadiness(facts({ products: [{ handle: "paint", status: "published", metadata: { company: "cb" } }] }))
  assert.match(r2.problems.join(), /Consolidated.*placeholders/)
  assert.match(judgeReadiness(facts({ settings: launchCheck({ ...prod, MEDUSA_ENV: "" }) })).problems.join(), /not production/)
})

test("alerts: the body fits the webhook kind", () => {
  assert.deepEqual(alertBody("https://ntfy.sh/x", "hi"), { contentType: "text/plain; charset=utf-8", body: "hi" })
  assert.equal(JSON.parse(alertBody("https://discord.com/api/webhooks/1/2", "hi").body).content, "hi")
  assert.equal(JSON.parse(alertBody("https://hooks.slack.com/services/x", "hi").body).text, "hi")
  for (const url of ["https://ntfy.sh/x", "https://discord.com/api/webhooks/1", "https://hooks.slack.com/x", "nonsense"]) {
    assert.deepEqual(monitorAlertBody(url, "same"), alertBody(url, "same"))
  }
})

test("alerts: a notice says when, and opens the page where it is dealt with (CM-073)", () => {
  const at = new Date("2026-12-31T14:05:59Z")
  assert.equal(notice("MoMo payment to check: order 12, GHS 20.", "/momo?payment=momo_1", { MEDUSA_ENV: "staging", MEDUSA_BACKEND_URL: "https://medusa.example.com/" }, at),
    "[CETECH Medusa staging] MoMo payment to check: order 12, GHS 20. (14:05, 31 December, Ghana time)\nhttps://medusa.example.com/app/momo?payment=momo_1")
  assert.doesNotMatch(notice("x", "/orders/1", {}, at), /http|undefined/, "no address known: no link")
})

test("alerts: the same error at most every 15 minutes, 20 an hour in all", () => {
  const l = new AlertLimiter()
  assert.equal(l.allow("a", 0), true)
  assert.equal(l.allow("a", 60_000), false)
  assert.equal(l.allow("a", 15 * 60_000), true)
  const m = new AlertLimiter()
  let sent = 0
  for (let i = 0; i < 50; i++) if (m.allow(`e${i}`, i * 1000)) sent++
  assert.equal(sent, 20)
  assert.equal(m.allow("late", 61 * 60_000), true)
})

test("alerts: ids are taken out of routes; errors are one line; sending never throws", async () => {
  assert.equal(routeShape("/admin/orders/order_01JABCDEFGHJKMNPQRSTVWXYZ0/fulfillments?x=1"), "/admin/orders/:id/fulfillments")
  assert.equal(routeShape("/store/carts/cart_01JABCDEFGHJKMNPQRSTVWXYZ0/complete"), "/store/carts/:id/complete")
  assert.equal(errorText({ type: "unexpected_state", message: "boom\nstack" }), "unexpected_state: boom")
  assert.equal(await sendAlert(undefined, "x"), false)
  assert.equal(await sendAlert("https://x.example", "x", async () => { throw new Error("down") }), false)
  assert.equal(await sendAlert("https://x.example", "x", async () => ({ ok: false, status: 404 })), false)
  let got: any
  assert.equal(await sendAlert("https://hooks.slack.com/x", "x", async (_u, init) => { got = init }), true)
  assert.equal(got.method, "POST")
})

test("alerts never carry what a customer typed", () => {
  const save = `insert into "order_address" ("first_name", "phone", "address_1") values ('Ama', '+233 20 000 0000', 'Hse 5 - "Osu", O''Neil St') returning "id"`
  const lost = errorText({ name: "DriverException", message: `${save} - Connection terminated unexpectedly` })
  assert.equal(lost, "DriverException: database, insert into order_address: Connection terminated unexpectedly")
  const clash = errorText({ name: "UniqueConstraintViolationException", code: "23505", message: `insert into "customer" ("email") values ('ama@example.com') - duplicate key value violates unique constraint "x"` })
  assert.equal(clash, "UniqueConstraintViolationException: database, insert into customer: code 23505")
  const other = errorText({ message: "No shop for ama.b+c@example.com, phone 0200000000, name 'Ama Mensah', status 500" })
  assert.equal(other, "error: No shop for [email], phone [number], name '…', status 500")
  // A reason hidden among the values is not taken for the real one.
  assert.doesNotMatch(errorText({ message: `update "cart" set "note" = 'Connection terminated by Ama' - syntax error` }), /Ama/)
})

test("monitor: tells once when a check fails, repeats after 6 hours, says when fixed", () => {
  let state = { failing: new Map() }
  let r = decide({ "Medusa health": "no answer" }, state, 0)
  assert.deepEqual(r.messages, ["FAILING: Medusa health: no answer"])
  r = decide({ "Medusa health": "no answer" }, r.state, 60_000)
  assert.deepEqual(r.messages, [])
  r = decide({ "Medusa health": "no answer" }, r.state, 6 * 3_600_000)
  assert.match(r.messages[0], /STILL FAILING/)
  r = decide({}, r.state, 7 * 3_600_000)
  assert.deepEqual(r.messages, ["FIXED: Medusa health"])
  assert.equal(r.state.failing.size, 0)
})

test("monitor: backup age is the newest dump's", () => {
  const now = 10 * 3_600_000
  assert.equal(newestAgeHours([], now), Infinity)
  assert.equal(newestAgeHours([{ name: "other.txt", mtimeMs: now }], now), Infinity)
  assert.equal(newestAgeHours([{ name: "cetech_medusa-1.dump", mtimeMs: 0 }, { name: "cetech_medusa-2.dump", mtimeMs: 8 * 3_600_000 }], now), 2)
})

test("readiness: the Ghana tax provider must be in place; a company with tax off is a warning", () => {
  assert.ok(judgeReadiness(facts({ tax: { provider: "tp_ghana_ghana", offCompanies: [] } })).passed.some((p) => /VAT, NHIL and GETFund/.test(p)))
  const old = judgeReadiness(facts({ tax: { provider: "tp_system", offCompanies: [] } }))
  assert.equal(old.ready, false)
  assert.ok(old.problems.some((p) => /tp_system/.test(p)))
  const off = judgeReadiness(facts({ tax: { provider: "tp_ghana_ghana", offCompanies: ["cb"] } }))
  assert.ok(off.warnings.some((w) => /OFF for: cb/.test(w)))
})

test("readiness: Matlao's plans alone are not a stocked shop, and their seller needs real ERPNext names", () => {
  const plan = { handle: "matlao-plan-plus", status: "published", metadata: { company: "bpa", matlao_plan: true } }
  assert.ok(judgeReadiness(facts({ products: [plan] })).problems.some((p) => /No published products/.test(p)))
  const base = facts()
  const r = judgeReadiness({ ...base, products: [...base.products, plan], locations: [...base.locations, { name: "BPA store", metadata: { company: "bpa", placeholder: true } }] })
  assert.ok(r.problems.some((p) => /BPA store.*placeholders/.test(p)))
})
