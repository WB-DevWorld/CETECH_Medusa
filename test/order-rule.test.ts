import { test } from "node:test"
import assert from "node:assert/strict"
import { orderRule, wrongAmount, type RuleVariant } from "../src/lib/order-rule.ts"

const tiles = (rule: unknown): RuleVariant => ({ id: "v", title: "One", product: { title: "Tile" }, metadata: { cetech_order_rule: rule } })

test("no rule, 0, or a value that is no whole number sets nothing", () => {
  for (const rule of [undefined, null, {}, { min: 0, step: 0 }, { min: "x", step: 1.5 }, { min: -3 }, "10"]) {
    assert.deepEqual(orderRule(tiles(rule)), { min: 1, step: 1 })
  }
})

test("the smallest amount is one that the step divides", () => {
  assert.deepEqual(orderRule(tiles({ min: 10, step: 4 })), { min: 12, step: 4 })
  assert.deepEqual(orderRule(tiles({ min: "10" })), { min: 10, step: 1 })
  assert.deepEqual(orderRule(tiles({ step: 12 })), { min: 12, step: 12 })
})

test("a variant's lines are added up, and the refusal has a fixed code and plain words", () => {
  const v = tiles({ min: 10, step: 5 })
  assert.deepEqual(wrongAmount([{ variant_id: "v", quantity: 5 }], [v]), { code: "below_minimum", message: '"Tile" is sold from 10. Your basket has 5.' })
  assert.equal(wrongAmount([{ variant_id: "v", quantity: 5 }, { variant_id: "v", quantity: 5 }], [v]), null)
  assert.deepEqual(wrongAmount([{ variant_id: "v", quantity: 12 }], [v]), { code: "wrong_step", message: '"Tile" is sold in steps of 5. Choose 10 or 15 instead of 12.' })
  assert.equal(wrongAmount([{ variant_id: "v", quantity: 0 }], [v]), null)
})
