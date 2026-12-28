import { test } from "node:test"
import assert from "node:assert/strict"
import { addressesNamed, channelOf, mayReach, namedIn, withoutOrders } from "../src/lib/shop-scope.ts"

test("a shop's key reaches its own channels and nothing else", () => {
  assert.equal(mayReach("sc_matlao", ["sc_matlao"]), true)
  assert.equal(mayReach("sc_matlao", ["sc_next", "sc_matlao"]), true)
  assert.equal(mayReach("sc_matlao", ["sc_next"]), false)
})

test("when it can't be told, the answer is no", () => {
  assert.equal(mayReach(null, ["sc_matlao"]), false)
  assert.equal(mayReach("sc_matlao", []), false)
  assert.equal(mayReach("sc_matlao", undefined), false)
  assert.equal(channelOf(undefined), null)
  assert.equal(channelOf({ sales_channel_id: null }), null)
})

test("a payment belongs to its basket's shop, or to its order's", () => {
  assert.equal(channelOf({ cart: { sales_channel_id: "sc_a" }, order: null }), "sc_a")
  assert.equal(channelOf({ cart: null, order: { sales_channel_id: "sc_b" } }), "sc_b")
})

test("baskets and orders are found in the query and in the body, both when they differ", () => {
  assert.deepEqual(namedIn({ query: { cart_id: "cart_1" }, body: { cart_id: "cart_2", order_id: "order_1" } }), [
    { entity: "cart", id: "cart_1" }, { entity: "cart", id: "cart_2" }, { entity: "order", id: "order_1" },
  ])
  assert.deepEqual(namedIn({ query: {}, body: undefined }), [])
  assert.deepEqual(namedIn({ query: { cart_id: ["cart_1"] }, body: "cart_1" }), [])
})

test("a customer's record is read without orders, and nothing else is lost", () => {
  assert.deepEqual(withoutOrders(["id", "orders", "*orders", "orders.id", "orders.*", "addresses.id", "orders_note"]), ["id", "addresses.id", "orders_note"])
})

test("addresses named by id are found, new ones are not", () => {
  assert.deepEqual(addressesNamed({ shipping_address: { id: "caaddr_1", city: "Accra" }, billing_address: "caaddr_2" }), ["caaddr_1", "caaddr_2"])
  assert.deepEqual(addressesNamed({ shipping_address: { city: "Accra" }, email: "a@example.test" }), [])
  assert.deepEqual(addressesNamed(undefined), [])
})
