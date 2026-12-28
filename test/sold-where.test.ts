import { test } from "node:test"
import assert from "node:assert/strict"
import { maySell, notSoldThere } from "../src/lib/sold-where.ts"

const goods = (rule: unknown, own?: unknown) => ({ id: "v", metadata: own === undefined ? null : { cetech_countries: own }, product: { title: "Heater", metadata: { cetech_countries: rule } } })

test("no rule sells everywhere, also without an address", () => {
  for (const rule of [undefined, null, ""]) assert.equal(maySell(goods(rule), null), true)
})

test("only and not, in either case; the version's rule replaces the product's", () => {
  assert.equal(maySell(goods({ only: ["GH", "ng"] }), "gh"), true)
  assert.equal(maySell(goods({ only: ["gh"] }), "TG"), false)
  assert.equal(maySell(goods({ not: ["us"] }), "gh"), true)
  assert.equal(maySell(goods({ not: ["US"] }), "us"), false)
  assert.equal(maySell(goods({ only: [] }), "gh"), false)
  assert.equal(maySell(goods({ only: ["gh"] }, { only: ["tg"] }), "tg"), true)
})

test("a rule that can't be read refuses the sale", () => {
  for (const rule of ["gh", 5, {}, { only: "gh" }]) assert.equal(maySell(goods(rule), "gh"), false)
})

test("the refusal has a fixed code, and asks for the address when there is none", () => {
  assert.equal(notSoldThere([goods({ only: ["gh"] })], "gh"), null)
  assert.equal(notSoldThere([goods({ only: ["gh"] })], "tg")?.code, "not_sold_to_country")
  assert.equal(notSoldThere([goods({ only: ["gh"] })], null)?.code, "country_needed")
})
