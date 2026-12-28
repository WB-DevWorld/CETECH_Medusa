import { test } from "node:test"
import assert from "node:assert/strict"
import { nextStep, type OrderState } from "../src/lib/order-steps.ts"

const o = (over: Partial<OrderState> = {}): OrderState => ({ status: "pending", paid: true, refunded: false, held: 0, currency: "ghs", pickup: false, momo: null, parcels: [], all_packed: false, ...over })
const momo = (status: string) => ({ id: "momo_1", status, expires_at: "2026-12-26T12:00:00Z" })
const parcel = (shipped = false, delivered = false) => ({ shipped, delivered })

test("nothing is packed before the money is in", () => {
  assert.deepEqual([nextStep(o({ paid: false, momo: momo("submitted") })).key, nextStep(o({ paid: false, momo: momo("submitted") })).link?.to], ["check_momo", "/momo?payment=momo_1"])
  assert.equal(nextStep(o({ paid: false, momo: momo("awaiting_payment") })).who, "shopper")
  assert.equal(nextStep(o({ paid: false })).key, "wait_for_payment")
})

test("a delivery, step by step", () => {
  const keys = [o(), o({ parcels: [parcel()], all_packed: true }), o({ parcels: [parcel(true)], all_packed: true }), o({ parcels: [parcel(true, true)], all_packed: true })].map((s) => nextStep(s).key)
  assert.deepEqual(keys, ["pack", "send", "deliver", "done"])
  assert.equal(nextStep(o()).who, "erpnext")
  assert.deepEqual(nextStep(o({ parcels: [parcel()], all_packed: true })).steps.map((s) => s.state), ["done", "done", "now", "later"])
  assert.ok(nextStep(o({ parcels: [parcel(true, true)], all_packed: true })).steps.every((s) => s.state === "done"))
})

test("part of an order that arrived is not a finished order", () => {
  const n = nextStep(o({ parcels: [parcel(true, true)], all_packed: false }))
  assert.deepEqual([n.key, n.title], ["pack", "Pack the rest in ERPNext"])
  assert.equal(nextStep(o({ parcels: [parcel(true, true), parcel(true)], all_packed: true })).key, "deliver")
})

test("a pickup is handed over, never sent", () => {
  assert.equal(nextStep(o({ pickup: true, parcels: [parcel()], all_packed: true })).key, "hand_over")
  assert.equal(nextStep(o({ pickup: true, parcels: [parcel(false, true)], all_packed: true })).key, "done")
})

test("cancelled, or paid back before it left: nobody sends it", () => {
  assert.equal(nextStep(o({ status: "canceled" })).key, "stopped")
  const held = nextStep(o({ status: "canceled", held: 80 }))
  assert.equal(held.who, "you")
  assert.match(held.what, /GHS 80\.00.*Paystack dashboard/)
  assert.deepEqual([nextStep(o({ refunded: true })).key, nextStep(o({ refunded: true })).who], ["stopped", "you"])
})
