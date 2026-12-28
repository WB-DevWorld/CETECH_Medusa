import { test } from "node:test"
import assert from "node:assert/strict"
import { alreadyPacked } from "../src/lib/same-parcel.ts"
import { knownRefunds, unknownRefund } from "../src/modules/matlao-paystack/checks.ts"

const asked = { location_id: "sloc_1", metadata: { erpnext_delivery_note: "DN-1" }, items: [{ id: "a", quantity: 2 }, { id: "b", quantity: 1 }] }
const packed = (over = {}) => ({ location_id: "sloc_1", canceled_at: null, metadata: { erpnext_delivery_note: "DN-1" }, items: [{ line_item_id: "b", quantity: 1 }, { line_item_id: "a", quantity: 2 }], ...over })

test("a parcel asked for twice is one parcel (CM-068)", () => {
  assert.equal(alreadyPacked(asked, [packed()]), true)
  for (const other of [{ canceled_at: "2026-12-28" }, { location_id: "sloc_2" }, { metadata: { erpnext_delivery_note: "DN-2" } }, { metadata: null }, { items: [{ line_item_id: "a", quantity: 1 }, { line_item_id: "b", quantity: 1 }] }, { items: [{ line_item_id: "a", quantity: 2 }] }]) {
    assert.equal(alreadyPacked(asked, [packed(other)]), false, JSON.stringify(other))
  }
  assert.equal(alreadyPacked({ ...asked, metadata: {} }, [packed({ metadata: {} })]), false)
})

test("a refund Paystack has made already is found, and only that one (CM-068)", () => {
  const want = { transaction: 7, amount: 5000, known: ["1"] }
  const refund = (over = {}) => ({ id: 2, transaction: 7, amount: 5000, status: "pending", ...over })
  assert.equal(unknownRefund([refund()], want)?.id, 2)
  for (const other of [{ id: 1 }, { transaction: 8 }, { amount: 4999 }, { status: "failed" }]) assert.equal(unknownRefund([refund(other)], want), undefined, JSON.stringify(other))
})

test("the refunds a payment knows, also from before they were all kept", () => {
  assert.deepEqual(knownRefunds({ paystackTxId: 7, paystackTxData: { id: 7 } }), [])
  assert.deepEqual(knownRefunds({ paystackTxId: 7, paystackTxData: { id: 9 } }), ["9"])
  assert.deepEqual(knownRefunds({ paystackTxId: 7, paystackTxData: { id: 9 }, matlaoRefunds: ["8", "9"] }), ["8", "9"])
})
