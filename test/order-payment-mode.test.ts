import { test } from "node:test"
import assert from "node:assert/strict"
import { modeOfOrder } from "../src/modules/matlao-paystack/checks.ts"

const paid = (...modes: (string | null)[]) => ({ payment_collections: [{ payments: modes.map((mode) => ({ data: mode ? { matlaoMode: mode } : {} })) }] })

test("an order says test or live only when that is known", () => {
  assert.equal(modeOfOrder(paid("test")), "test")
  assert.equal(modeOfOrder(paid("live")), "live")
  assert.equal(modeOfOrder(paid(null)), null)
  for (const none of [{}, { payment_collections: [] }, { payment_collections: [null, { payments: null }] }, paid()]) assert.equal(modeOfOrder(none), null)
})

test("real money is never called test", () => {
  assert.equal(modeOfOrder(paid("test", "live")), "live")
  assert.equal(modeOfOrder(paid("test", null)), null)
})

test("Paystack's own word goes before the key that started the payment, and a cancelled payment doesn't count", () => {
  assert.equal(modeOfOrder({ payment_collections: [{ payments: [{ data: { matlaoMode: "test", paystackTxData: { domain: "live" } } }] }] }), "live")
  assert.equal(modeOfOrder({ payment_collections: [{ payments: [{ data: { matlaoMode: "live" }, canceled_at: "2026-12-28" }, { data: { matlaoMode: "test" } }] }] }), "test")
})
