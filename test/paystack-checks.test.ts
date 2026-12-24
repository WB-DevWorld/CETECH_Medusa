import { test } from "node:test"
import assert from "node:assert/strict"
import { chargeMatches, emailRefused, keyMode, paymentMode, safeCallback, toSubunit } from "../src/modules/matlao-paystack/checks.ts"

test("amounts become whole pesewas without float drift", () => {
  assert.equal(toSubunit(19.99), 1999)
  assert.equal(toSubunit("250"), 25000)
  assert.equal(toSubunit({ numeric: 0.1 + 0.2 }), 30)
  assert.throws(() => toSubunit(0))
  assert.throws(() => toSubunit("abc"))
})

test("a paid transaction counts only for the exact amount and currency asked", () => {
  const expected = { matlaoAmount: 25000, matlaoCurrency: "GHS" }
  assert.deepEqual(chargeMatches(expected, { amount: 25000, currency: "GHS" }), { ok: true })
  assert.equal(chargeMatches(expected, { amount: 24999, currency: "GHS" }).ok, false)
  assert.equal(chargeMatches(expected, { amount: 25000, currency: "NGN" }).ok, false)
  assert.equal(chargeMatches({}, { amount: 25000, currency: "GHS" }).ok, false)
})

test("the return address must be https, or http on localhost", () => {
  assert.equal(safeCallback("https://staging.matlao.com/shop/return/"), "https://staging.matlao.com/shop/return/")
  assert.equal(safeCallback("http://localhost:3000/x"), "http://localhost:3000/x")
  assert.equal(safeCallback("http://evil.example/x"), undefined)
  assert.equal(safeCallback("javascript:alert(1)"), undefined)
  assert.equal(safeCallback(undefined), undefined)
})

test("a payment says whether it was test or real money, and never guesses", () => {
  assert.equal(keyMode("sk_test_abc"), "test")
  assert.equal(keyMode("sk_live_abc"), "live")
  assert.equal(keyMode("pk_live_abc"), null)
  assert.equal(keyMode(undefined), null)
  assert.equal(paymentMode({ matlaoMode: "test" }), "test")
  assert.equal(paymentMode({ matlaoMode: "test", paystackTxData: { domain: "live" } }), "live", "Paystack's own word wins")
  assert.equal(paymentMode({ paystackTxRef: "abc" }), null)
  assert.equal(paymentMode({ paystackTxData: { domain: "something else" } }), null)
  assert.equal(paymentMode(null), null)
})

test("only Paystack's refusal of the email address counts as the shopper's mistake", () => {
  const said = (code: number, words: string) => new Error(`Error from Paystack API with status code ${code}: ${words}`)
  assert.equal(emailRefused(said(400, "Invalid Email Address Passed")), true)
  assert.equal(emailRefused(said(400, "Invalid amount passed")), false)
  assert.equal(emailRefused(said(401, "Invalid key")), false)
  assert.equal(emailRefused(said(500, "email service down")), false)
  assert.equal(emailRefused(undefined), false)
})
