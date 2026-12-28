import { test } from "node:test"
import assert from "node:assert/strict"
import { amountsToAsk, isPaid, lookedUp, MOST, otherPrice, productsAsked, stepsOf } from "../src/lib/quantity-prices.ts"

test("a question names 1 to 20 products", () => {
  assert.deepEqual(productsAsked("prod_1, prod_2,prod_1"), ["prod_1", "prod_2"])
  for (const wrong of [undefined, "", ",", "variant_1", "prod_1;drop", ["prod_1"], Array.from({ length: MOST + 1 }, (_, i) => `prod_${i}`).join(",")]) {
    assert.equal(productsAsked(wrong), null, String(wrong).slice(0, 30))
  }
})

test("the amounts to ask about are 1, each start, and the one after each end", () => {
  assert.deepEqual(amountsToAsk([]), [1])
  assert.deepEqual(amountsToAsk([{ min_quantity: null, max_quantity: 9 }, { min_quantity: 10, max_quantity: "49" }, { min_quantity: "50", max_quantity: null }]), [1, 10, 50])
  assert.deepEqual(amountsToAsk([{ min_quantity: 0 }, { min_quantity: 5, max_quantity: 7 }]), [1, 5, 8])
})

test("an amount where nothing changes is no step, so another group's steps don't show", () => {
  assert.deepEqual(stepsOf([{ quantity: 1, amount: 90 }, { quantity: 10, amount: 80 }, { quantity: 33, amount: 80 }, { quantity: 50, amount: 70 }]), [
    { min_quantity: 1, max_quantity: 9, amount: 90 }, { min_quantity: 10, max_quantity: 49, amount: 80 }, { min_quantity: 50, max_quantity: null, amount: 70 },
  ])
})

test("an amount without a price leaves a gap", () => {
  assert.deepEqual(stepsOf([{ quantity: 1, amount: null }]), [])
  assert.deepEqual(stepsOf([{ quantity: 1, amount: null }, { quantity: 5, amount: 9 }, { quantity: 8, amount: null }, { quantity: 10, amount: 9 }]), [
    { min_quantity: 5, max_quantity: 7, amount: 9 }, { min_quantity: 10, max_quantity: null, amount: 9 },
  ])
})

const line = { id: "l", variant_id: "v", quantity: 1, unit_price: 100, is_tax_inclusive: true, is_custom_price: false }

test("a price set by hand, and a line without a product, are never looked up", () => {
  assert.deepEqual(lookedUp([line, { ...line, is_custom_price: true }, { ...line, is_custom_price: undefined }, { ...line, variant_id: null }, null]), [line])
})

test("a line has another price when its amount or its tax changed", () => {
  assert.equal(otherPrice(line, { amount: 100, tax_inclusive: true }), false)
  assert.equal(otherPrice({ ...line, unit_price: "100.00" }, { amount: 100, tax_inclusive: true }), false)
  assert.equal(otherPrice(line, { amount: 90, tax_inclusive: true }), true)
  assert.equal(otherPrice(line, { amount: 100, tax_inclusive: false }), true)
})

test("a basket counts as paid until its money went back in full (Medusa's own rule)", () => {
  const payment = { canceled_at: null, captured_at: "2026-12-28T10:00:00Z", amount: 100, refunds: [] }
  const paid = (status: string, over = {}) => isPaid([null, { status, payment: { ...payment, ...over } }])
  assert.ok(paid("captured") && paid("authorized", { captured_at: null }) && isPaid([{ status: "pending_authorization" }]) && isPaid([{ status: "authorized" }]))
  assert.ok(paid("captured", { refunds: [{ amount: 60 }] }))
  assert.equal(paid("captured", { refunds: [{ amount: 60 }, { amount: "40" }] }), false)
  assert.equal(paid("authorized", { captured_at: null, canceled_at: "2026-12-28T10:05:00Z" }), false)
  assert.equal(paid("pending"), false)
  assert.equal(isPaid([]), false)
})
