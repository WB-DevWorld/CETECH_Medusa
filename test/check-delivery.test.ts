import assert from "node:assert/strict"
import test from "node:test"
// @ts-ignore: a plain script, run by hand before and on launch day.
import { deliveryProblems } from "../scripts/check-delivery.mjs"

const option = (code: string, amount: number) => ({ amount, type: { code, description: "Timing" } })
const offered = (nextDay: number, sameDay: number) => [
  option("cb-delivery", 30), option("cb-delivery-next-day", nextDay), option("cb-delivery-same-day", sameDay), option("cb-delivery-station", 30), option("cb-pickup", 0),
]

test("delivery check: the owner's prices pass, below and from GHS 10,000", () => {
  assert.deepEqual(deliveryProblems(offered(50, 80), 9_999.99), [])
  assert.deepEqual(deliveryProblems(offered(0, 0), 10_000), [])
})

test("delivery check: a wrong price, a missing choice and another company's option are named", () => {
  assert.match(deliveryProblems(offered(50, 80), 10_000).join(), /next-day costs GHS 50, not GHS 0/)
  assert.match(deliveryProblems(offered(50, 80).slice(0, 4), 100).join(), /cb-pickup is offered 0 times/)
  assert.match(deliveryProblems([...offered(50, 80), option("cetech-pickup", 0)], 100).join(), /another company's/)
})

test("delivery check: the old GHS 30 Delivery must be gone once it is switched off", () => {
  assert.match(deliveryProblems(offered(50, 80), 100, "off").join(), /cb-delivery is offered but should not be/)
  assert.deepEqual(deliveryProblems(offered(50, 80).slice(1), 100, "off"), [])
})
