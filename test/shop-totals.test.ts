import { test } from "node:test"
import assert from "node:assert/strict"
import { launchCheck, paystackShops, totalsProblems, totalsSecrets } from "../src/lib/launch-checks.ts"
import { boundsOf, daysAsked, MOST_DAYS, totalsAnswer, type TotalsRow } from "../src/lib/shop-totals.ts"

const ONE = "0123456789abcdef0123456789abcdef", TWO = "fedcba9876543210fedcba9876543210"

test("totals are off until a secret is set, and a wrong one stops the server without being shown", () => {
  assert.equal(totalsSecrets({}), null)
  assert.deepEqual(totalsProblems({ SHOP_TOTALS_SECRETS: " " }), [])
  const right = { SHOP_TOTALS_SECRETS: JSON.stringify({ "cetech-shop": ONE, "matlao-shop": TWO }) }
  assert.deepEqual(launchCheck(right).problems, [])
  assert.equal(totalsSecrets(right)?.get("cetech-shop"), ONE)
  for (const wrong of ["x", "[]", "{}", "null", { "cetech-shop": "short" }, { "cetech-shop": 1 }, { "other-shop": ONE }, { constructor: ONE }, { "cetech-shop": `pk_${ONE}` }, { "cetech-shop": ONE, "matlao-shop": ONE }]) {
    const env = { SHOP_TOTALS_SECRETS: typeof wrong === "string" ? wrong : JSON.stringify(wrong) }
    assert.equal(launchCheck(env).problems.length, 1, env.SHOP_TOTALS_SECRETS)
    assert.ok(!totalsProblems(env).join().includes(ONE))
    assert.equal(totalsSecrets(env), null)
  }
})

test("every shop can have a secret", () => {
  const PAYSTACK_SHOPS = JSON.stringify([{ channel: "sc_1", label: "brand-shop", return_url: "https://brand.example.com/return" }])
  assert.equal(paystackShops({ PAYSTACK_SHOPS }).length, 3)
  for (const { source } of paystackShops({ PAYSTACK_SHOPS })) assert.deepEqual(totalsProblems({ PAYSTACK_SHOPS, SHOP_TOTALS_SECRETS: JSON.stringify({ [source]: ONE }) }), [])
})

test("days are real ones, in order, and not too many", () => {
  assert.deepEqual(daysAsked(undefined, undefined, Date.parse("2026-12-25T23:59:59Z")), ["2026-12-25"])
  assert.deepEqual(daysAsked("2028-02-28", "2028-03-01"), ["2028-02-28", "2028-02-29", "2028-03-01"])
  assert.equal(daysAsked("2026-01-01", "2026-04-02")?.length, MOST_DAYS)
  for (const [from, to] of [["2026-01-01", "2026-04-03"], ["2026-02-29", undefined], ["2026-1-1", undefined], [undefined, "2026-01-01"], ["2026-01-02", "2026-01-01"], [["2026-01-01"], undefined], ["", undefined]]) {
    assert.equal(daysAsked(from, to), null, `${from} ${to}`)
  }
  assert.deepEqual(boundsOf(["2026-12-30", "2026-12-31"]), ["2026-12-30T00:00:00Z", "2027-01-01T00:00:00.000Z"])
})

test("currencies, and test and live, stay apart; a quiet day is there without lines", () => {
  const row = (over: Partial<TotalsRow>): TotalsRow => ({ day: "2026-12-24", payment: "paystack", mode: "live", what: "placed", currency: null, amount: "1", ...over })
  assert.deepEqual(totalsAnswer(["2026-12-24", "2026-12-25"], [
    row({ amount: "2" }), row({ what: "money_paid", currency: "GHS", amount: "100.10" }), row({ what: "money_refunded", currency: "GHS", amount: "30.05" }),
    row({ what: "money_paid", currency: "USD", amount: "7" }), row({ mode: "test", what: "cancelled" }),
  ]), [
    { day: "2026-12-24", lines: [
      { payment: "paystack", mode: "live", orders: { placed: 2, paid: 0, cancelled: 0 }, money: [{ currency: "GHS", paid: 100.1, refunded: 30.05 }, { currency: "USD", paid: 7, refunded: 0 }] },
      { payment: "paystack", mode: "test", orders: { placed: 0, paid: 0, cancelled: 1 }, money: [] },
    ] },
    { day: "2026-12-25", lines: [] },
  ])
})
