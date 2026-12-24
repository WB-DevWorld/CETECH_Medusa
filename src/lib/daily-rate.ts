// The day's dollar-to-cedi rate the Bridge sends from ERPNext (POST /admin/bridge/exchange-rate, CM-036), kept in
// metadata.cetech_rate of the dollar region. Medusa only holds it and shows it: no price and no payment
// uses it. Pure, no Medusa imports, so the tests run it directly.

export const RATE_KEY = "cetech_rate"
export type DailyRate = { from: "usd"; to: "ghs"; rate: string; date: string; valid_until: string; source: string }
export class RateError extends Error {}

/** The fields kept, in order. `valid_until` is the last day the rate may be used; ERPNext decides it. */
const FIELDS = ["from", "to", "rate", "date", "valid_until", "source"] as const

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "")

function day(v: unknown, field: string): string {
  const d = text(v)
  const at = new Date(`${d}T00:00:00Z`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(at.getTime()) || at.toISOString().slice(0, 10) !== d) throw new RateError(`${field} must be a real day, as YYYY-MM-DD.`)
  return d
}

/** Checks and normalises the Bridge's body. `today` is YYYY-MM-DD in Ghana (UTC). */
export function parseRate(body: unknown, today: string): DailyRate {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new RateError("The body must be a JSON object.")
  const b = body as Record<string, unknown>
  const unknown = Object.keys(b).filter((k) => !(FIELDS as readonly string[]).includes(k))
  if (unknown.length) throw new RateError(`Unknown field(s): ${unknown.join(", ")}.`)
  if (text(b.from).toLowerCase() !== "usd" || text(b.to).toLowerCase() !== "ghs") throw new RateError('from must be "usd" and to must be "ghs": the rate is cedis for one dollar.')
  const rate = text(b.rate)
  if (!/^\d{1,6}(\.\d{1,9})?$/.test(rate) || !(Number(rate) > 0)) throw new RateError('rate must be text with a number above 0, such as "12.50".')
  const date = day(b.date, "date")
  if (date > today) throw new RateError(`date may not be after today (${today}).`)
  const valid_until = day(b.valid_until, "valid_until")
  if (valid_until < date) throw new RateError("valid_until may not be before date.")
  const source = text(b.source)
  if (!source || source.length > 140) throw new RateError("source must say where the rate comes from, in 1 to 140 characters.")
  return { from: "usd", to: "ghs", rate, date, valid_until, source }
}

/** Whether a sent rate replaces the one held. An older day never replaces a newer one. */
export function rateChange(held: unknown, next: DailyRate): "same" | "older" | "new" {
  const h = (held ?? {}) as Partial<DailyRate>
  if (typeof h.date === "string" && next.date < h.date) return "older"
  return FIELDS.every((k) => h[k] === next[k]) ? "same" : "new"
}
