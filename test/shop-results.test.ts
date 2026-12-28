import { test } from "node:test"
import assert from "node:assert/strict"
import { askedFor, shopResult, type VariantFacts } from "../src/lib/shop-results.ts"

const v = (over: Partial<VariantFacts> = {}): VariantFacts => ({ id: "v1", sku: "A-1", title: "One", price: 10, allow_backorder: false, available: 3, ...over })
const state = (status: string, inShop: boolean, ...variants: VariantFacts[]) => shopResult({ status, variants }, inShop)

test("only a published product with a price and stock in the shop can be bought", () => {
  assert.equal(state("published", true, v()).state, "for_sale")
  assert.equal(state("published", true, v()).next, null)
  assert.equal(state("published", true, v({ available: null })).state, "for_sale")
  assert.equal(state("published", true, v({ available: 0, allow_backorder: true })).state, "for_sale")
  assert.equal(state("published", true, v({ available: 0 })).state, "sold_out")
  assert.equal(state("published", true, v({ price: null })).state, "cannot_be_bought")
  assert.equal(state("published", true).state, "cannot_be_bought")
  assert.equal(state("published", false, v()).state, "not_in_shop")
  assert.equal(state("draft", true, v()).state, "hidden_draft")
  // A price on one version and stock only on the other: nobody can buy either.
  assert.equal(state("published", true, v({ available: 0 }), v({ id: "v2", price: null })).can_be_bought, false)
})

test("one version may be for sale while another waits, and says so", () => {
  const r = state("published", true, v(), v({ id: "v2", sku: "A-2", price: null }))
  assert.equal(r.state, "for_sale")
  assert.deepEqual(r.variants.map((x) => x.can_be_bought), [true, false])
  assert.deepEqual(r.reasons, [{ code: "no_price", message: "No price in cedis.", skus: ["A-2"] }])
})

test("a draft goes to Medusa Admin when it is ready, and back to ERPNext when a price is missing", () => {
  assert.equal(state("draft", true, v()).next?.where, "medusa")
  assert.equal(state("draft", true, v({ available: 0 })).next?.where, "medusa")
  assert.equal(state("draft", true, v({ price: null })).next?.where, "erpnext")
  assert.ok(!state("draft", true, v()).variants[0].can_be_bought)
})

test("the question: one kind of id, not too many", () => {
  assert.deepEqual(askedFor({ external_id: "PIM-1, PIM-2,PIM-1" }), { key: "external_id", values: ["PIM-1", "PIM-2"] })
  assert.deepEqual(askedFor({ product_id: ["prod_1"] }), { key: "id", values: ["prod_1"] })
  for (const bad of [{}, { product_id: "prod_1", external_id: "x" }, { product_id: "x" }, { external_id: { $ne: "x" } }, { external_id: Array.from({ length: 51 }, (_, i) => `p${i}`) }]) assert.equal(typeof askedFor(bad as never), "string")
})

test("the Bridge's guide names every code, so none is renamed unnoticed", async () => {
  const { readFileSync } = await import("node:fs")
  const guide = readFileSync("docs/handover/MEDUSA-FOR-THE-BRIDGE.md", "utf8"), code = readFileSync("src/lib/shop-results.ts", "utf8")
  const quoted = (line: RegExp) => [...line.exec(code)![1].matchAll(/"(\w+)"/g)].map((m) => m[1])
  const states = quoted(/export type ShopState =(.*)/), codes = quoted(/export type Reason = \{ code:(.*?);/)
  assert.deepEqual([...states, ...codes].filter((name) => !guide.includes(`| \`${name}\` |`)), [])
  for (const promised of ["not_in_shop", "hidden_draft", "cannot_be_bought", "sold_out", "for_sale", "no_variants", "no_price", "no_stock"]) assert.ok([...states, ...codes].includes(promised), promised)
})
