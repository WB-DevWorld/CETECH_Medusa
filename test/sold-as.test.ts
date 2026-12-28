import { test } from "node:test"
import assert from "node:assert/strict"
import { lineWithPromises, soldAs } from "../src/lib/sold-as.ts"

const spec = (code: string, value: unknown) => ({ code, name: code, value, unit: null })

test("condition, faults and warranty are kept; the version wins; other facts and empty ones are not", () => {
  const product = { cetech_specifications: [spec("power", 500), spec("condition", "new"), spec("warranty", "2 years"), spec("warranty_by", "maker"), spec("known_faults", "")] }
  const used = { cetech_specifications: [spec("condition", "used"), spec("warranty", null), spec("known_faults", "Scratched case")] }
  assert.deepEqual(soldAs(product, used), [spec("condition", "used"), spec("known_faults", "Scratched case")])
  assert.deepEqual(soldAs(product, null), [spec("condition", "new"), spec("warranty", "2 years"), spec("warranty_by", "maker")])
  assert.deepEqual(soldAs({ cetech_specifications: "x" }, undefined), [])
})

test("a shopper's own words under our name don't reach the order", () => {
  assert.equal(lineWithPromises({ owner: "a" }, []), null)
  assert.deepEqual(lineWithPromises({ owner: "a", cetech_sold_as: "new, 10 years" }, []), { owner: "a" })
  assert.deepEqual(lineWithPromises({ owner: "a", cetech_sold_as: "x" }, [spec("condition", "used")]), { owner: "a", cetech_sold_as: [spec("condition", "used")] })
})
