import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, MedusaError, Modules } from "@medusajs/framework/utils"
import { closedDays, companyPromisingDay, holidaysOf, inTime, withHoliday, type Holiday } from "./delivery-holidays"
import type { Facts } from "./delivery-promise"

// Reads and writes the holiday lists (CM-048). Each selling company's list is kept on its own stock
// location, in metadata.delivery_holidays, beside its ERPNext warehouse.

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
  }))
}

/** Changes one company's list. One change at a time, so two people can't undo each other's work. */
async function change(container: MedusaContainer, company: string, edit: (list: Holiday[]) => Holiday[]) {
  await container.resolve(Modules.LOCKING).execute(`delivery-holidays:${company}`, async () => {
    const location = (await locations(container)).find((l) => l.company === company)
    if (!location) throw new MedusaError(MedusaError.Types.NOT_FOUND, `No selling company "${company}".`)
    let list: Holiday[]
    try {
      list = edit(holidaysOf(location.metadata))
    } catch (error) {
      throw new MedusaError(MedusaError.Types.INVALID_DATA, (error as Error).message)
    }
    await container.resolve(Modules.STOCK_LOCATION).updateStockLocations(location.id, { metadata: { ...(location.metadata ?? {}), delivery_holidays: list } })
  })
}

export const saveHoliday = (container: MedusaContainer, company: string, entry: Holiday, was?: string) =>
  change(container, company, (list) => withHoliday(list, entry, was))

export const removeHoliday = (container: MedusaContainer, company: string, date: string) =>
  change(container, company, (list) => list.filter((h) => h.date !== date))

/** What is known of each of these shipping options that promises a day, by option id: its code, its own metadata and its coming closed days. */
export async function promisingOptions(container: MedusaContainer, optionIds: string[]): Promise<Map<string, Facts>> {
  const found = new Map<string, Facts>()
  if (!optionIds.length) return found
  const options = await container.resolve(Modules.FULFILLMENT).listShippingOptions({ id: optionIds }, { select: ["id", "metadata"], relations: ["type"], take: optionIds.length, withDeleted: true } as never)
  const promising = options.flatMap((o) => { const code = o.type?.code, company = companyPromisingDay(code); return company ? [{ id: o.id, code, company, metadata: o.metadata }] : [] })
  if (!promising.length) return found
  const lists = new Map((await holidayLists(container)).map((l) => [l.company, closedDays(l.holidays)]))
  // A company without a list gets no closed days: an empty list would say "no holidays", which nobody knows.
  for (const { id, code, company, metadata } of promising) found.set(id, { code, metadata, closed: lists.get(company) })
  return found
}

/** Every day from `from` on that any selling company keeps closed. Never fails: without an answer there is none. */
export async function anyClosedDays(container: MedusaContainer, from: string): Promise<string[]> {
  try {
    const lists = await inTime(holidayLists(container))
    return lists.flatMap((l) => closedDays(l.holidays, from).map((d) => d.date))
  } catch (error) {
    container.resolve(ContainerRegistrationKeys.LOGGER).error(`Mobile Money words sent without the holidays: ${(error as Error).message}`)
    return []
  }
}
