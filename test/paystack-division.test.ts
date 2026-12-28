import { test } from "node:test"
import assert from "node:assert/strict"
import type { Core } from "../src/lib/paystack-core.ts"
import { askCore, keep, paystackSplit, singleDivision, take } from "../src/lib/paystack-division.ts"

const core: Core = { store: "str_1", kind: "single", receiving: "ACCT_one", percent: 250, fixed: 50, currency: "GHS", returnTo: "https://shop.example/payment/return", label: "ama-shop", version: 1, signature: "" }
const basket = { session: "paycol_1", shop: null, currency: "GHS", total: 10_000, test: true, lines: [], deliveries: [] }

test("a store with one seller is divided from its channel, in whole pesewas", () => {
  assert.deepEqual(singleDivision(core, "GHS", 10_000), { shares: [{ account: "ACCT_one", share: 9_700 }], bearer: "ACCT_one" })
  assert.deepEqual(singleDivision(core, "GHS", 333).shares, [{ account: "ACCT_one", share: 333 - 8 - 50 }])
  assert.deepEqual(singleDivision({ ...core, receiving: "main" }, "GHS", 10_000), { shares: [], bearer: null })
  assert.deepEqual(singleDivision(core, "GHS", 40), { shares: [], bearer: null }, "a payment smaller than the fee is the fee")
  assert.throws(() => singleDivision({ ...core, receiving: undefined }, "GHS", 10_000), /can't take payments yet/)
  assert.throws(() => singleDivision(core, "USD", 10_000), /in this currency/)
})

test("a marketplace begins no payment without a good answer", async () => {
  const env = { CORE_URL: "http://core.test", CORE_QUOTE_KEY: "test-only" }, was = globalThis.fetch
  const says = (status: number, body: unknown) => { globalThis.fetch = async () => new Response(JSON.stringify(body), { status }) }
  const good = { reference: "core-3f0c2a52-7b0e-4c0e-9d53-0a4f3f2b1c11", shares: [{ account: "ACCT_a", share: 6_000 }, { account: "ACCT_b", share: 3_000 }], bearer: "ACCT_b" }
  try {
    says(200, good)
    assert.deepEqual(await askCore("sc_1", basket, env), good)
    for (const wrong of [{ ...good, shares: [{ account: "ACCT_a", share: 10_001 }] }, { ...good, shares: [{ account: "ACCT_a", share: -1 }] }, { ...good, reference: "x" }, { ...good, bearer: "ACCT_c" }, {}, null]) {
      says(200, wrong)
      await assert.rejects(askCore("sc_1", basket, env), /basket is kept/)
    }
    says(500, good)
    await assert.rejects(askCore("sc_1", basket, env), /basket is kept/)
    says(409, { error: "Kofi doesn't sell at the moment" })
    await assert.rejects(askCore("sc_1", basket, env), /Kofi doesn't sell/)
    globalThis.fetch = async () => { throw new Error("away") }
    await assert.rejects(askCore("sc_1", basket, env), /basket is kept/)
    await assert.rejects(askCore("sc_1", basket, {}), /can't take payments/)
  } finally { globalThis.fetch = was }
})

test("a ticket works once, and only what Paystack needs is sent", () => {
  const ticket = keep({ returnTo: core.returnTo, label: core.label, total: 10_000, ...singleDivision(core, "GHS", 10_000) })
  const division = take(ticket)!
  assert.equal(take(ticket), null)
  assert.equal(take("made-up"), null)
  assert.deepEqual(paystackSplit(division, "GHS", "s1"), { split: { name: "core s1", type: "flat", currency: "GHS", subaccounts: [{ subaccount: "ACCT_one", share: 9_700 }], bearer_type: "subaccount", bearer_subaccount: "ACCT_one" } })
  assert.deepEqual(paystackSplit({ shares: [], bearer: null }, "GHS", "s1"), {})
})
