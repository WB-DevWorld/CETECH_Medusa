// Ghana's VAT and levies, split the way GRA expects (from 1 Jan 2026): VAT 15%, NHIL 2.5% and
// GETFund 2.5%, each charged on the same net amount, so together 20% of the net. Shelf prices
// arrive from the Commerce Bridge with the tax already in them (tax-inclusive); Medusa takes the
// parts out of the price and never adds them on top. ERPNext is the only source of tax: the Bridge
// sets each company's lines (company-tax-plan.ts). The default below is used only for a product
// whose company the Bridge has not sent lines for yet; it matches ERPNext's Ghana template.
// No Medusa imports here, so the tests can load this file directly.

export const GHANA_TAX = {
  /** The Ghana tax region's default rate. Our tax provider splits it into the parts below. */
  code: "GH-VAT-LEVIES",
  // Codes as ERPNext and the Bridge send them (POST /admin/bridge/tax-lines).
  name: "VAT 15% + NHIL 2.5% + GETFund 2.5%",
  rate: 20,
  parts: [
    { code: "VAT", name: "VAT", rate: 15 },
    { code: "NHIL", name: "NHIL", rate: 2.5 },
    { code: "GETFUND", name: "GETFund", rate: 2.5 },
  ],
} as const

export type RateIn = { id?: string; code?: string | null; name: string; rate?: number | null; metadata?: Record<string, unknown> | null }
export type RateOut = { rate_id?: string; code: string; name: string; rate: number }

/**
 * What one tax rate becomes on a line. A company rate set by the Bridge becomes its lines (none
 * while the company's tax is off). The Ghana default becomes VAT, NHIL and GETFund. All are on the
 * net amount. A 0% rate gives no line; any other rate is passed through as it is.
 */
export function splitRate(r: RateIn): RateOut[] {
  const rate = Number(r.rate ?? 0)
  const held = r.metadata as { enabled?: unknown; lines?: unknown } | null | undefined
  if (held && Array.isArray(held.lines)) {
    if (held.enabled !== true) return []
    const lines = held.lines as { code: string; name: string; rate: number }[]
    // The rate Medusa takes out of the price must equal the lines' sum, or the lines would not add up.
    const sum = Math.round(lines.reduce((s, l) => s + Number(l.rate), 0) * 10000) / 10000
    if (sum !== rate) return rate === 0 ? [] : [{ rate_id: r.id, code: r.code ?? r.name, name: r.name, rate }]
    return lines.map((l) => ({ rate_id: r.id, code: l.code, name: l.name, rate: Number(l.rate) }))
  }
  if (r.code === GHANA_TAX.code && rate === GHANA_TAX.rate) {
    return GHANA_TAX.parts.map((p) => ({ rate_id: r.id, code: p.code, name: p.name, rate: p.rate }))
  }
  if (rate === 0) return []
  return [{ rate_id: r.id, code: r.code ?? r.name, name: r.name, rate }]
}

const cents = (n: number) => Math.round((n + Number.EPSILON) * 100)

type TaxLineIn = { code?: string | null; rate?: number | null; total?: unknown; description?: string | null }
type LineIn = { id?: string; total?: unknown; tax_lines?: TaxLineIn[] | null }

export type TaxSplit = {
  currency_code: string
  /** What the customer pays: Medusa's own total, never recalculated here. */
  total: number
  /** total minus the rounded tax parts, so the lines always add up to the total exactly. */
  net: number
  taxes: { code: string; name: string; rate: number; amount: number }[]
  tax_total: number
  /** The same split for each item and each delivery line, each rounded on its own (see below). */
  items?: LineSplit[]
  shipping_methods?: LineSplit[]
}

export type LineSplit = { id: string; total: number; net: number; taxes: TaxSplit["taxes"]; tax_total: number }

const num = (v: unknown): number => {
  if (v && typeof v === "object" && "numeric" in (v as any)) return Number((v as any).numeric)
  return Number(v ?? 0)
}

/**
 * The split to show a customer (cart, checkout, order, receipt), in cedis rounded to the pesewa.
 * Each part is summed over the items and delivery at full precision, then rounded half up once.
 * The net is the total minus those rounded parts, so net + VAT + NHIL + GETFund = total exactly.
 * Example: 215.00 = 179.16 + 26.88 + 4.48 + 4.48 (see docs/handover/GHANA-TAX.md on the cent).
 */
export function taxSplit(input: { currency_code?: string; total: unknown; items?: LineIn[] | null; shipping_methods?: LineIn[] | null }, perLine = false): TaxSplit {
  const whole = splitOf(input.total, [...(input.items ?? []), ...(input.shipping_methods ?? [])])
  const out: TaxSplit = { currency_code: String(input.currency_code ?? "ghs"), ...whole }
  if (perLine) {
    // Each line rounded on its own, for a per-line display. Lines can differ from the
    // order's figures by a pesewa; the order's figures are the ones that count.
    out.items = (input.items ?? []).map((l) => ({ id: String(l.id ?? ""), ...splitOf(l.total, [l]) }))
    out.shipping_methods = (input.shipping_methods ?? []).map((l) => ({ id: String(l.id ?? ""), ...splitOf(l.total, [l]) }))
  }
  return out
}

function splitOf(total: unknown, lines: LineIn[]): Omit<TaxSplit, "currency_code" | "items" | "shipping_methods"> {
  const sums = new Map<string, { name: string; rate: number; amount: number }>()
  for (const line of lines) {
    for (const t of line.tax_lines ?? []) {
      const code = t.code ?? "tax"
      const known = GHANA_TAX.parts.find((p) => p.code === code)
      const entry = sums.get(code) ?? { name: known?.name || t.description || code, rate: Number(t.rate ?? 0), amount: 0 }
      entry.amount += num(t.total)
      sums.set(code, entry)
    }
  }
  // VAT, NHIL, GETFund first (as on GRA's invoices), then any other line, larger rate first.
  const order = GHANA_TAX.parts.map((p) => p.code as string)
  const rank = (code: string) => (order.includes(code) ? order.indexOf(code) : 99)
  const taxes = [...sums.entries()]
    .sort(([a, x], [b, y]) => rank(a) - rank(b) || y.rate - x.rate || a.localeCompare(b))
    .map(([code, e]) => ({ code, name: e.name, rate: e.rate, amount: cents(e.amount) / 100 }))
  const totalCents = cents(num(total))
  const taxCents = taxes.reduce((s, t) => s + cents(t.amount), 0)
  return {
    total: totalCents / 100,
    net: (totalCents - taxCents) / 100,
    taxes,
    tax_total: taxCents / 100,
  }
}

/** The parts of a tax-inclusive price, at full precision (what Medusa itself works out). */
export function inclusiveParts(price: number, rates: number[] = GHANA_TAX.parts.map((p) => p.rate)) {
  const net = price / (1 + rates.reduce((s, r) => s + r, 0) / 100)
  return { net, taxes: rates.map((r) => (net * r) / 100) }
}
