import assert from "node:assert/strict"
import { test } from "node:test"
// @ts-ignore plain script, no types
import { productProblems, taxProblems } from "../scripts/check-storefront.mjs"
// @ts-ignore plain script, no types
import { mayMeasure, measure, mostShoppers, percentile, report } from "../scripts/measure-speed.mjs"

const product = (more = {}, variant = {}) => ({
  id: "prod_1", title: "Paint", handle: "paint", metadata: { company: "cb" }, images: [{ url: "https://example.test/a.jpg" }],
  variants: [{ title: "4 l", manage_inventory: true, inventory_quantity: 0, calculated_price: { calculated_amount: 120 }, ...variant }], ...more,
})

test("a product a shop can show and sell has no problems, sold out included", () => {
  assert.deepEqual(productProblems(product(), "cb"), [])
})

test("what a shop could not show or sell is named", () => {
  assert.match(productProblems(product(), "cetech").join(), /sold by "cb", not "cetech"/)
  assert.match(productProblems(product({ metadata: null }), "cb").join(), /sold by "nobody"/)
  assert.match(productProblems(product({ handle: "" }), "cb").join(), /no handle/)
  assert.match(productProblems(product({ images: [{ url: "http://example.test/a.jpg" }] }), "cb").join(), /not https/)
  assert.match(productProblems(product({ variants: [] }), "cb").join(), /nothing to choose/)
  assert.match(productProblems(product({}, { calculated_price: null }), "cb").join(), /no price for "4 l"/)
  assert.match(productProblems(product({}, { inventory_quantity: undefined }), "cb").join(), /how many/)
})

test("a tax split must add up to the pesewa and match the basket", () => {
  const taxes = [{ code: "VAT", name: "VAT", amount: 26.88 }, { code: "NHIL", name: "NHIL", amount: 4.48 }, { code: "GETFUND", name: "GETFund", amount: 4.48 }]
  const split = { net: 179.16, tax_total: 35.84, total: 215, taxes }
  assert.deepEqual(taxProblems(split, 215), [])
  assert.deepEqual(taxProblems({ net: 215, tax_total: 0, total: 215, taxes: [] }, 215), [])
  assert.match(taxProblems({ ...split, net: 179.17 }, 215).join(), /do not make 215/)
  assert.match(taxProblems(split, 216).join(), /the basket is 216/)
})

test("many shoppers at once only on this machine", () => {
  assert.equal(mostShoppers("http://localhost:9000"), 100)
  assert.equal(mostShoppers("https://staging.example.test"), 20)
})

test("only a local or staging server may be measured", async () => {
  assert.ok(mayMeasure("http://localhost:9000"))
  assert.ok(mayMeasure("https://medusastaging.example.test"))
  assert.ok(!mayMeasure("https://shop.example.test"))
  assert.ok(!mayMeasure("https://shop.example.test/staging"))
  assert.ok(!mayMeasure("https://shop.staging-example.test"))
  let called = false
  await assert.rejects(measure({ base: "https://shop.example.test", pk: "pk_x", fetchFn: () => { called = true } }), /only a local or staging/)
  assert.equal(called, false)
})

test("the way to the server is not counted as its slowness, and health gets no verdict", () => {
  const rows = report({ "health": [147, 147, 160], "product list, 50": [353, 372, 372], "product page": [500, 600, 600] })
  assert.deepEqual(rows.map((r: { server: number, slow: boolean }) => [r.server, r.slow]), [[13, false], [225, false], [453, true]])
})

test("percentiles use the nearest rank", () => {
  const times = Array.from({ length: 20 }, (_, i) => 20 - i)
  assert.equal(percentile(times, 0.5), 10)
  assert.equal(percentile(times, 0.95), 19)
  assert.equal(percentile([7], 0.95), 7)
})
