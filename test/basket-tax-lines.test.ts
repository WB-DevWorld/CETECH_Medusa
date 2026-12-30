import assert from "node:assert/strict"
import { createRequire } from "node:module"
import { dirname, join } from "node:path"
import { test } from "node:test"
import { createMedusaContainer } from "@medusajs/framework/utils"
import { createStep, createWorkflow, StepResponse } from "@medusajs/framework/workflows-sdk"

// Medusa doesn't export this step, so the patched file itself is loaded.
const from = createRequire(createRequire(import.meta.url).resolve("@medusajs/medusa"))
const { upsertTaxLinesForItemsStep } = from(join(dirname(from.resolve("@medusajs/core-flows")), "cart/steps/upsert-tax-lines-for-items.js"))

// Our patch to Medusa (patches/@medusajs__core-flows): an item with VAT, NHIL and GETFund keeps the three
// when it is changed, and an undone change gives the same three back. Fails without the patch.
type Line = { id: string; item_id: string; code: string; rate: number; gone?: boolean }

function basket(lines: Line[]) {
  let made = 0
  const live = () => lines.filter((l) => !l.gone)
  const mark = (gone: boolean) => async (ids: string[]) => { for (const l of lines) if (ids.includes(l.id)) l.gone = gone }
  const cart = {
    listShippingMethodTaxLines: async () => [],
    listLineItemTaxLines: async ({ item_id }: { item_id: string[] }) => live().filter((l) => item_id.includes(l.item_id)).map((l) => ({ ...l })),
    softDeleteLineItemTaxLines: mark(true),
    restoreLineItemTaxLines: mark(false),
    upsertLineItemTaxLines: async (given: Partial<Line>[]) => given.map((g) => {
      const known = lines.find((l) => l.id === g.id)
      if (known) return { ...Object.assign(known, g) }
      const line = { ...g, id: `new-${++made}` } as Line
      lines.push(line)
      return { ...line }
    }),
  }
  const container = createMedusaContainer()
  container.register("cart", { resolve: () => cart } as never)
  return { live, container }
}
const failStep = createStep("test-tax-fail", async ({ fail }: { fail: boolean }) => {
  if (fail) throw new Error("a later step failed")
  return new StepResponse(null)
})
const change = createWorkflow("test-basket-tax-lines", (input: { codes: string[]; fail: boolean } & Record<string, any>) => {
  upsertTaxLinesForItemsStep(input)
  failStep(input)
})
const RATES: Record<string, number> = { VAT: 15, NHIL: 2.5, GETFUND: 2.5 }
const run = (b: ReturnType<typeof basket>, codes: string[], fail = false) => change(b.container).run({
  throwOnError: false,
  input: { codes, fail, cart: { id: "cart" }, shipping_tax_lines: [], item_tax_lines: codes.map((code) => ({ code, rate: RATES[code], name: code, line_item_id: "a" })) } as never,
})
const rows = (codes: string[], item_id = "a") => codes.map((code, i): Line => ({ id: `${item_id}${i}`, item_id, code, rate: RATES[code] }))
const seen = (b: ReturnType<typeof basket>, item = "a") => b.live().filter((l) => l.item_id === item).map((l) => `${l.code} ${l.rate}`).sort()
const THREE = ["GETFUND 2.5", "NHIL 2.5", "VAT 15"]

test("an item keeps its three taxes, whatever order they are stored in", async () => {
  for (const order of [["VAT", "NHIL", "GETFUND"], ["NHIL", "GETFUND", "VAT"], ["GETFUND", "VAT", "NHIL"]]) {
    const b = basket([...rows(order), ...rows(["VAT"], "other")])
    assert.deepEqual((await run(b, ["VAT", "NHIL", "GETFUND"])).errors, [])
    assert.deepEqual(seen(b), THREE)
    assert.deepEqual(seen(b, "other"), ["VAT 15"])
  }
})

test("a basket that was already wrong is put right by the next change", async () => {
  const b = basket(rows(["GETFUND", "GETFUND", "NHIL"]))
  assert.deepEqual((await run(b, ["VAT", "NHIL", "GETFUND"])).errors, [])
  assert.deepEqual(seen(b), THREE)
})

test("an undone change gives the same tax lines back, once", async () => {
  for (const before of [["VAT", "NHIL", "GETFUND"], ["GETFUND", "GETFUND", "NHIL"], []]) {
    const b = basket(rows(before)), was = b.live().map((l) => l.id).sort(), saw = seen(b)
    const { errors } = await run(b, ["VAT", "NHIL", "GETFUND"], true)
    assert.deepEqual(errors.map((e) => e.action), ["test-tax-fail"])
    assert.deepEqual(b.live().map((l) => l.id).sort(), was)
    assert.deepEqual(seen(b), saw)
  }
})
