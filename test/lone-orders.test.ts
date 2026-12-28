import { test } from "node:test"
import assert from "node:assert/strict"
import { describeLone, loneNews, type LoneOrder } from "../src/lib/lone-orders.ts"

const order = (over: Partial<LoneOrder> = {}): LoneOrder => ({ id: "order_1", display_id: 41, created_at: "2026-12-28T10:05:09Z", shop: "Matlao shop", kind: "copy", other: 42, ...over })

test("staff read which order was cut short and which is the real one (issue 93)", () => {
  assert.equal(describeLone(order()), "Order #41 (Matlao shop, 2026-12-28 10:05 UTC): a leftover without a basket or a payment. The customer's other order is most likely #42. If that one is right, cancel this one.")
  assert.match(describeLone(order({ other: null, shop: null })), /\(no shop, .*Look for the money.*don't cancel it before that\.$/)
  assert.match(describeLone(order({ kind: "no-basket", other: null })), /customer can't finish\..*don't cancel it, and tell the developers\.$/)
  assert.match(describeLone(order({ kind: "no-payment", other: null })), /payment was not written down.*don't cancel it before that\.$/)
})

test("each such order is told once, and again only if it comes back", () => {
  const first = loneNews([order()], new Set())
  assert.match(first.message ?? "", /^ORDER CUT SHORT \(1\)/)
  assert.equal(loneNews([order()], first.told).message, null)
  const second = loneNews([order(), order({ id: "order_2", display_id: 50 })], first.told)
  assert.match(second.message ?? "", /\(1\)/)
  assert.ok(second.message?.includes("#50") && !second.message.includes("#41"))
  const many = Array.from({ length: 7 }, (_, i) => order({ id: `order_${i}` }))
  const start = loneNews(many, new Set())
  assert.ok(start.told.size === 5 && start.message!.length < 1900, "no more at once than Discord shows")
  assert.equal(loneNews(many, start.told).told.size, 7)
  assert.equal(loneNews([], second.told).told.size, 0)
})
