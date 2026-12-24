import { test } from "node:test"
import assert from "node:assert/strict"
import { askedFor, MOST, periodOf, soldAnswer, soldSql } from "../src/lib/sold-count.ts"

test("a question names products, or none for the best sellers", () => {
  assert.equal(askedFor(undefined), null)
  assert.deepEqual(askedFor("prod_1, prod_2,prod_1"), ["prod_1", "prod_2"])
  for (const wrong of ["", ",", "variant_1", "prod_1;drop", ["prod_1", "prod_2"], Array.from({ length: MOST + 1 }, (_, i) => `prod_${i}`).join(",")]) {
    assert.equal(askedFor(wrong), undefined, String(wrong).slice(0, 30))
  }
})

test("a product that never sold is 0, not missing", () => {
  const all = [{ product_id: "prod_2", units: 7 }, { product_id: "prod_1", units: 3 }]
  assert.deepEqual(soldAnswer(all, ["prod_1", "prod_9"]), [{ product_id: "prod_1", units: 3 }, { product_id: "prod_9", units: 0 }])
  assert.deepEqual(soldAnswer(all, null), all)
})

test("only the periods on the list reach the query", () => {
  assert.equal(periodOf(undefined), null)
  assert.equal(periodOf("30"), 30)
  for (const wrong of ["", "31", "30 days'; drop", 30, ["30"]]) assert.equal(periodOf(wrong), undefined, String(wrong))
  assert.match(soldSql(30), /interval '30 days'/)
  assert.ok(!soldSql(null).includes("interval"))
})
