import { test } from "node:test"
import assert from "node:assert/strict"
import { closedDays, companyPromisingDay, holidaysOf, inTime, isDay, readHoliday, withClosed, withHoliday, type Holiday } from "../src/lib/delivery-holidays.ts"

const newYear: Holiday = { date: "2027-01-01", name: "New Year's Day", deliveries: false }

test("a day set to no, or not chosen, is closed; a yes is a normal delivery day", () => {
  for (const deliveries of [false, null]) assert.deepEqual(closedDays([{ ...newYear, deliveries }], "2026-12-30"), [{ date: "2027-01-01", name: "New Year's Day" }])
  assert.deepEqual(closedDays([{ ...newYear, deliveries: true }], "2026-12-30"), [])
})

test("the list reaches from today to 30 days ahead, and leaves Sundays out", () => {
  const on = (date: string) => ({ ...newYear, date })
  assert.equal(closedDays([on("2027-01-01")], "2027-01-01").length, 1, "today")
  assert.equal(closedDays([on("2027-01-01")], "2027-01-02").length, 0, "past")
  assert.equal(closedDays([on("2027-01-01")], "2026-12-02").length, 1, "30 days ahead")
  assert.equal(closedDays([on("2027-01-01")], "2026-12-01").length, 0, "31 days ahead")
  assert.equal(closedDays([on("2027-01-03")], "2027-01-01").length, 0, "a Sunday")
})

test("what the page sends is checked", () => {
  assert.deepEqual(readHoliday({ date: "2027-01-01", name: "  New   Year's Day " }), { ...newYear, deliveries: null })
  for (const bad of [{}, { date: "2027-02-30", name: "x" }, { date: "1/1/2027", name: "x" }, { date: "2027-01-01", name: " " }, { date: "2027-01-01", name: "x".repeat(81) }, { date: "2027-01-01", name: "x", deliveries: "yes" }]) {
    assert.throws(() => readHoliday(bad), JSON.stringify(bad))
  }
  assert.equal(isDay("2028-02-29"), true)
})

test("a holiday is added, changed and moved; two on one day are refused", () => {
  const boxing = { date: "2026-12-26", name: "Boxing Day", deliveries: true }
  const both = withHoliday([newYear], boxing)
  assert.deepEqual(both.map((h) => h.date), ["2026-12-26", "2027-01-01"])
  assert.deepEqual(withHoliday(both, { ...newYear, deliveries: true }, "2027-01-01")[1].deliveries, true)
  assert.deepEqual(withHoliday(both, { ...newYear, date: "2027-01-02" }, "2027-01-01").map((h) => h.date), ["2026-12-26", "2027-01-02"])
  assert.throws(() => withHoliday(both, newYear), /already a holiday/)
  assert.throws(() => withHoliday(both, { ...boxing, date: "2027-01-01" }, "2026-12-26"), /already a holiday/)
})

test("broken entries in the stored list are left out, not shown to a shop", () => {
  assert.deepEqual(holidaysOf({ delivery_holidays: [null, { date: "soon" }, newYear] }), [newYear])
  for (const none of [null, undefined, {}, { delivery_holidays: "x" }]) assert.deepEqual(holidaysOf(none), [])
})

test("only next-day and same-day choices promise a day; other metadata is kept", () => {
  assert.equal(companyPromisingDay("cb-delivery-next-day"), "cb")
  assert.equal(companyPromisingDay("cetech-delivery-same-day"), "cetech")
  for (const none of ["cb-delivery", "cb-delivery-station", "cb-pickup", "", null, undefined]) assert.equal(companyPromisingDay(none), undefined)
  assert.deepEqual(withClosed({ free_from: 10000, cetech_delivery: { order_by: "15:00" } }, []), { free_from: 10000, cetech_delivery: { order_by: "15:00", closed: [] } })
  assert.deepEqual(withClosed(null, []), { cetech_delivery: { closed: [] } })
})

test("closed days that come too late are given up, and an error stays an error", async () => {
  assert.equal(await inTime(Promise.resolve("in time"), 50), "in time")
  await assert.rejects(inTime(new Promise((done) => setTimeout(done, 200)), 20), /no answer in 20 ms/)
  await assert.rejects(inTime(Promise.reject(new Error("no database")), 50), /no database/)
})
