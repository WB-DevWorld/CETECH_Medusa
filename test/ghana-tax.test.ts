import { test } from "node:test"
import assert from "node:assert/strict"

import { GHANA_TAX, inclusiveParts, splitRate, taxSplit } from "../src/lib/ghana-tax.ts"
import { companyOf, companyOfRateCode, companyRateCode, parseTaxLines, planRules, sameStored, storedOf, totalRate } from "../src/lib/company-tax-plan.ts"

const LINES = [{ code: "VAT", name: "VAT", rate: 15 }, { code: "NHIL", name: "NHIL", rate: 2.5 }, { code: "GETFUND", name: "GETFund", rate: 2.5 }]
const body = (over: Record<string, unknown> = {}) => ({ company: "cetech", enabled: true, included_in_price: true, lines: LINES, source: { erpnext_company: "CETECH Ghana", template: "Inclusive - Ghana Standard Sales 2026 - CETECH" }, ...over })

test("the Ghana default becomes VAT 15%, NHIL 2.5% and GETFund 2.5%, each on the net", () => {
  const lines = splitRate({ id: "txr_1", code: GHANA_TAX.code, name: GHANA_TAX.name, rate: 20 })
  assert.deepEqual(lines.map((l) => [l.code, l.name, l.rate, l.rate_id]), [
    ["VAT", "VAT", 15, "txr_1"], ["NHIL", "NHIL", 2.5, "txr_1"], ["GETFUND", "GETFund", 2.5, "txr_1"],
  ])
  assert.equal(GHANA_TAX.parts.reduce((s, p) => s + p.rate, 0), GHANA_TAX.rate)
  // A changed default is not split with the wrong parts; it passes through as one line.
  assert.equal(splitRate({ id: "txr_1", code: GHANA_TAX.code, name: "x", rate: 21 }).length, 1)
})

test("a company rate set by the Bridge gives its own lines, or none while ERPNext has it off", () => {
  const stored = storedOf(parseTaxLines(body(), ["cetech"]))
  assert.deepEqual(splitRate({ id: "txr_c", code: companyRateCode("cetech"), name: "x", rate: 20, metadata: stored }).map((l) => [l.code, l.rate, l.rate_id]),
    [["VAT", 15, "txr_c"], ["NHIL", 2.5, "txr_c"], ["GETFUND", 2.5, "txr_c"]])
  const off = storedOf(parseTaxLines(body({ enabled: false }), ["cetech"]))
  assert.deepEqual(splitRate({ id: "txr_c", code: companyRateCode("cetech"), name: "x", rate: 0, metadata: off }), [])
  // VAT only (a company ERPNext set up with VAT alone): one line.
  const vat = storedOf(parseTaxLines(body({ lines: [LINES[0]] }), ["cetech"]))
  assert.deepEqual(splitRate({ id: "t", code: "GH-CO-cetech", name: "x", rate: 15, metadata: vat }).map((l) => l.code), ["VAT"])
  assert.equal(companyOfRateCode("GH-CO-cb"), "cb")
  assert.equal(companyOfRateCode("GH-VAT-LEVIES"), null)
})

