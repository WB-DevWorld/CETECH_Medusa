import { test } from "node:test"
import assert from "node:assert/strict"
import { choicesNow, dayIfPaid, termsOf, USUAL_TERMS, withTerms, type Facts } from "../src/lib/delivery-promise.ts"
import { DELIVERY_SERVICES } from "../src/scripts/ghana.ts"

const newYear = [{ date: "2027-01-01", name: "New Year's Day" }]
const day = (kind: "same" | "next", at: string, { free = false, closed = newYear } = {}) => dayIfPaid(`cb-delivery-${kind}-day`, USUAL_TERMS[kind], closed, free, new Date(`${at}Z`))?.day

test("same-day arrives today when paid before 3 pm, or 1 pm when free, else on the next delivery day", () => {
  assert.equal(day("same", "2026-12-28T14:59:59"), "2026-12-28") // Monday
  assert.equal(day("same", "2026-12-28T15:00:00"), "2026-12-29")
  assert.equal(day("same", "2026-12-28T12:59:59", { free: true }), "2026-12-28")
  assert.equal(day("same", "2026-12-28T13:00:00", { free: true }), "2026-12-29")
  assert.equal(day("same", "2026-12-26T20:00:00"), "2026-12-28", "Saturday evening: Monday")
  assert.equal(day("same", "2026-12-27T09:00:00"), "2026-12-28", "Sunday: Monday")
})

test("next-day arrives tomorrow when paid by 5 pm, else a day later, always on a delivery day", () => {
  assert.equal(day("next", "2026-12-28T17:00:59"), "2026-12-29", "the whole minute 5:00 pm still counts, as at the Bridge")
  assert.equal(day("next", "2026-12-28T17:01:00"), "2026-12-30")
  assert.equal(day("next", "2026-12-26T20:00:00"), "2026-12-28", "Saturday evening: still Monday")
  assert.equal(day("next", "2026-12-27T16:00:00"), "2026-12-28", "Sunday by 5 pm: Monday")
  assert.equal(day("next", "2026-12-27T18:00:00"), "2026-12-29", "Sunday after 5 pm: Tuesday")
})

test("the cases all teams test for 1 January (issue 285)", () => {
  for (const paid of ["2026-12-30T17:30:00", "2026-12-31T09:00:00", "2026-12-31T22:00:00"]) assert.equal(day("next", paid), "2027-01-02", paid)
  assert.equal(day("same", "2027-01-01T09:00:00"), "2027-01-02")
  assert.equal(day("next", "2026-12-31T16:00:00", { closed: [] }), "2027-01-01", "with deliveries on 1 January")
})

test("at every hour of three weeks both days are delivery days, and there is always one", () => {
  for (let at = Date.parse("2026-12-20T00:00:00Z"); at < Date.parse("2027-01-10T00:00:00Z"); at += 1_800_000) {
    const now = new Date(at).toISOString().slice(0, 19)
    for (const kind of ["same", "next"] as const) {
      const got = day(kind, now)!
      assert.ok(got >= now.slice(0, 10) && got !== "2027-01-01" && new Date(`${got}T00:00:00Z`).getUTCDay() !== 0, `${kind} ${now}: ${got}`)
    }
  }
})

test("the hours are the ones the descriptions tell", () => {
  const said = (code: string) => [...DELIVERY_SERVICES.find((s) => s.code === code)!.description.matchAll(/paid (?:before|by) (\d):00 pm/g)].map((m) => `${Number(m[1]) + 12}:00`)
  assert.deepEqual([...new Set(said("delivery-same-day"))], [USUAL_TERMS.same.order_by, USUAL_TERMS.same.free_before])
  assert.deepEqual([...new Set(said("delivery-next-day"))], [USUAL_TERMS.next.order_by])
})

test("a choice's own values count; one that can't be read gives the usual value", () => {
  const own = (values: object) => termsOf("cb-delivery-same-day", { cetech_delivery: values })!
  assert.equal(own({ order_by: "12:30" }).order_by, "12:30")
  assert.deepEqual(own({ order_by: "3 pm", free_before: 13, closed_weekdays: ["Sun"], timezone: "Accra" }), USUAL_TERMS.same)
  assert.deepEqual(own({ closed_weekdays: ["saturday", "sunday"] }).closed_weekdays, ["saturday", "sunday"])
  for (const none of ["cb-delivery", "cb-delivery-station", "cb-pickup", null, undefined]) assert.equal(termsOf(none, {}), undefined)
  const everyDay = dayIfPaid("cb-delivery-next-day", { ...USUAL_TERMS.next, closed_weekdays: ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"] }, [], false)
  assert.equal(everyDay, undefined, "never delivered: no day, and no endless search")
})

const facts = new Map<string, Facts>([["s", { code: "cb-delivery-same-day", closed: newYear }], ["n", { code: "cb-delivery-next-day", closed: newYear }]])
const list = (sameDay = 80) => [{ id: "s", amount: sameDay }, { id: "n", amount: 50, metadata: { free_from: 10000 } }, { id: "p", amount: 0 }]
const ids = (options: { id: string }[]) => options.map((o) => o.id).join()
const at = (iso: string) => new Date(`${iso}Z`)

test("same-day is offered only while it arrives today; the others always", () => {
  assert.equal(ids(choicesNow(list(), facts, at("2026-12-28T14:59:00"))), "s,n,p")
  assert.equal(ids(choicesNow(list(), facts, at("2026-12-28T15:00:00"))), "n,p")
  assert.equal(ids(choicesNow(list(0), facts, at("2026-12-28T14:00:00"))), "n,p", "free: from 1 pm")
  assert.equal(ids(choicesNow(list(), facts, at("2026-12-29T00:00:00"))), "s,n,p", "back at midnight")
  for (const shut of ["2026-12-27T09:00:00", "2027-01-01T09:00:00"]) assert.equal(ids(choicesNow(list(), facts, at(shut))), "n,p", shut)
})

test("without next-day of the same company, same-day stays and says its real day", () => {
  const only = choicesNow([{ id: "s", amount: 80 }], facts, at("2026-12-28T20:00:00")) as any[]
  assert.equal(only[0].metadata.cetech_delivery.day_if_paid_now, "2026-12-29")
  const other = new Map(facts).set("n", { code: "cetech-delivery-next-day" })
  assert.equal(ids(choicesNow(list(), other, at("2026-12-28T20:00:00"))), "s,n,p")
})

test("a choice says its rules, its closed days and its day; pickup and unknown choices are untouched", () => {
  const [, next, pickup] = choicesNow(list(), facts, at("2026-12-28T10:00:00")) as any[]
  assert.deepEqual(next.metadata, { free_from: 10000, cetech_delivery: { ...USUAL_TERMS.next, closed: newYear, day_if_paid_now: "2026-12-29" } })
  assert.deepEqual(pickup, { id: "p", amount: 0 })
  const unknown = choicesNow([{ id: "n", amount: 50 }], new Map([["n", { code: "cb-delivery-next-day" }]]), at("2026-12-28T10:00:00")) as any[]
  assert.equal("closed" in unknown[0].metadata.cetech_delivery, false, "no list known: no claim that there are no holidays")
})

test("other metadata is kept", () => {
  assert.deepEqual(withTerms({ free_from: 10000, cetech_delivery: { area: "x" } }, { closed: [] }), { free_from: 10000, cetech_delivery: { area: "x", closed: [] } })
  assert.deepEqual(withTerms(null, { closed: [] }), { cetech_delivery: { closed: [] } })
})
