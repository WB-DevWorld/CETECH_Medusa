import { test } from "node:test"
import assert from "node:assert/strict"
import { DELIVERY_FACTS, factsFor } from "../src/lib/delivery-facts.ts"
import { DELIVERY_SERVICES, SHOP } from "../src/scripts/ghana.ts"

const said = (time: string | null) => time && `${Number(time.slice(0, 2)) - 12}:${time.slice(3)} pm`

test("the values say the same as the words shoppers read", () => {
  for (const { code, description } of DELIVERY_SERVICES) {
    const facts = DELIVERY_FACTS[code]
    assert.ok(facts, `${code} has facts`)
    const times = description.match(/\d+:\d\d pm/g) ?? []
    assert.deepEqual([...new Set(times)].sort(), [said(facts.order_by), said(facts.free_before)].filter(Boolean).sort(), code)
    assert.equal(facts.area?.inside, description.startsWith("Inside Greater Accra"), code)
    if (facts.counted_from) assert.match(description, facts.counted_from === "payment" ? /orders paid before/ : /orders placed by/)
  }
  assert.match(SHOP.pickup.description, /Closed Sundays/)
  assert.deepEqual(DELIVERY_FACTS.pickup.closed, ["sunday"])
})

test("a choice is known by the end of its code, whoever sells", () => {
  assert.equal(factsFor("cb-delivery-same-day"), DELIVERY_FACTS["delivery-same-day"])
  assert.equal(factsFor("cetech-pickup"), DELIVERY_FACTS.pickup)
  assert.equal(factsFor("cetech-delivery-rider"), DELIVERY_FACTS["delivery-rider"])
  for (const none of ["cb-delivery", "", null, undefined]) assert.equal(factsFor(none), undefined, String(none))
})

test("a choice paid to the rider promises no time and says that a fare follows", () => {
  const { area, arrives, order_by, fare_later } = DELIVERY_FACTS["delivery-rider"]
  assert.deepEqual({ area, arrives, order_by, fare_later }, { area: { province: "Greater Accra", inside: true }, arrives: null, order_by: null, fare_later: true })
})
