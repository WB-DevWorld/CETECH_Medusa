import { test } from "node:test"
import assert from "node:assert/strict"
import { launchCheck, plansConfig, plansProblems } from "../src/lib/launch-checks.ts"
import { isMatlao, parsePlanPayment, planPaymentStatus, planSku, samePayment } from "../src/lib/matlao-plans.ts"
import { describeGap, findGaps, sourceOf } from "../src/lib/paystack-reconcile.ts"

const SECRET = "0123456789abcdef0123456789abcdef"
const ON = { MATLAO_PLANS_SECRET: SECRET, PAYSTACK_SECRET_KEY: "sk_test_x", MATLAO_PLANS_RETURN_URL: "https://shop.example/api/billing/medusa/return", MATLAO_PLANS_WEBHOOK_URL: "https://shop.example/api/billing/medusa/webhook" }
const ask = { invoice_id: "3f2b8c1e-5d7a-4e8a-9c21-7d4e5f6a8b90", plan: "Plus", interval: "monthly", kind: "upgrade", amount_minor: 3317, currency: "GHS", email: "member@example.test", name: "Ama" }

test("plan payments are off without a secret, and off when a setting is wrong", () => {
  assert.equal(plansConfig({}), null)
  assert.deepEqual(plansProblems({}), [])
  assert.equal(plansConfig(ON)?.secret, SECRET)
  for (const wrong of [{ MATLAO_PLANS_SECRET: "short" }, { MATLAO_PLANS_RETURN_URL: "" }, { MATLAO_PLANS_WEBHOOK_URL: "http://shop.example/x" }, { PAYSTACK_SECRET_KEY: "" }]) {
    assert.equal(plansConfig({ ...ON, ...wrong }), null)
    assert.equal(plansProblems({ ...ON, ...wrong }).length, 1)
    assert.equal(launchCheck({ ...ON, ...wrong }).problems.length, 1)
  }
})

test("production refuses staging and local addresses for plans", () => {
  assert.match(plansProblems({ ...ON, MATLAO_PLANS_RETURN_URL: "https://staging.shop.example/x" }, true)[0], /staging address/)
  assert.match(plansProblems({ ...ON, MATLAO_PLANS_WEBHOOK_URL: "http://localhost:1/x" }, true)[0], /https/)
  assert.deepEqual(plansProblems({ ...ON, MATLAO_PLANS_WEBHOOK_URL: "http://localhost:1/x" }, false), [])
})

test("only the exact secret opens the door", () => {
  assert.equal(isMatlao(`Bearer ${SECRET}`, SECRET), true)
  for (const no of [undefined, "", "Bearer ", SECRET, `Bearer ${SECRET}x`, `Basic ${SECRET}`]) assert.equal(isMatlao(no, SECRET), false)
})

test("a request is checked field by field", () => {
  assert.deepEqual(parsePlanPayment(ask), ask)
  assert.equal(parsePlanPayment({ ...ask, name: undefined }).name, null)
  const bad: [object, RegExp][] = [
    [{ amount_minor: 33.17 }, /amount_minor/], [{ amount_minor: 0 }, /amount_minor/], [{ amount_minor: "3317" }, /amount_minor/], [{ amount_minor: 10_000_001 }, /amount_minor/],
    [{ currency: "USD" }, /currency/], [{ invoice_id: "1" }, /invoice_id/], [{ plan: "Plus; drop" }, /plan/], [{ interval: "weekly" }, /interval/],
    [{ kind: "gift" }, /kind/], [{ email: "nobody" }, /email/], [{ callback_url: "https://elsewhere.example" }, /Unknown field/],
  ]
  for (const [change, message] of bad) assert.throws(() => parsePlanPayment({ ...ask, ...change }), message)
})

test("a wallet top-up is Wallet, once and top_up together, or refused", () => {
  const topUp = { ...ask, plan: "Wallet", interval: "once", kind: "top_up", amount_minor: 5000 }
  assert.deepEqual(parsePlanPayment(topUp), topUp)
  assert.equal(planSku("Wallet"), "MATLAO-PLAN-WALLET")
  for (const change of [{ plan: "Plus" }, { interval: "monthly" }, { kind: "new" }, { plan: "Plus", kind: "new" }, { interval: "monthly", kind: "new" }, { plan: "Plus", interval: "monthly" }]) {
    assert.throws(() => parsePlanPayment({ ...topUp, ...change }), /all three/)
  }
  assert.throws(() => parsePlanPayment({ ...topUp, plan: "wallet" }), /all three/)
})

test("the same invoice may be asked again, but not with another amount or plan", () => {
  const asked = parsePlanPayment(ask)
  assert.equal(samePayment(asked, asked), true)
  assert.equal(samePayment(asked, { ...asked, email: "new@example.test" }), true)
  assert.equal(samePayment(asked, { ...asked, amount_minor: 3318 }), false)
  assert.equal(samePayment(asked, { ...asked, plan: "Pro" }), false)
})

test("only an order with the exact amount captured is paid", () => {
  const base = { amountMinor: 3317, order: null, capturedMinor: 0, refundedMinor: 0 }
  const order = { status: "pending" }
  assert.equal(planPaymentStatus(base), "awaiting_payment")
  assert.equal(planPaymentStatus({ ...base, paystack: { paid: false, matches: false } }), "awaiting_payment")
  assert.equal(planPaymentStatus({ ...base, paystack: { paid: true, matches: true } }), "confirming")
  assert.equal(planPaymentStatus({ ...base, paystack: { paid: true, matches: false } }), "refused")
  assert.equal(planPaymentStatus({ ...base, order }), "confirming")
  assert.equal(planPaymentStatus({ ...base, order, capturedMinor: 3317 }), "paid")
  assert.equal(planPaymentStatus({ ...base, order, capturedMinor: 3316 }), "confirming")
  assert.equal(planPaymentStatus({ ...base, order, capturedMinor: 3317, refundedMinor: 1000 }), "partially_refunded")
  assert.equal(planPaymentStatus({ ...base, order: { status: "canceled" }, capturedMinor: 3317, refundedMinor: 3317 }), "refunded")
  assert.equal(planPaymentStatus({ ...base, order: { status: "canceled" } }), "cancelled")
})

test("the paid-without-order alert covers plans and names them", () => {
  const tx = { reference: "r1", status: "success", amount: 3317, currency: "GHS", paid_at: "2026-12-23T08:00:00Z", metadata: JSON.stringify({ source: "matlao-plan" }) }
  assert.equal(sourceOf(tx, []), "matlao-plan")
  const [gap] = findGaps([tx], new Map(), Date.parse("2026-12-23T10:00:00Z"), 20 * 60_000, [])
  assert.match(describeGap(gap), /^r1 \(Matlao plan\): GHS 33\.17/)
})

test("a plan's SKU is its ERPNext Item code", () => assert.equal(planSku("Plus"), "MATLAO-PLAN-PLUS"))
