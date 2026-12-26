// The day a next-day or same-day delivery arrives, and which of these choices a shop is offered now
// (CM-060). The hour never decides whether somebody can buy: it changes only the choices shown and the
// day promised. The Commerce Bridge counts by the same rules (medusa/promise.py). Pure: no Medusa imports.
import type { ClosedDay } from "./delivery-holidays"

/** The rules as a shop reads them in `metadata.cetech_delivery` (issue 285 of cetech-woocommerce-delivery-engine). */
export type DeliveryTerms = {
  /** "HH:MM". Same-day: paid before it, it goes today. Next-day: paid by it (that whole minute counts), it goes tomorrow. */
  order_by: string
  /** The same hour when the delivery is free for the basket. Only same-day has another one. */
  free_before?: string
  counted_from: "payment"
  closed_weekdays: string[]
  timezone: string
}

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]
const USUAL = { counted_from: "payment", closed_weekdays: ["sunday"], timezone: "Africa/Accra" } as const
/** The owner's rules of 23 December 2026, also told in the descriptions in src/scripts/ghana.ts; a test compares the two. */
export const USUAL_TERMS: Record<"same" | "next", DeliveryTerms> = {
  same: { order_by: "15:00", free_before: "13:00", ...USUAL, closed_weekdays: [...USUAL.closed_weekdays] },
  next: { order_by: "17:00", ...USUAL, closed_weekdays: [...USUAL.closed_weekdays] },
}

const partsOf = (code: string | null | undefined) => code?.match(/^(.+)-delivery-(next|same)-day$/)
const kindOf = (code: string | null | undefined) => partsOf(code)?.[2] as "next" | "same" | undefined
const companyOf = (code: string | null | undefined) => partsOf(code)?.[1]
const isTime = (value: unknown): value is string => typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
const isZone = (value: unknown): value is string => {
  if (typeof value !== "string" || !value) return false
  try { return !!new Intl.DateTimeFormat("en", { timeZone: value }) } catch { return false }
}

/** The rules of one choice: what is written on the choice itself, and the usual value for what is missing or can't be read. */
export function termsOf(code: string | null | undefined, metadata: unknown): DeliveryTerms | undefined {
  const kind = kindOf(code)
  if (!kind) return undefined
  const own = ((metadata as { cetech_delivery?: unknown } | null | undefined)?.cetech_delivery ?? {}) as Record<string, unknown>
  const usual = USUAL_TERMS[kind]
  const free = isTime(own.free_before) ? own.free_before : usual.free_before
  const weekdays = own.closed_weekdays
  return {
    order_by: isTime(own.order_by) ? own.order_by : usual.order_by,
    ...(free ? { free_before: free } : {}),
    counted_from: usual.counted_from,
    closed_weekdays: Array.isArray(weekdays) && weekdays.every((d) => WEEKDAYS.includes(d)) ? weekdays : [...usual.closed_weekdays],
    timezone: isZone(own.timezone) ? own.timezone : usual.timezone,
  }
}

/** The date and the time of day at `now` on the clock of `timezone`, as "2027-01-01" and "15:00:00". */
function clock(now: Date, timezone: string) {
  const [date, time] = new Intl.DateTimeFormat("sv-SE", { timeZone: timezone, dateStyle: "short", timeStyle: "medium" }).format(now).split(" ")
  return { date, time }
}
const later = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)

export type Arrival = { day: string; today: boolean }

/** The day a delivery paid at `now` arrives. Undefined when no day in the coming month has delivery. */
export function dayIfPaid(code: string | null | undefined, terms: DeliveryTerms, closed: ClosedDay[], free: boolean, now = new Date()): Arrival | undefined {
  const kind = kindOf(code)
  if (!kind) return undefined
  const { date, time } = clock(now, terms.timezone)
  const shut = new Set(closed.map((d) => d.date))
  const goes = (day: string) => !shut.has(day) && !terms.closed_weekdays.includes(WEEKDAYS[new Date(`${day}T00:00:00Z`).getUTCDay()])
  const hour = (free && terms.free_before) || terms.order_by
  const minute = time.slice(0, 5)
  let day = kind === "same" ? later(date, minute < hour ? 0 : 1) : later(date, minute <= hour ? 1 : 2)
  for (let tries = 0; tries < 31; tries++, day = later(day, 1)) if (goes(day)) return { day, today: day === date }
  return undefined
}

type Choice = { id: string; amount?: unknown; calculated_price?: { calculated_amount?: unknown } | null; metadata?: unknown }
export type Facts = { code: string; metadata?: unknown; closed?: ClosedDay[] }

/**
 * The delivery choices as a shop gets them: each next-day and same-day choice says its rules, its days
 * without delivery and `day_if_paid_now`. Same-day is left out while it can't arrive today (the owner's
 * rule of 26 December: show only what is really available), but only where the same company's next-day
 * is offered too, so that a customer is never left without a choice.
 */
export function choicesNow<T extends Choice>(options: T[], facts: Map<string, Facts>, now = new Date()): T[] {
  const nextDay = new Set(options.flatMap((o) => { const code = facts.get(o.id)?.code; return kindOf(code) === "next" ? [companyOf(code)] : [] }))
  return options.flatMap((option) => {
    const known = facts.get(option.id)
    const terms = known && termsOf(known.code, known.metadata)
    if (!known || !terms) return [option]
    const amount = option.amount ?? option.calculated_price?.calculated_amount
    const promise = dayIfPaid(known.code, terms, known.closed ?? [], amount !== undefined && amount !== null && Number(amount) === 0, now)
    if (kindOf(known.code) === "same" && !promise?.today && nextDay.has(companyOf(known.code))) return []
    return [{ ...option, metadata: withTerms(option.metadata, { ...terms, ...(known.closed ? { closed: known.closed } : {}), ...(promise ? { day_if_paid_now: promise.day } : {}) }) }]
  })
}

/** Metadata with these values in `cetech_delivery` and everything else kept. */
export function withTerms(metadata: unknown, values: Partial<DeliveryTerms> & { closed?: ClosedDay[]; day_if_paid_now?: string }): Record<string, unknown> {
  const had = (metadata && typeof metadata === "object" ? metadata : {}) as Record<string, unknown>
  const own = had.cetech_delivery && typeof had.cetech_delivery === "object" ? (had.cetech_delivery as object) : {}
  return { ...had, cetech_delivery: { ...own, ...values } }
}
