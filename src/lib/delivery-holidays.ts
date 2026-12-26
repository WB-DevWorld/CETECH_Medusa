// The days without delivery that a selling company's staff keep in Admin, Settings > Delivery holidays
// (CM-048; the teams' specification: cetech-woocommerce-delivery-engine issue 285). Shops read them on
// the delivery choices, and the Commerce Bridge on the order. Pure: no Medusa imports, so tests run it.

/** One entry. `deliveries` null means nobody has chosen yet, which counts as no. */
export type Holiday = { date: string; name: string; deliveries: boolean | null }
export type ClosedDay = { date: string; name: string }

export const DAYS_AHEAD = 30
const MAX_ENTRIES = 200

const DATE = /^\d{4}-\d{2}-\d{2}$/
/** A real calendar day, so 2027-02-30 is refused. */
export function isDay(value: unknown): value is string {
  if (typeof value !== "string" || !DATE.test(value)) return false
  const time = Date.parse(`${value}T00:00:00Z`)
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value
}

/** Today in Ghana, which is on UTC all year. */
export const today = (now = new Date()) => now.toISOString().slice(0, 10)

/** What the page sent, checked. Throws a sentence for the person who typed it. */
export function readHoliday(body: unknown): Holiday {
  const { date, name, deliveries } = (body ?? {}) as Record<string, unknown>
  if (!isDay(date)) throw new Error("Give a date, for example 2027-01-01.")
  const title = typeof name === "string" ? name.replace(/\s+/g, " ").trim() : ""
  if (!title || title.length > 80) throw new Error("Give the holiday a name of at most 80 characters.")
  if (deliveries !== true && deliveries !== false && deliveries !== null && deliveries !== undefined) throw new Error("Say yes or no for deliveries, or leave it open.")
  return { date, name: title, deliveries: deliveries ?? null }
}

/** What is stored, without anything that is not a holiday, sorted by date. */
export function holidaysOf(metadata: unknown): Holiday[] {
  const list = (metadata as { delivery_holidays?: unknown } | null | undefined)?.delivery_holidays
  if (!Array.isArray(list)) return []
  return list.flatMap((row) => { try { return [readHoliday(row)] } catch { return [] } }).sort((a, b) => a.date.localeCompare(b.date))
}

/** The list with one entry added, or changed: `was` is the entry's date before the change. */
export function withHoliday(list: Holiday[], entry: Holiday, was?: string): Holiday[] {
  if (entry.date !== was && list.some((h) => h.date === entry.date)) throw new Error(`There is already a holiday on ${entry.date}.`)
  const rest = list.filter((h) => h.date !== was && h.date !== entry.date)
  if (rest.length >= MAX_ENTRIES) throw new Error(`The list is full (${MAX_ENTRIES}). Remove old holidays first.`)
  return [...rest, entry].sort((a, b) => a.date.localeCompare(b.date))
}

/** The coming days without delivery, `from` included. Sundays are not in it: no shop delivers then anyway. */
export function closedDays(list: Holiday[], from = today(), days = DAYS_AHEAD): ClosedDay[] {
  const last = new Date(Date.parse(`${from}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
  return list
    .filter((h) => h.deliveries !== true && h.date >= from && h.date <= last && new Date(`${h.date}T00:00:00Z`).getUTCDay() !== 0)
    .map(({ date, name }) => ({ date, name }))
}

/** The company of a choice that promises a day ("cb" of "cb-delivery-next-day"); bus and pickup promise none. */
export function companyPromisingDay(code: string | null | undefined): string | undefined {
  return code?.match(/^(.+)-delivery-(?:next|same)-day$/)?.[1]
}

/** Metadata with `cetech_delivery.closed` set and everything else kept. */
export function withClosed(metadata: unknown, closed: ClosedDay[]): Record<string, unknown> {
  const had = (metadata && typeof metadata === "object" ? metadata : {}) as Record<string, unknown>
  const terms = had.cetech_delivery && typeof had.cetech_delivery === "object" ? (had.cetech_delivery as object) : {}
  return { ...had, cetech_delivery: { ...terms, closed } }
}

/** Closed days are help, not a condition: a shopper or a paid order waits at most this long for them. */
export function inTime<T>(work: Promise<T>, ms = 2000): Promise<T> {
  let timer: NodeJS.Timeout
  const limit = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(`no answer in ${ms} ms`)), ms) })
  return Promise.race([work, limit]).finally(() => clearTimeout(timer))
}
