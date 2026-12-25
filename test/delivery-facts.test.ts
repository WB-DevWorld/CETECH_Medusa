import { test } from "node:test"
import assert from "node:assert/strict"
import { DELIVERY_FACTS, factsFor, withFacts } from "../src/lib/delivery-facts.ts"
import { DELIVERY_SERVICES, SHOP } from "../src/scripts/ghana.ts"

const said = (time: string | null) => time && `${Number(time.slice(0, 2)) - 12}:${time.slice(3)} pm`

test("the values say the same as the words shoppers read", () => {
  for (const { code, description } of DELIVERY_SERVICES) {
    const facts = DELIVERY_FACTS[code]
    assert.ok(facts, `${code} has facts`)
    const times = description.match(/\d+:\d\d pm/g) ?? []
    assert.deepEqual([...new Set(times)].sort(), [said(facts.order_by), said(facts.free_before)].filter(Boolean).sort(), code)
    assert.equal(facts.area?.inside, description.startsWith("Inside Greater Accra"), code)
    // The next-day words say "placed by" until CM-047 is in; the owner's rule is "paid" (25 Dec).
    if (/orders paid (before|by)/.test(description)) assert.equal(facts.counted_from, "payment", code)
    if (/Monday to Saturday/.test(description)) assert.deepEqual(facts.closed_weekdays, ["sunday"], code)
  }
  assert.match(SHOP.pickup.description, /Closed Sundays/)
  assert.deepEqual(DELIVERY_FACTS.pickup.closed_weekdays, ["sunday"])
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

test("both dated choices count from payment, and no value uses the holiday list's name", () => {
  for (const code of ["delivery-same-day", "delivery-next-day"]) assert.equal(DELIVERY_FACTS[code].counted_from, "payment")
  for (const facts of Object.values(DELIVERY_FACTS)) assert.ok(!("closed" in facts))
})

test("writing the values keeps other keys, and takes away only our own", () => {
  const facts = DELIVERY_FACTS.pickup
  const holidays = [{ date: "2027-01-01", name: "New Year's Day" }]
  assert.deepEqual(withFacts(null, facts), facts)
  assert.deepEqual(withFacts({ short_name: { en: "x" }, closed: holidays, fare_later: true }, facts), { short_name: { en: "x" }, closed: holidays, ...facts })
  assert.deepEqual(withFacts({ ...facts, short_name: { en: "x" } }, null), { short_name: { en: "x" } })
  assert.equal(withFacts(facts, null), null)
  for (const old of [["sunday"], []]) assert.deepEqual(withFacts({ closed: old, timezone: "Africa/Accra" }, facts), facts)
})
