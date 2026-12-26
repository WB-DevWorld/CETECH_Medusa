import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { isDay, readHoliday, type Holiday } from "../../../lib/delivery-holidays"
import { holidayLists, removeHoliday, saveHoliday } from "../../../lib/delivery-holidays-store"

// The holiday lists of the selling companies (CM-048), for the page Settings > Delivery holidays.
// Every call answers with all lists, so the page always shows what is stored.

const answer = async (req: MedusaRequest, res: MedusaResponse) => void res.json({ companies: await holidayLists(req.scope) })
const invalid = (message: string) => new MedusaError(MedusaError.Types.INVALID_DATA, message)

export const GET = answer

/** { company, date, name, deliveries, was? }: adds a holiday, or changes the one on the day `was`. */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const body = (req.body ?? {}) as Record<string, unknown>
  if (typeof body.company !== "string") throw invalid("Say which company the holiday is for.")
  if (body.was !== undefined && !isDay(body.was)) throw invalid("`was` is the holiday's date before the change.")
  let entry: Holiday
  try { entry = readHoliday(body) } catch (error) { throw invalid((error as Error).message) }
  await saveHoliday(req.scope, body.company, entry, body.was as string | undefined)
  await answer(req, res)
}

/** ?company=cb&date=2027-01-01 */
export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const { company, date } = req.query
  if (typeof company !== "string" || !isDay(date)) throw invalid("Say which company and which date.")
  await removeHoliday(req.scope, company, date)
  await answer(req, res)
}
