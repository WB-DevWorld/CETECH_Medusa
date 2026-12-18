// The tax lines the Commerce Bridge sets for each company from ERPNext (POST /admin/bridge/tax-lines).
// ERPNext is the only source of tax: Medusa keeps no switch and no rates of its own for a company,
// only what the Bridge last sent. Each company's lines live on one tax rate in the Ghana tax region,
// coded GH-CO-<company>, whose rules name that company's products and delivery options, so Medusa
// picks it over the region default for exactly those lines. Our tax provider turns it into the lines.
// No Medusa imports here, so the tests load this file directly.

export const COMPANY_RATE_PREFIX = "GH-CO-"
export const companyRateCode = (company: string) => `${COMPANY_RATE_PREFIX}${company}`
export const companyOfRateCode = (code: string | null | undefined) =>
  code?.startsWith(COMPANY_RATE_PREFIX) ? code.slice(COMPANY_RATE_PREFIX.length) : null

export type TaxLine = { code: string; name: string; rate: number }
export type TaxLinesBody = {
  company: string
  enabled: boolean
  included_in_price: true
  lines: TaxLine[]
  source: Record<string, string> | null
}

export class TaxLinesError extends Error {}

const COMPANY = /^[a-z0-9][a-z0-9_-]{0,39}$/
const CODE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/

/** Checks and normalises the Bridge's body. Throws TaxLinesError with a plain message. */
export function parseTaxLines(body: unknown, knownCompanies: string[]): TaxLinesBody {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new TaxLinesError("The body must be a JSON object.")
  const b = body as Record<string, unknown>
  const allowed = ["company", "enabled", "included_in_price", "lines", "source"]
  const unknown = Object.keys(b).filter((k) => !allowed.includes(k))
  if (unknown.length) throw new TaxLinesError(`Unknown field(s): ${unknown.join(", ")}.`)

  const company = typeof b.company === "string" ? b.company.trim().toLowerCase() : ""
  if (!COMPANY.test(company)) throw new TaxLinesError("company must be the company's short word, such as cetech or cb.")
  if (!knownCompanies.includes(company)) throw new TaxLinesError(`company "${company}" is not in the store's channel_companies (${knownCompanies.join(", ") || "none"}).`)
  if (typeof b.enabled !== "boolean") throw new TaxLinesError("enabled must be true or false.")
  if (b.included_in_price !== true) throw new TaxLinesError("included_in_price must be true: Medusa holds every price with the tax in it.")
  if (!Array.isArray(b.lines)) throw new TaxLinesError("lines must be a list (it may be empty only when enabled is false).")
  if (b.lines.length > 10) throw new TaxLinesError("lines may hold at most 10 lines.")

  const lines: TaxLine[] = b.lines.map((l, i) => {
    const line = (l ?? {}) as Record<string, unknown>
    const code = typeof line.code === "string" ? line.code.trim().toUpperCase() : ""
    const name = typeof line.name === "string" ? line.name.trim() : ""
    const rate = line.rate
    if (!CODE.test(code)) throw new TaxLinesError(`lines[${i}].code must be 1 to 32 letters, digits, - or _.`)
    if (!name || name.length > 60) throw new TaxLinesError(`lines[${i}].name must be 1 to 60 characters.`)
    if (typeof rate !== "number" || !Number.isFinite(rate) || rate <= 0 || rate > 100) throw new TaxLinesError(`lines[${i}].rate must be a percentage above 0 and at most 100.`)
    if (Math.round(rate * 10000) !== rate * 10000) throw new TaxLinesError(`lines[${i}].rate may have at most 4 decimal places.`)
    return { code, name, rate }
  })
  const codes = lines.map((l) => l.code)
  const twice = codes.filter((c, i) => codes.indexOf(c) !== i)
  if (twice.length) throw new TaxLinesError(`Each line code once only: ${[...new Set(twice)].join(", ")} twice.`)
  if (b.enabled && !lines.length) throw new TaxLinesError("With enabled true, send at least one line.")

  let source: Record<string, string> | null = null
  if (b.source !== undefined && b.source !== null) {
    if (typeof b.source !== "object" || Array.isArray(b.source)) throw new TaxLinesError("source must be an object of short texts.")
    source = {}
    for (const [k, v] of Object.entries(b.source as Record<string, unknown>)) {
      if (typeof v !== "string" || v.length > 140 || k.length > 40) throw new TaxLinesError("source must be an object of short texts (keys up to 40, values up to 140 characters).")
      source[k] = v
    }
  }
  return { company, enabled: b.enabled, included_in_price: true, lines, source }
}

/** The total rate Medusa uses to take the tax out of the price: the sum of the lines, or 0 when off. */
export const totalRate = (b: Pick<TaxLinesBody, "enabled" | "lines">) =>
  b.enabled ? Math.round(b.lines.reduce((s, l) => s + l.rate, 0) * 10000) / 10000 : 0

/** What a company rate's metadata holds; compared to tell whether a send changes anything. */
export const storedOf = (b: TaxLinesBody) => ({ company: b.company, enabled: b.enabled, included_in_price: true, lines: b.lines, source: b.source })
// Postgres keeps JSON with its keys in its own order, so both sides are compared with sorted keys.
const canonical = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(canonical)
    : v && typeof v === "object" ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, canonical((v as any)[k])]))
    : v
export const sameStored = (a: unknown, b: ReturnType<typeof storedOf>) => {
  const x = (a ?? {}) as Record<string, unknown>
  const held = { company: x.company, enabled: x.enabled, included_in_price: x.included_in_price, lines: x.lines, source: x.source ?? null }
  return JSON.stringify(canonical(held)) === JSON.stringify(canonical(b))
}

export type Rule = { id: string; reference: string; reference_id: string }
export type Wanted = { reference: "product" | "shipping_option"; reference_id: string }

/** Rules to add and rule ids to remove so a company rate covers exactly `wanted`. */
export function planRules(current: Rule[], wanted: Wanted[]) {
  const key = (r: { reference: string; reference_id: string }) => `${r.reference}:${r.reference_id}`
  const want = new Map(wanted.map((w) => [key(w), w]))
  const have = new Map(current.map((r) => [key(r), r]))
  return {
    add: [...want.entries()].filter(([k]) => !have.has(k)).map(([, w]) => w),
    remove: [...have.entries()].filter(([k]) => !want.has(k)).map(([, r]) => r.id),
  }
}

export const companyOf = (metadata: unknown): string | null => {
  const c = (metadata as Record<string, unknown> | null | undefined)?.company
  return typeof c === "string" && c.trim() ? c.trim().toLowerCase() : null
}
