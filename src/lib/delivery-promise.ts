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
  /** Whether the minute named still counts: not for same-day (before 3:00 pm), but for next-day (by 5:00 pm). */
  included: boolean
  closed_weekdays: string[]
  timezone: string
}

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]
const USUAL = { counted_from: "payment", closed_weekdays: ["sunday"], timezone: "Africa/Accra" } as const
/** The owner's rules of 23 December 2026, also told in the descriptions in src/scripts/ghana.ts; a test compares the two. */
export const USUAL_TERMS: Record<"same" | "next", DeliveryTerms> = {
  same: { order_by: "15:00", free_before: "13:00", included: false, ...USUAL, closed_weekdays: [...USUAL.closed_weekdays] },
  next: { order_by: "17:00", included: true, ...USUAL, closed_weekdays: [...USUAL.closed_weekdays] },
}

const partsOf = (code: string | null | undefined) => code?.match(/^(.+)-delivery-(next|same)-day$/)
const kindOf = (code: string | null | undefined) => partsOf(code)?.[2] as "next" | "same" | undefined
const companyOf = (code: string | null | undefined) => partsOf(code)?.[1]
/** What kind of delivery a choice is, without its company: "delivery-same-day" for `cb-delivery-same-day` (CM-070). */
export const deliveryType = (code: string | null | undefined) => code?.match(/^.+?-(pickup|delivery(?:-.+)?)$/)?.[1]
const isTime = (value: unknown): value is string => typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
const isZone = (value: unknown): value is string => {
  if (typeof value !== "string" || !value) return false
  try { return !!new Intl.DateTimeFormat("en", { timeZone: value }) } catch { return false }
}

/**
 * The rules of one choice. A set that ERPNext sent counts as it is (CM-064). Without one: what is written on
 * the choice itself, and the usual value for what is missing or can't be read.
 */