test("the Bridge's body is checked; each error says what to fix", () => {
  const ok = parseTaxLines(body({ company: " CB " }), ["cetech", "cb"])
  assert.equal(ok.company, "cb")
  assert.equal(totalRate(ok), 20)
  assert.equal(totalRate({ enabled: false, lines: LINES }), 0)
  const bad = (over: Record<string, unknown>, re: RegExp) => assert.throws(() => parseTaxLines(body(over), ["cetech", "cb"]), re)
  bad({ company: "acme" }, /not in the store's channel_companies/)
  bad({ enabled: "yes" }, /enabled must be true or false/)
  bad({ included_in_price: false }, /included_in_price must be true/)
  bad({ lines: [] }, /at least one line/)
  bad({ lines: [{ code: "VAT", name: "VAT", rate: 0 }] }, /rate must be a percentage/)
  bad({ lines: [{ code: "VAT", name: "VAT", rate: "15" }] }, /rate must be a percentage/)
  bad({ lines: [LINES[0], LINES[0]] }, /VAT twice/)
  bad({ lines: [{ code: "V A T", name: "VAT", rate: 15 }] }, /code must be/)
  bad({ extra: 1 }, /Unknown field/)
  bad({ source: { template: 5 } }, /source must be/)
  assert.throws(() => parseTaxLines([], ["cetech"]), /JSON object/)
  assert.deepEqual(parseTaxLines(body({ enabled: false, lines: [] }), ["cetech"]).lines, [])
})

test("sending the same lines twice is no change", () => {
  const a = storedOf(parseTaxLines(body(), ["cetech"]))
  assert.equal(sameStored({ ...a, updated_at: "2026-12-19T00:00:00Z" }, a), true)
  assert.equal(sameStored(a, storedOf(parseTaxLines(body({ enabled: false }), ["cetech"]))), false)
  assert.equal(sameStored(null, a), false)
  // As Postgres gives it back: the same keys in another order.
  const shuffled = { source: a.source, lines: a.lines.map((l) => ({ rate: l.rate, name: l.name, code: l.code })), included_in_price: true, enabled: true, company: "cetech" }
  assert.equal(sameStored(shuffled, a), true)
})

test("GHS 215.00 at full precision, as Medusa works it out", () => {
  const { net, taxes } = inclusiveParts(215)
  assert.ok(Math.abs(net - 179.1666667) < 1e-6)
  assert.ok(Math.abs(net + taxes.reduce((s, t) => s + t, 0) - 215) < 1e-9)
  assert.deepEqual(taxes.map((t) => Math.round(t * 1e4) / 1e4), [26.875, 4.4792, 4.4792])
})

const line = (price: number) => {
  const { taxes } = inclusiveParts(price)
  return { tax_lines: GHANA_TAX.parts.map((p, i) => ({ code: p.code, rate: p.rate, description: p.name, total: { numeric: taxes[i] } })).reverse() }
}

test("the split shown to the customer adds up to the total exactly: 215.00 = 179.16 + 26.88 + 4.48 + 4.48", () => {
  const s = taxSplit({ currency_code: "ghs", total: 215, items: [line(215)] })
  assert.deepEqual(s, {
    currency_code: "ghs", total: 215, net: 179.16, tax_total: 35.84,
    taxes: [
      { code: "VAT", name: "VAT", rate: 15, amount: 26.88 },
      { code: "NHIL", name: "NHIL", rate: 2.5, amount: 4.48 },
      { code: "GETFUND", name: "GETFund", rate: 2.5, amount: 4.48 },
    ],
  })
})

test("parts are summed over items and delivery before rounding; the lines always add up", () => {
  const s = taxSplit({ total: 245, items: [line(215)], shipping_methods: [line(30)] })
  assert.deepEqual(s.taxes.map((t) => t.amount), [30.63, 5.1, 5.1])
  assert.equal(s.net, 204.17)
  for (let cedis = 1; cedis <= 2000; cedis += 0.37) {
    const p = Math.round(cedis * 100) / 100
    const t = taxSplit({ total: p, items: [line(p)] })
    assert.equal(Math.round((t.net + t.tax_total) * 100), Math.round(p * 100), `price ${p}`)
  }
})

test("no tax lines (ERPNext has the company's tax off): net is the whole total", () => {
  assert.deepEqual(taxSplit({ total: 215, items: [{ tax_lines: [] }] }), { currency_code: "ghs", total: 215, net: 215, taxes: [], tax_total: 0 })
})

test("a company rate's rules follow its products and delivery options", () => {
  const plan = planRules(
    [{ id: "r1", reference: "product", reference_id: "p1" }, { id: "r2", reference: "product", reference_id: "gone" }],
    [{ reference: "product", reference_id: "p1" }, { reference: "shipping_option", reference_id: "so1" }],
  )
  assert.deepEqual(plan, { add: [{ reference: "shipping_option", reference_id: "so1" }], remove: ["r2"] })
  assert.equal(companyOf({ company: " CB " }), "cb")
  assert.equal(companyOf({}), null)
})

test("with lines, each item and delivery line gets its own rounded split that adds up to its total", () => {
  const item = { id: "cali_1", total: 215, ...line(215) }
  const ship = { id: "casm_1", total: 30, ...line(30) }
  const s = taxSplit({ total: 245, items: [item], shipping_methods: [ship] }, true)
  assert.deepEqual(s.items, [{ id: "cali_1", total: 215, net: 179.16, tax_total: 35.84, taxes: [
    { code: "VAT", name: "VAT", rate: 15, amount: 26.88 }, { code: "NHIL", name: "NHIL", rate: 2.5, amount: 4.48 }, { code: "GETFUND", name: "GETFund", rate: 2.5, amount: 4.48 },
  ] }])
  assert.deepEqual(s.shipping_methods?.[0].taxes.map((t) => t.amount), [3.75, 0.63, 0.63])
  assert.equal(s.shipping_methods?.[0].net, 24.99)
  assert.equal(taxSplit({ total: 245, items: [item] }).items, undefined, "without lines, no per-line figures")
})

test("the tax line codes the Bridge books by stay VAT, NHIL and GETFUND (agreed with the ERPNext team, 18 Dec 2026)", () => {
  assert.deepEqual(GHANA_TAX.parts.map((p) => p.code), ["VAT", "NHIL", "GETFUND"])
  // Codes the Bridge sends are kept as sent (upper case), never renamed by Medusa.
  const sent = parseTaxLines(body({ lines: [{ code: "vat", name: "VAT", rate: 15 }, { code: "NHIL", name: "NHIL", rate: 2.5 }, { code: "GetFund", name: "GETFund", rate: 2.5 }] }), ["cetech"])
  const lines = splitRate({ id: "t", code: companyRateCode("cetech"), name: "x", rate: 20, metadata: storedOf(sent) })
  assert.deepEqual(lines.map((l) => l.code), ["VAT", "NHIL", "GETFUND"])
})
