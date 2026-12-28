import { test } from "node:test"
import assert from "node:assert/strict"
import { DELIVERY_FACTS, factsFor, namesFor, withFacts } from "../src/lib/delivery-facts.ts"
import { termsOf, USUAL_TERMS } from "../src/lib/delivery-promise.ts"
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
  assert.deepEqual(withFacts({ theirs: 1, closed: holidays, fare_later: true }, facts), { theirs: 1, closed: holidays, ...facts })
  const names = namesFor({ code: "cb-pickup", description: SHOP.pickup.description })!
  assert.deepEqual(withFacts({ ...facts, ...names, theirs: 1 }, null), { theirs: 1 })
  // A text that changed to words we have no French for takes the old French away.
  assert.equal(withFacts({ ...facts, ...names }, { ...facts, ...namesFor({ code: "cb-pickup", description: "Closed today." })! })!.description_fr, undefined)
  assert.equal(withFacts(facts, null), null)
  for (const old of [["sunday"], []]) assert.deepEqual(withFacts({ closed: old, timezone: "Africa/Accra" }, facts), facts)
})

test("each choice has its names, its seller and the French of the text that stands on it", () => {
  const texts = [...DELIVERY_SERVICES.flatMap((s) => [s.description, ...((s as { earlier?: string[] }).earlier ?? [])].map((d) => [s.code, d])), ["pickup", SHOP.pickup.description]]
  for (const [service, description] of texts) {
    const names = namesFor({ code: `cetech-${service}`, description })!
    assert.equal(names.seller, "cetech")
    assert.ok(names.short_name.en && names.short_name.fr, service)
    assert.ok(names.description_fr, `${service} has French for: ${description}`)
    // The same hours and amounts in both languages.
    const hours = [...description.matchAll(/(\d+):00 pm/g)].map((m) => Number(m[1]) + 12)
    assert.deepEqual([...names.description_fr!.matchAll(/(\d+) h\b/g)].map((m) => Number(m[1])), hours, service)
    const numbers = (text: string) => (text.replace(/(\d)[,\s](?=\d{3})/g, "$1").match(/GHS \d+|\d+ GHS/g) ?? []).map((n) => n.replace(/\D/g, ""))
    assert.deepEqual(numbers(names.description_fr!), numbers(description), service)
  }
  assert.deepEqual(Object.keys(DELIVERY_FACTS).filter((service) => !namesFor({ code: `cb-${service}` })), [])
})

test("words typed by hand get no French, and an unknown choice no names", () => {
  assert.equal(namesFor({ code: "cb-delivery-same-day", description: "We deliver Monday to Saturday. Back soon." })!.description_fr, undefined)
  assert.equal(namesFor({ code: "cb-pickup", description: null })!.description_fr, undefined)
  for (const none of ["cb-delivery", "", null]) assert.equal(namesFor({ code: none }), undefined)
  assert.equal(namesFor(null), undefined)
})

test("the written rules are the ones the delivery days are counted with (CM-060)", () => {
  for (const [kind, terms] of Object.entries(USUAL_TERMS)) {
    assert.deepEqual(termsOf(`cb-delivery-${kind}-day`, { cetech_delivery: DELIVERY_FACTS[`delivery-${kind}-day`] }), terms)
    // Whether that very minute still counts is not written on the choice: ERPNext may say it (CM-064).
    const { included, ...written } = terms
    const { order_by, free_before, counted_from, closed_weekdays, timezone } = DELIVERY_FACTS[`delivery-${kind}-day`]
    assert.deepEqual({ order_by, ...(free_before ? { free_before } : {}), counted_from, closed_weekdays, timezone }, written)
  }
})
