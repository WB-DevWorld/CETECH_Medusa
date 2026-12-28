import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, MedusaError, Modules } from "@medusajs/framework/utils"
import { closedDays, companyPromisingDay, holidaysOf, inTime, today, withHoliday, type ClosedDay, type Holiday } from "./delivery-holidays"
import { daysTogether, parseDeliverySettings, setFor, type DeliverySettings, type Facts } from "./delivery-promise"

// Reads and writes the holiday lists (CM-048). Each selling company's list is kept on its own stock
// location, in metadata.delivery_holidays, beside its ERPNext warehouse. What ERPNext itself says of the
// company's delivery days and hours (CM-064) stands beside it, in metadata.erpnext_delivery.

type Location = { id: string; name: string; metadata?: Record<string, unknown> | null }

async function locations(container: MedusaContainer): Promise<(Location & { company: string })[]> {
  const rows = (await container.resolve(Modules.STOCK_LOCATION).listStockLocations({}, { take: 500, order: { created_at: "ASC" } } as never)) as Location[]
  const seen = new Set<string>()
  return rows.flatMap((row) => {
    const company = row.metadata?.company
    if (typeof company !== "string" || !company || seen.has(company)) return []
    seen.add(company)
    return [{ ...row, company }]
  })
}

export async function holidayLists(container: MedusaContainer) {
  return (await locations(container)).map((l) => ({
    company: l.company,
    name: typeof l.metadata?.erpnext_company === "string" ? l.metadata.erpnext_company : l.name,
    holidays: holidaysOf(l.metadata),
    /** False until staff have saved a first holiday: then nobody knows the days without delivery. */
    listed: Array.isArray(l.metadata?.delivery_holidays),
    erpnext: settingsOf(l.metadata),
  }))
}

/** What ERPNext last sent for a company. Something that can't be read counts as nothing. */
function settingsOf(metadata: unknown): DeliverySettings | null {
  const held = (metadata as { erpnext_delivery?: unknown } | null | undefined)?.erpnext_delivery
  if (!held) return null
  try { return parseDeliverySettings(held) } catch { return null }
}

/** Changes what one company's location says. One change at a time, so nobody undoes another's work. */
async function changeLocation<T>(container: MedusaContainer, company: string, edit: (metadata: Record<string, unknown>) => { metadata?: Record<string, unknown>; answer: T }): Promise<T> {
  return await container.resolve(Modules.LOCKING).execute(`delivery-holidays:${company}`, async () => {
    const location = (await locations(container)).find((l) => l.company === company)
    if (!location) throw new MedusaError(MedusaError.Types.NOT_FOUND, `No selling company "${company}".`)
    const { metadata, answer } = edit(location.metadata ?? {})
    if (metadata) await container.resolve(Modules.STOCK_LOCATION).updateStockLocations(location.id, { metadata })
    return answer
  })
}

const change = (container: MedusaContainer, company: string, edit: (list: Holiday[]) => Holiday[]) =>
  changeLocation(container, company, (metadata) => {
    try {
      return { metadata: { ...metadata, delivery_holidays: edit(holidaysOf(metadata)) }, answer: undefined }
    } catch (error) {
      throw new MedusaError(MedusaError.Types.INVALID_DATA, (error as Error).message)
    }
  })

/** Keeps what ERPNext sent, unless a newer one is held. */
export const keepSettings = (container: MedusaContainer, settings: DeliverySettings) =>
  changeLocation(container, settings.company, (metadata) => {
    const held = settingsOf(metadata)
    if (held && Date.parse(held.as_of) > Date.parse(settings.as_of)) return { answer: { kept: false, as_of: held.as_of } }
    return { metadata: { ...metadata, erpnext_delivery: settings }, answer: { kept: true, as_of: settings.as_of } }
  })

/** Forgets what ERPNext sent: the company's own holiday list and the usual hours count again. */
export const forgetSettings = (container: MedusaContainer, company: string) =>
  changeLocation(container, company, (metadata) => ({ metadata: { ...metadata, erpnext_delivery: null }, answer: undefined }))

export const saveHoliday = (container: MedusaContainer, company: string, entry: Holiday, was?: string) =>
  change(container, company, (list) => withHoliday(list, entry, was))

export const removeHoliday = (container: MedusaContainer, company: string, date: string) =>
  change(container, company, (list) => list.filter((h) => h.date !== date))

/** A company's coming days without delivery, and the ones ERPNext keeps open. */
function daysAhead(company: { holidays: Holiday[]; listed: boolean; erpnext: DeliverySettings | null }, place: Place = {}, from = today()): Omit<Facts, "code"> {
  // Without a list there is no `closed`: an empty one would say "no holidays".
  if (!company.erpnext) return company.listed ? { closed: closedDays(company.holidays, from) } : {}
  const set = setFor(company.erpnext, place.channel, place.country)
  return { set, ...daysTogether(set, closedDays(company.holidays, from, undefined, true), from) }
}

/** Which shop asks, and the country the goods go to. */
export type Place = { channel?: string | null; country?: string | null }

/**
 * What is known of each of these shipping options that promises a day, by option id: its code, its own metadata,
 * its coming closed and open days, and what ERPNext says. `place` is asked only where ERPNext has said something.
 */
export async function promisingOptions(container: MedusaContainer, optionIds: string[], place: () => Promise<Place>): Promise<Map<string, Facts>> {
  const found = new Map<string, Facts>()
  if (!optionIds.length) return found
  const options = await container.resolve(Modules.FULFILLMENT).listShippingOptions({ id: optionIds }, { select: ["id", "metadata"], relations: ["type"], take: optionIds.length, withDeleted: true } as never)
  const promising = options.flatMap((o) => { const code = o.type?.code, company = companyPromisingDay(code); return company ? [{ id: o.id, code, company, metadata: o.metadata }] : [] })
  if (!promising.length) return found
  const companies = new Map((await holidayLists(container)).map((l) => [l.company, l]))
  const where = promising.some((o) => companies.get(o.company)?.erpnext) ? await place() : {}
  for (const { id, code, company, metadata } of promising) {
    const known = companies.get(company)
    found.set(id, { code, metadata, ...(known ? daysAhead(known, where) : {}) })
  }
  return found
}

/** Every day from `from` on that any selling company keeps closed. Never fails: without an answer there is none. */
export async function anyClosedDays(container: MedusaContainer, from: string): Promise<string[]> {
  try {
    const lists = await inTime(holidayLists(container))
    return lists.flatMap((l) => (daysAhead(l, {}, from).closed ?? []).map((d: ClosedDay) => d.date))
  } catch (error) {
    container.resolve(ContainerRegistrationKeys.LOGGER).error(`Mobile Money words sent without the holidays: ${(error as Error).message}`)
    return []
  }
}