export function termsOf(code: string | null | undefined, metadata: unknown, set?: DeliverySet): DeliveryTerms | undefined {
  const kind = kindOf(code)
  if (!kind) return undefined
  if (set) return { ...set[`${kind}_day`], closed_weekdays: set.closed_weekdays, timezone: set.timezone }
  const own = ((metadata as { cetech_delivery?: unknown } | null | undefined)?.cetech_delivery ?? {}) as Record<string, unknown>
  const usual = USUAL_TERMS[kind]
  const free = isTime(own.free_before) ? own.free_before : usual.free_before
  const weekdays = own.closed_weekdays
  return {
    order_by: isTime(own.order_by) ? own.order_by : usual.order_by,
    ...(free ? { free_before: free } : {}),
    counted_from: usual.counted_from,
    included: typeof own.included === "boolean" ? own.included : usual.included,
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

/** The day a delivery paid at `now` arrives. Undefined when no day in the coming month has delivery. A day in `open` has delivery whatever else says no. */
export function dayIfPaid(code: string | null | undefined, terms: DeliveryTerms, closed: ClosedDay[], free: boolean, now = new Date(), open: ClosedDay[] = []): Arrival | undefined {
  const kind = kindOf(code)
  if (!kind) return undefined
  const { date, time } = clock(now, terms.timezone)
  const shut = new Set(closed.map((d) => d.date))
  const kept = new Set(open.map((d) => d.date))
  const goes = (day: string) => kept.has(day) || !shut.has(day) && !terms.closed_weekdays.includes(WEEKDAYS[new Date(`${day}T00:00:00Z`).getUTCDay()])
  const hour = (free && terms.free_before) || terms.order_by
  const minute = time.slice(0, 5)
  const late = minute > hour || (minute === hour && !terms.included)
  let day = later(date, (kind === "same" ? 0 : 1) + (late ? 1 : 0))
  for (let tries = 0; tries < 31; tries++, day = later(day, 1)) if (goes(day)) return { day, today: day === date }
  return undefined
}

type Choice = { id: string; amount?: unknown; calculated_price?: { calculated_amount?: unknown } | null; metadata?: unknown }
export type Facts = { code: string; metadata?: unknown; closed?: ClosedDay[]; open?: ClosedDay[]; set?: DeliverySet }

/**
 * The delivery choices as a shop gets them: each next-day and same-day choice says its rules, its days
 * without delivery and `day_if_paid_now`, which is left out while nobody has told the holidays. Same-day is left out while it can't arrive today (the owner's
 * rule of 26 December: show only what is really available), but only where the same company's next-day
 * is offered too, so that a customer is never left without a choice.
 */
export function choicesNow<T extends Choice>(options: T[], facts: Map<string, Facts>, now = new Date()): T[] {
  const nextDay = new Set(options.flatMap((o) => { const code = facts.get(o.id)?.code; return kindOf(code) === "next" ? [companyOf(code)] : [] }))
  return options.flatMap((option) => {
    const known = facts.get(option.id)
    const terms = known && termsOf(known.code, known.metadata, known.set)
    if (!known || !terms) return [option]
    const amount = option.amount ?? option.calculated_price?.calculated_amount
    const promise = dayIfPaid(known.code, terms, known.closed ?? [], amount !== undefined && amount !== null && Number(amount) === 0, now, known.open)
    if (kindOf(known.code) === "same" && !promise?.today && nextDay.has(companyOf(known.code))) return []
    return [{ ...option, metadata: withTerms(option.metadata, { ...terms, ...daysOf(known), ...(promise && known.closed ? { day_if_paid_now: promise.day } : {}) }) }]
  })
}

/** The single days a choice or an order says. Without a holiday list there is no `closed`: nobody knows. */
export const daysOf = (facts: Facts) => ({ ...(facts.closed ? { closed: facts.closed } : {}), open: facts.open ?? [] })

/** Metadata with these values in `cetech_delivery` and everything else kept. */
export function withTerms(metadata: unknown, values: Partial<DeliveryTerms> & { closed?: ClosedDay[]; open?: ClosedDay[]; day_if_paid_now?: string }): Record<string, unknown> {
  const had = (metadata && typeof metadata === "object" ? metadata : {}) as Record<string, unknown>
  const own = had.cetech_delivery && typeof had.cetech_delivery === "object" ? (had.cetech_delivery as object) : {}
  return { ...had, cetech_delivery: { ...own, ...values } }
}

// What ERPNext says for one selling company (CM-064). The Commerce Bridge sends the finished result, with every
// exception of a shop, a warehouse or a country worked in: docs/COMPANY_SETTINGS_FOR_SHOPS.md in cetech_commerce_bridge.

type Times = Pick<DeliveryTerms, "order_by" | "free_before" | "counted_from" | "included">
export type DeliverySet = {
  timezone: string
  closed_weekdays: string[]
  closed: ClosedDay[]
  open: ClosedDay[]
  same_day: Times
  next_day: Times
  countries?: Record<string, DeliverySet>
}
export type DeliverySettings = { version: 1; company: string; as_of: string; channels: Record<string, DeliverySet> }

/** `type` is a short word for ERPNext's staff, who never see the message (the Bridge's rule). */
export class DeliverySettingsError extends Error {
  readonly type: string
  constructor(type: string, message: string) {
    super(message)
    this.type = type
  }
}

const refuse = (message: string): never => { throw new DeliverySettingsError("invalid_form", message) }
const objectAt = (value: unknown, where: string) =>
  (value && typeof value === "object" && !Array.isArray(value) ? value : refuse(`${where} must be an object.`)) as Record<string, unknown>
const MOMENT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/
const isDate = (value: unknown): value is string =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && later(value, 0) === value

function readDays(value: unknown, where: string): ClosedDay[] {
  if (!Array.isArray(value) || value.length > 400) return refuse(`${where} must be a list of at most 400 days.`)
  return value.map((row, i) => {
    const { date, name } = objectAt(row, `${where}[${i}]`)
    if (!isDate(date)) return refuse(`${where}[${i}].date must be a day such as 2027-01-01.`)
    return { date, name: typeof name === "string" ? name.trim().slice(0, 140) : "" }
  })
}

function readTimes(value: unknown, where: string): Times {
  const { order_by, free_before, counted_from, included } = objectAt(value, where)
  if (!isTime(order_by)) return refuse(`${where}.order_by must be a time such as 15:00.`)
  if (free_before !== undefined && free_before !== null && !isTime(free_before)) return refuse(`${where}.free_before must be a time such as 13:00.`)
  if (counted_from !== "payment") return refuse(`${where}.counted_from must be "payment".`)
  if (typeof included !== "boolean") return refuse(`${where}.included must be true or false.`)
  return { order_by, ...(isTime(free_before) ? { free_before } : {}), counted_from, included }
}

function readSet(value: unknown, where: string, inCountry = false): DeliverySet {
  const set = objectAt(value, where)
  if (!isZone(set.timezone)) return refuse(`${where}.timezone must be a name such as Africa/Accra.`)
  const weekdays = set.closed_weekdays
  if (!Array.isArray(weekdays) || !weekdays.every((d) => WEEKDAYS.includes(d))) return refuse(`${where}.closed_weekdays must hold English names of days in small letters.`)
  const countries = inCountry || set.countries === undefined ? undefined : Object.entries(objectAt(set.countries, `${where}.countries`))
  if (countries?.some(([code]) => !/^[A-Z]{2}$/.test(code))) return refuse(`${where}.countries must be named by two capital letters.`)
  return {
    timezone: set.timezone,
    closed_weekdays: weekdays,
    closed: readDays(set.closed, `${where}.closed`),
    open: readDays(set.open, `${where}.open`),
    same_day: readTimes(set.same_day, `${where}.same_day`),
    next_day: readTimes(set.next_day, `${where}.next_day`),
    ...(countries ? { countries: Object.fromEntries(countries.map(([code, own]) => [code, readSet(own, `${where}.countries.${code}`, true)])) } : {}),
  }
}

/** One company's document, checked. Throws DeliverySettingsError; the caller then keeps the last good one. */
export function parseDeliverySettings(body: unknown): DeliverySettings {
  const { version, company, as_of, channels } = objectAt(body, "The body")
  if (version !== 1) throw new DeliverySettingsError("unknown_version", "version must be 1.")
  if (typeof company !== "string" || !company) return refuse("company must be the company's short word, such as cetech or cb.")
  if (typeof as_of !== "string" || !MOMENT.test(as_of) || Number.isNaN(Date.parse(as_of))) return refuse("as_of must be a moment in UTC such as 2026-12-26T18:40:00Z.")
  const entries = Object.entries(objectAt(channels, "channels"))
  if (entries.length > 100 || entries.some(([id]) => !/^(\*|sc_[A-Za-z0-9]+)$/.test(id))) return refuse('channels must be named "*" or by a sales channel id (at most 100).')
  if (!entries.some(([id]) => id === "*")) return refuse('channels must hold "*".')
  return { version, company, as_of, channels: Object.fromEntries(entries.map(([id, set]) => [id, readSet(set, `channels.${id}`)])) }
}

/** The set that counts for a shop (its sales channel) and, where one differs, for the country the goods go to. */
export function setFor(settings: DeliverySettings, channel?: string | null, country?: string | null): DeliverySet {
  const set = (channel && settings.channels[channel]) || settings.channels["*"]
  return (country && set.countries?.[country.toUpperCase()]) || set
}

/** ERPNext has the final say: its closed and open days, and beside them the days the shop's own list closes where ERPNext says nothing. */
export function daysTogether(set: DeliverySet, own: ClosedDay[], from: string): { closed: ClosedDay[]; open: ClosedDay[] } {
  const open = set.open.filter((d) => d.date >= from)
  const said = new Set([...set.closed, ...open].map((d) => d.date))
  const closed = [...set.closed.filter((d) => d.date >= from && !open.some((o) => o.date === d.date)), ...own.filter((d) => !said.has(d.date))]
  return { closed: closed.sort((a, b) => a.date.localeCompare(b.date)), open }
}
